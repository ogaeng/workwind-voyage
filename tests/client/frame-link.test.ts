import { expect, it } from "vitest";
import { createFrameLink } from "../../client/frame-link";
import { connection, display, initial, receive } from "../../client/receive";
import type { ToFrame } from "../../shared/frame-protocol";
import type { Pack } from "../../shared/schema";
import { portView, seaView } from "../helpers/view";

function screen() {
  const log: string[] = [];
  const languages: ToFrame[] = [];
  const fail = new Set<Pack>();
  const link = createFrameLink(async (pack) => {
    log.push(`get:${pack}`);
    if (fail.has(pack)) throw new Error("끊김");
    return { json: pack };
  }, (msg: ToFrame) => {
    if (msg.type === "art") log.push(`art:${msg.json}`);
    else if (msg.type === "prefs") log.push(`prefs:${msg.saver}`);
    else if (msg.type === "state") log.push(`state:${msg.online}:${msg.view.revision}`);
    else languages.push(msg);
  });
  return { link, log, fail, languages };
}
const first = { readyCount: 1, view: portView(), epoch: crypto.randomUUID(), seq: 1, online: true, saver: false };

it("같은 판인 새 실행과 다시 연 프레임에 표시한 실행을 전달한다", () => {
  const epochs: (string | undefined)[] = [];
  const link = createFrameLink(async pack => ({ json: pack }), msg => {
    if (msg.type === "state") epochs.push(msg.epoch);
  });
  const next = { ...first, seq: 2, epoch: crypto.randomUUID() };
  link.sync(first);
  link.sync(first);
  link.sync(next);
  link.sync({ ...next, readyCount: 2 });
  expect(epochs).toEqual([first.epoch, next.epoch, next.epoch]);
});

it("언어 자료는 준비된 프레임에만 보내고 전송에 항해 상태·절전·그림을 섞지 않는다", async () => {
  const { link, log, languages } = screen();
  const english = { type: "languageData", generation: 1, requestId: 1, locale: "en", json: "{}" } as const;
  link.postLanguage(english);
  expect(languages).toEqual([]);
  link.sync(first);
  await Promise.resolve();
  log.length = 0;
  link.postLanguage(english);
  expect(languages).toEqual([english]);
  expect(log).toEqual([]);
  link.detachFrame();
  link.postLanguage(english);
  expect(languages).toEqual([english]);
  link.sync(first);
  link.postLanguage(english);
  expect(languages).toEqual([english]);
  link.sync({ ...first, readyCount: 2 });
  const recovered = { ...english, generation: 2 };
  link.postLanguage(recovered);
  expect(languages).toEqual([english, recovered]);
});

it("저장 상태가 먼저 오면 준비 신호에 상태부터 보내고 새 창에는 기억한 그림을 쓴다", async () => {
  const { log, link } = screen();
  link.sync({ ...first, readyCount: 0 });
  expect(log.splice(0)).toEqual(["state:true:0"]);
  link.sync(first);
  await Promise.resolve();
  expect(log.splice(0)).toEqual(["state:true:0", "get:near", "prefs:false", "art:near"]);
  link.sync({ ...first, readyCount: 2, saver: true });
  expect(log).toEqual(["state:true:0", "art:near", "prefs:true"]);
});

it("준비가 먼저면 기본 그림만 청하고 새 상태가 왔을 때 필요한 묶음을 더한다", async () => {
  const { log, link } = screen();
  link.sync({ ...first, view: null, seq: 0, saver: null });
  expect(log).toEqual(["get:near"]);
  const next = { ...first, view: portView({ grade: 2, revision: 4 }) };
  link.sync(next);
  link.sync({ ...next, readyCount: 2 }); // 받는 중에 다시 열어도 중복 요청하지 않는다.
  await Promise.resolve();
  expect(log.filter((s) => s.startsWith("get:"))).toEqual(["get:near", "get:fog", "get:crew"]);
  expect(log.slice(-3)).toEqual(["art:near", "art:fog", "art:crew"]);
  log.length = 0;
  link.sync({ ...next, readyCount: 3 });
  expect(log).toEqual(["state:true:4", "art:near", "art:fog", "art:crew", "prefs:false"]);
});

it("끊김 중에는 재시도하지 않고 복구와 새 수신에만 못 받은 그림을 다시 청한다", async () => {
  const { log, link, fail } = screen();
  fail.add("near");
  link.sync(first);
  await Promise.resolve();
  log.length = 0;
  link.sync({ ...first, online: false });
  link.sync({ ...first, online: false, seq: 2 });
  expect(log.splice(0)).toEqual(["state:false:0", "state:false:0"]);
  link.sync({ ...first, seq: 2 });
  await Promise.resolve();
  expect(log.splice(0)).toEqual(["get:near", "state:true:0"]);
  fail.clear();
  link.sync({ ...first, seq: 3 });
  await Promise.resolve();
  expect(log).toEqual(["get:near", "state:true:0", "art:near"]);
});

it("같은 창에는 추가된 그림만 보내되, 필요 없던 동안 새로 연 창에는 다시 보낸다", async () => {
  const { log, link } = screen();
  const big = portView({ grade: 2 }), bigger = portView({ grade: 3 });
  link.sync({ ...first, view: big });
  await Promise.resolve();
  log.length = 0;
  link.sync({ ...first, view: bigger, seq: 2 });
  await Promise.resolve();
  link.sync({ ...first, seq: 3 });
  link.sync({ ...first, view: bigger, seq: 4 });
  expect(log.filter((s) => s.startsWith("art:"))).toEqual(["art:far"]);
  log.length = 0;
  link.sync({ ...first, readyCount: 2, seq: 5 });
  link.sync({ ...first, readyCount: 2, seq: 6, view: bigger });
  expect(log.filter((s) => s.startsWith("art:"))).toEqual(["art:near", "art:fog", "art:crew", "art:far"]);
});

it("호스트가 먼저 돌아와도 본창을 켜지 않고, 다시 연 창에도 멈춘 항해부터 보낸다", () => {
  const frames: [boolean, number | undefined][] = [];
  const link = createFrameLink(async pack => ({ json: pack }), m => {
    if (m.type === "state") frames.push([m.online, m.view.sea?.sailedMs]);
  });
  const s = { epoch: crypto.randomUUID(), order: 1, view: seaView({ blowing: true }) };
  const start = receive(connection(initial, true, "live", 0), s, "watch", 0, 1000);
  const lost = connection(start, false, "live", 2000);
  const back = connection(lost, true, "live", 8000);
  for (const session of [start, lost, back]) link.sync({ ...first, ...display(session, 2000) });
  link.sync({ ...first, readyCount: 2, ...display(back, 9000) });
  const resumed = receive(connection(back, true, "connecting", 9050), { ...s, order: 2 }, "watch", 1, 9100);
  link.sync({ ...first, readyCount: 2, ...display(connection(resumed, true, "live", 9200), 9200) });
  expect(frames).toEqual([[true, 1000], [false, 1000], [false, 1000], [true, 100]]);
});

it("시간 보정은 보내지 않고 절전만 바뀌면 그 값만 보낸다", async () => {
  const { log, link } = screen();
  link.sync({ ...first, view: seaView() });
  await Promise.resolve();
  log.length = 0;
  link.sync({ ...first, view: seaView({}, { sailedMs: 3000 }) });
  link.sync({ ...first, view: seaView({}, { sailedMs: 4000 }), saver: true });
  expect(log).toEqual(["prefs:true"]);
});
