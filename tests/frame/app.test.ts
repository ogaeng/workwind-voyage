// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type Env, mountApp, type Scene, type Scenes } from "../../frame/app";
import { createScenes } from "../../frame/scenes";
import { createCopy } from "../../frame/copy";
import { readBundle } from "../../shared/copy/bundle";
import { locales } from "../../server/generated/locales";
import { startLoop } from "../../frame/draw/screen";
import { type FromFrame, fromFrameSchema } from "../../shared/frame-protocol";
import { LINES } from "../../shared/content/lines";
import type { Job, View } from "../../shared/schema";
import { T } from "../../shared/text";
import { portView, seaView } from "../helpers/view";
import { testCopy } from "./copy";

type Name = keyof Scenes;
let root: HTMLElement; let sent: FromFrame[]; let app: ReturnType<typeof mountApp>;
let made: Name[]; let gone: Name[]; let seen: Partial<Record<Name, { v: View; online: boolean }>>; let envs: Partial<Record<Name, Env>>;

const fake = (name: Name) => (env: Env): Scene => {
  made.push(name); envs[name] = env;
  const el = document.createElement("section");
  el.dataset.fake = name;
  const b = document.createElement("button");
  b.textContent = "떠난다";
  b.addEventListener("click", () => env.act({ type: "enter" }));
  el.append(b);
  return {
    el, update: (v, online) => { seen[name] = { v, online }; },
    progress: name === "sea" || name === "chart" ? (v) => { seen[name]!.v = v; } : undefined,
    destroy: () => { gone.push(name); },
  };
};
/** 창의 크기. 따로 정하지 않으면 휴대폰처럼 세로로 긴 한 줄이다. */
const size = (w: number, h: number) => { for (const [k, value] of [["innerWidth", w], ["innerHeight", h]] as const) Object.defineProperty(window, k, { value, configurable: true }); window.dispatchEvent(new Event("resize")); };
beforeEach(() => {
  vi.useFakeTimers();
  size(393, 659);
  document.body.innerHTML = '<div id="app"></div>';
  root = document.getElementById("app")!;
  sent = []; made = []; gone = []; seen = {}; envs = {};
  app = mountApp(root, (m) => { sent.push(fromFrameSchema.parse(m)); }, { port: fake("port"), sea: fake("sea"), fight: fake("fight"), chart: fake("chart"), log: fake("log"), hold: fake("hold"), fog: fake("fog"), far: fake("far"), off: fake("off"), ask: fake("ask"), last: fake("last"), dream: fake("dream"), retire: fake("retire") }, { initialCopy: testCopy() });
});
afterEach(() => { app.destroy(); vi.useRealTimers(); });

const paseoEpoch = "ad0e092e-63a5-4e79-bcde-828573be6cc2";
const show = (view: View, online = true) => app.receive({ type: "state", view, online, epoch: paseoEpoch });
const scenes = () => [...root.querySelectorAll<HTMLElement>("[data-fake]")].filter((e) => !e.closest("[hidden]")).map((e) => e.dataset.fake);
const btn = (name: string) => root.querySelector<HTMLButtonElement>(`[data-fake="${name}"] button`)!;
const open = (name: "chart" | "log" | "hold") => root.querySelector<HTMLButtonElement>(`button[data-open="${name}"]`)!;
const goto = () => root.querySelector<HTMLButtonElement>('button[data-act="goto"]')!;

describe("화면 고르기", () => {
  it("정박이면 항구, 바다면 바다. 바뀌면 앞 화면을 치운다", () => {
    show(portView());
    expect(scenes()).toEqual(["port"]);
    show(seaView());
    expect(scenes()).toEqual(["sea"]);
    expect(gone).toEqual(["port"]);
  });
  it("같은 화면은 다시 만들지 않고 고치기만 한다", () => {
    show(portView()); show(portView({ money: 7 }));
    expect(made).toEqual(["port"]);
    expect(seen.port!.v.money).toBe(7);
  });
  it("새 게임으로 바뀌면 같은 화면도 새로 만든다", () => {
    show(portView({ revision: 5 })); show(portView({ revision: 5 })); expect(made).toEqual(["port"]);
    show(portView({ revision: 0 })); expect(made).toEqual(["port", "port"]); expect(gone).toEqual(["port"]);
    const v = portView({ revision: 0 });
    show({ ...v, ports: v.ports.slice(1) }); expect(made).toHaveLength(3); expect(scenes()).toEqual(["port"]);
  });
  it("큰 배를 사서 안개 항구가 늘어난 것은 새 게임이 아니다. 화면을 그대로 고친다", () => {
    const v = portView({ revision: 5 }), fog = { ...v.ports[0], id: "q1", region: "fog" as const, known: false };
    show(v); show({ ...v, revision: 6, grade: 2, ports: [...v.ports, fog] }); expect(made).toEqual(["port"]); expect(gone).toEqual([]);
    show({ ...v, revision: 7 }); expect(made).toEqual(["port", "port"]);
  });
  it("해도와 일지는 단추로 열고 닫는다. 여는 동안 배가 도착해도 닫히지 않는다", () => {
    show(seaView());
    open("chart").click();
    expect(scenes()).toEqual(["chart"]);
    show(portView());
    expect(scenes()).toEqual(["chart"]);
    open("log").click();
    expect(scenes()).toEqual(["log"]);
    open("log").click();
    expect(scenes()).toEqual(["port"]);
  });
  it("창고도 항구와 바다 어디서나 단추로 연다. 닫으면 초점이 그 단추로 돌아온다", () => {
    for (const v of [portView(), seaView()]) {
      show(v); open("hold").click(); expect(scenes()).toEqual(["hold"]);
      envs.hold!.open(null); expect(scenes()).toEqual([v.sea === null ? "port" : "sea"]); expect(document.activeElement).toBe(open("hold"));
    }
  });
  it("Esc는 닫기와 같다. 열린 화면이 없거나 글을 적는 중이면 아무것도 하지 않는다", () => {
    const esc = (at: EventTarget = root) => at.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    show(portView());
    esc(); expect(scenes()).toEqual(["port"]);
    open("hold").click(); esc(); expect(scenes()).toEqual(["port"]); expect(document.activeElement).toBe(open("hold"));
    open("chart").click(); const input = document.createElement("input"); root.querySelector('[data-fake="chart"]')!.append(input);
    esc(input); expect(scenes()).toEqual(["chart"]);
    esc(); expect(scenes()).toEqual(["port"]);
    open("hold").click(); (document.activeElement as HTMLElement).blur(); esc(document.body); expect(scenes()).toEqual(["port"]); // 글이나 빈 곳을 눌러 초점이 빠져도
  });
  it("화면 안에서도 해도를 열고 닫을 수 있다", () => {
    show(portView());
    envs.port!.open("chart");
    expect(scenes()).toEqual(["chart"]);
    envs.chart!.open(null);
    expect(scenes()).toEqual(["port"]);
    envs.port!.open("chart", "fog"); expect(envs.chart!.region!()).toBe("fog");
    envs.chart!.open(null); open("chart").click(); expect(envs.chart!.region!()).toBeNull();
  });
});

it("안개 앞에 처음 서면 안개 화면이 먼저다. 해도는 열 수 있다", () => {
  show(portView({ far: "new" })); expect(scenes()).toEqual(["far"]); show(portView({ fog: "new" })); expect(scenes()).toEqual(["fog"]);
  open("chart").click(); expect(scenes()).toEqual(["chart"]); open("chart").click();
  show(portView({ fog: "seen" })); expect(scenes()).toEqual(["port"]);
});

it("싸우는 중이거나 결과를 보는 중이면, 도착했어도 전투 화면이 먼저다", () => {
  const f = { foe: "raider" as const, event: 0, me: { hull: 8, sail: 4, crew: 4 }, them: { hull: 6, sail: 3, crew: 6 }, range: 1 as const, wind: 0 as const, turn: 0, mends: 2, aids: [], mine: null, last: null, shown: "iron" as const, next: "iron" as const, hits: null, end: null };
  show(seaView({}, { fight: f, sailedMs: 600_000 })); expect(scenes()).toEqual(["fight"]);
  expect(open("chart").closest("[hidden]")).not.toBeNull(); expect(root.querySelector('button[data-act="saver"]')!.closest("[hidden]")).not.toBeNull();
  expect(root.querySelector('button[data-act="language"]')!.closest("[hidden]")).toBeNull();
  show(seaView({}, { fight: { ...f, end: "win" }, sailedMs: 600_000 })); expect(scenes()).toEqual(["fight"]);
  show(seaView({}, { sailedMs: 600_000 })); expect(scenes()).toEqual(["sea"]);
});

describe("행동", () => {
  it("같은 판이라도 교체 전 보낸 행동에는 그때 표시한 실행 번호가 남는다", () => {
    const epochs = [crypto.randomUUID(), crypto.randomUUID()];
    for (const epoch of epochs) {
      app.receive({ type: "state", view: portView({ revision: 4 }), online: true, epoch });
      btn("port").click();
    }
    expect(sent).toEqual(epochs.map(epoch => ({ type: "action", action: { type: "enter" }, revision: 4, epoch })));
  });
  it("행동은 지금 revision과 함께 보내고, 새 상태가 올 때까지 막는다", () => {
    show(portView({ revision: 4 }));
    btn("port").click(); btn("port").click();
    expect(sent).toEqual([{ type: "action", action: { type: "enter" }, revision: 4, epoch: paseoEpoch }]);
    show(portView({ revision: 5 }));
    btn("port").click();
    expect(sent).toHaveLength(2);
  });
  it("답이 없으면 3초 뒤에 다시 풀린다", () => {
    show(portView());
    btn("port").click();
    vi.advanceTimersByTime(2900); btn("port").click();
    expect(sent).toHaveLength(1);
    vi.advanceTimersByTime(200); btn("port").click();
    expect(sent).toHaveLength(2);
  });
  it("끊기면 흐리게 하고 행동을 막는다. 해도는 열린다", () => {
    show(portView(), false);
    expect(root.dataset.online).toBe("false");
    btn("port").click();
    expect(sent).toHaveLength(0);
    expect(seen.port!.online).toBe(false);
    open("chart").click();
    expect(scenes()).toEqual(["chart"]);
  });
});

describe("시간", () => {
  it("항해 중 두 번 닫아도 늦은 그림과 상태가 장면이나 시계를 되살리지 않는다", async () => {
    let finish!: () => void;
    vi.stubGlobal("Image", class {
      onload!: () => void;
      set src(_s: string) { finish = this.onload; }
    });
    try {
      show(seaView({ blowing: true }));
      const last = seen.sea;
      app.receive({ type: "art", json: JSON.stringify({ files: [{ name: "sky-day", b64: "AAAA" }] }) });
      app.destroy();
      app.destroy();
      finish();
      show(portView());
      app.render();
      await vi.advanceTimersByTimeAsync(1500);
      expect(envs.sea!.art("sky-day")).toBeNull();
      expect(seen.sea).toBe(last);
      expect(last?.v.sea?.sailedMs).toBe(0);
      expect(gone).toEqual(["sea"]);
      expect(scenes()).toEqual([]);
    } finally { vi.unstubAllGlobals(); }
  });
  it("정박과 무풍 중에는 화면을 다시 쓰지 않고, 가려진 동안의 항해는 돌아올 때 갱신한다", () => {
    show(portView({ blowing: true }));
    const port = seen.port;
    vi.advanceTimersByTime(2000);
    expect(seen.port).toBe(port);
    show(seaView());
    const calm = seen.sea;
    vi.advanceTimersByTime(2000);
    expect(seen.sea).toBe(calm);
    show(seaView({ blowing: true }));
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    try {
      document.dispatchEvent(new Event("visibilitychange"));
      vi.advanceTimersByTime(3000);
      expect(seen.sea!.v.sea!.sailedMs).toBe(0);
      hidden.mockReturnValue(false);
      document.dispatchEvent(new Event("visibilitychange"));
      expect(seen.sea!.v.sea!.sailedMs).toBe(3000);
    } finally { hidden.mockRestore(); }
  });
  it("0.5초마다 남은 시간을 고친다", () => {
    show(seaView({ blowing: true }));
    vi.advanceTimersByTime(2000);
    expect(seen.sea!.v.sea!.sailedMs).toBeGreaterThanOrEqual(1500);
    expect(seen.sea!.v.sea!.sailedMs).toBeLessThanOrEqual(2500);
  });
  it("일지를 읽을 때에는 항해만 진행하고, 창을 좁혔다가 돌아와도 읽던 자리와 배 위치가 맞는다", () => {
    size(1280, 800);
    show(seaView({ blowing: true }));
    open("log").click();
    btn("log").focus();
    const log = seen.log;
    vi.advanceTimersByTime(2000);
    expect(seen.sea!.v.sea!.sailedMs).toBe(2000);
    expect(seen.log).toBe(log);
    expect(document.activeElement).toBe(btn("log"));
    size(393, 659);
    const narrow = seen.log;
    vi.advanceTimersByTime(2000);
    expect(seen.log).toBe(narrow);
    expect(document.activeElement).toBe(btn("log"));
    open("log").click();
    expect(seen.sea!.v.sea!.sailedMs).toBe(4000);
  });
  it("끊겼거나 바람이 없으면 흐르지 않는다", () => {
    show(seaView({ blowing: true }), false);
    vi.advanceTimersByTime(3000);
    expect(seen.sea!.v.sea!.sailedMs).toBe(0);
    show(seaView());
    vi.advanceTimersByTime(3000);
    expect(seen.sea!.v.sea!.sailedMs).toBe(0);
  });
});

describe("알림과 문제", () => {
  it("알림은 아래 한 줄, 가기를 누르면 그 에이전트로 간다", () => {
    show(portView());
    expect(goto().closest("[hidden]")).not.toBeNull();
    show(portView({ notices: [{ agentId: "A", title: "로그인 고치기", kind: "asking" }] }));
    expect(root.textContent).toContain(T.notice.asking("로그인 고치기", 0));
    goto().click();
    expect(sent).toEqual([{ type: "goto", agentId: "A" }]);
  });
  it.each(["asking", "done"] as const)("알림 %s의 제목은 기호를 바꾸지 않고 글자로 한 번만 넣는다", (kind) => {
    const title = "{n}$&<b>";
    show(portView({ notices: [{ agentId: "A", title, kind }, { agentId: "B", title: "다른 작업", kind }] }));
    const notice = root.querySelector("footer span")!;
    expect(notice.textContent!.split(title)).toHaveLength(2);
    expect(notice.textContent).not.toContain("다른 작업");
    expect(notice.childElementCount).toBe(0);
    goto().click();
    expect(sent).toEqual([{ type: "goto", agentId: "A" }]);
  });
  it("잠긴 항해는 끊긴 때처럼 흐리게 보이고 행동을 보내지 않는다", () => {
    show(portView({ problem: { kind: "newer" }, readOnly: true }));
    expect(root.dataset.online).toBe("false"); expect(envs.port!.act({ type: "errand" })).toBe(false); expect(sent).toEqual([]);
    show(portView()); expect(root.dataset.online).toBe("true"); expect(envs.port!.act({ type: "errand" })).toBe(true);
  });
  it("문제는 맨 위 한 줄로 알린다", () => {
    show(portView({ problem: { kind: "broken", path: "x" }, readOnly: true })); expect(root.querySelector("[data-problem]")!.textContent).toBe(`${T.problem.broken} ${T.problem.unsaved}`);
    show(portView({ problem: { kind: "newer" } }));
    expect(root.querySelector<HTMLElement>("[data-problem]")!.textContent).toBe(T.problem.newer);
    show(portView());
    expect(root.querySelector<HTMLElement>("[data-problem]")!.hidden).toBe(true);
  });
  it("서버와 끊긴 동안에는 그 까닭을 같은 줄에 알리고, 다시 이어지면 감춘다", () => {
    const bar = () => root.querySelector<HTMLElement>("[data-problem]")!;
    show(portView(), false); expect(bar().hidden).toBe(false); expect(bar().textContent).toBe(T.problem.offline);
    show(portView({ problem: { kind: "newer" } }), false); expect(bar().textContent).toBe(`${T.problem.newer} ${T.problem.offline}`);
    show(portView(), true); expect(bar().hidden).toBe(true);
  });
});

describe("진짜 화면으로", () => {
  it("그림이 없어도 두 화면이 나오고, 그림이 오면 이름으로 찾는다", async () => {
    document.body.innerHTML = '<div id="app"></div>';
    const real = document.getElementById("app")!;
    const a = mountApp(real, () => {}, createScenes(), { initialCopy: testCopy() });
    a.receive({ type: "state", view: portView(), online: true });
    expect(real.querySelector("[data-scene=port]")).not.toBeNull();
    a.receive({ type: "state", view: seaView(), online: true });
    expect(real.querySelector("[data-scene=sea]")).not.toBeNull();
    show(portView());
    expect(envs.port!.art("ship")).toBeNull();
    a.receive({ type: "art", json: "{" });
    await vi.advanceTimersByTimeAsync(10);
    expect(real.querySelector("[data-scene=sea]")).not.toBeNull();
  });
});

it("끊긴 동안 해도를 여닫아도 시간이 흐르지 않는다", () => {
  show(seaView({ blowing: true }), false);
  vi.advanceTimersByTime(60_000);
  open("chart").click(); open("chart").click();
  expect(seen.sea!.v.sea!.sailedMs).toBe(0);
});

describe("절전 모드", () => {
  it("580×360 두 칸에서도 다섯 단추는 실제 그림 칸의 같은 줄바꿈 컨테이너를 쓰고 각각 작동한다", () => {
    const dpr = vi.spyOn(window, "devicePixelRatio", "get").mockReturnValue(1);
    try {
      size(580, 360);
      show(portView());
      expect(root.dataset.wide).toBe("true");
      expect(root.style.getPropertyValue("--pic")).toBe("240px");
      const bar = root.querySelector(".picture-tools > .picture-actions")!;
      expect([...bar.querySelectorAll("button")].map(btn => btn.dataset.act ?? btn.dataset.open)).toEqual(["language", "saver", "chart", "log", "hold"]);
      const hold = open("hold"), saver = bar.querySelector<HTMLButtonElement>('[data-act="saver"]')!;
      saver.click();
      hold.click();
      expect(sent).toEqual([{ type: "prefs", saver: true }]);
      expect(scenes()).toEqual(["port", "hold"]);
    } finally { dpr.mockRestore(); }
  });
  const saver = () => root.querySelector<HTMLButtonElement>('button[data-act="saver"]')!, on = () => saver().getAttribute("aria-pressed") === "true", said = () => root.querySelector(".toast")!.textContent;
  it("그림 위의 단추로 켜고 끈다. 무엇이 달라지는지 잠깐 알린다", () => {
    show(portView()); expect(on()).toBe(false); expect(saver().textContent).toBe(T.buttons.saver); expect(said()).toBe("");
    saver().click(); expect(on()).toBe(true); expect(root.dataset.saver).toBe("true"); expect(sent.at(-1)).toEqual({ type: "prefs", saver: true }); expect(said()).toBe(T.buttons.saverOn);
    vi.advanceTimersByTime(1500); saver().click(); expect(root.dataset.saver).toBe("false"); expect(sent.at(-1)).toEqual({ type: "prefs", saver: false }); expect(said()).toBe(T.buttons.saverOff);
    vi.advanceTimersByTime(1500); expect(said()).toBe(T.buttons.saverOff); vi.advanceTimersByTime(1000); expect(said()).toBe(""); // 다시 누른 때부터 센다
  });
  it.each(["chart", "log", "hold"] as const)("절전을 켜자마자 %s을 열면 안내만 사라지고 설정은 남는다", (panel) => {
    show(seaView());
    saver().click();
    open(panel).click();
    expect(said()).toBe("");
    envs[panel]!.open(null);
    expect(said()).toBe("");
    expect(on()).toBe(true);
  });
  it("옆 칸을 열면 절전 안내가 남고, 창을 좁혀 화면이 겹칠 때 거둔다", () => {
    size(1280, 800);
    show(portView());
    saver().click();
    open("hold").click();
    expect(said()).toBe(T.buttons.saverOn);
    size(320, 740);
    expect(said()).toBe("");
  });
  it("저장된 값이 오면 따르고, 되돌려 보내지 않는다. 상태가 새로 와도 남는다", () => {
    app.receive({ type: "prefs", saver: true }); expect(root.dataset.saver).toBe("true"); expect(sent).toEqual([]); expect(said()).toBe("");
    show(portView()); show(seaView()); expect(root.dataset.saver).toBe("true"); expect(on()).toBe(true);
  });
  it("절전 중 정박 소식과 항해 시간만 바뀌면 멈춘 장면을 유지하고 배와 바람, 가까워진 항구는 그린다", () => {
    const canvas = document.createElement("canvas");
    Object.defineProperty(canvas, "clientWidth", { value: 300 });
    const draw = vi.fn(), stop = startLoop(canvas, draw);
    const game = mountApp(root, () => {}, createScenes(), { initialCopy: testCopy() });
    const push = (view: View) => game.receive({ type: "state", view, online: true });
    try {
      game.receive({ type: "prefs", saver: true });
      push(portView());
      draw.mockClear();
      push(portView({ money: 500, blowing: true }));
      expect(draw).not.toHaveBeenCalled();
      push(portView({ hull: 4 }));
      expect(draw).toHaveBeenCalledTimes(1);
      push(seaView());
      draw.mockClear();
      push(seaView({ blowing: true }));
      push(seaView({ blowing: true }, { sailedMs: 30_000 }));
      expect(draw).toHaveBeenCalledTimes(1);
      push(seaView({ blowing: true }, { sailedMs: 480_000 }));
      vi.advanceTimersByTime(500);
      expect(draw).toHaveBeenCalledTimes(2); // 섬이 처음 보인다
      vi.advanceTimersByTime(1000);
      push(seaView({ blowing: true, money: 80 }, { sailedMs: 481_500 }));
      vi.advanceTimersByTime(500);
      expect(draw).toHaveBeenCalledTimes(2); // 같은 크기의 섬, 새 소식과 시간 보정 모두
      vi.advanceTimersByTime(500);
      expect(draw).toHaveBeenCalledTimes(3);
      push(seaView({ blowing: true }, { sailedMs: 600_000 }));
      expect(draw).toHaveBeenCalledTimes(4); // 실제 도착은 미루지 않는다
    } finally { stop(); game.receive({ type: "prefs", saver: false }); }
  });
  it("끊겨 있어도 바꿀 수 있다", () => { show(portView(), false); saver().click(); expect(sent.at(-1)).toEqual({ type: "prefs", saver: true }); });
  it("알리는 자리는 비어 있어도 화면을 읽는 기기에 남아 있다. 보이지 않는 것으로 치지 않는다", () => {
    show(portView()); const toast = root.querySelector<HTMLElement>(".toast")!; expect(toast.getAttribute("role")).toBe("status"); expect(toast.hidden).toBe(false);
    const css = readFileSync("frame/style.css", "utf8"); expect(css).not.toMatch(/\.toast:empty\s*\{[^}]*(display:\s*none|visibility:\s*hidden)/);
  });
  it("해도를 열었거나 싸우는 중에는 숨고, 넓은 창에서는 해도를 열어도 남는다", () => {
    const hidden = () => saver().closest("[hidden]") !== null; show(portView()); expect(hidden()).toBe(false); open("chart").click(); expect(hidden()).toBe(true); size(1280, 800); expect(hidden()).toBe(false);
  });
});

describe("단추의 알림", () => {
  it("절전과 내 배의 검수 약칭을 표시용으로 제공하고 긴 읽기 이름과 경고를 유지한다", () => {
    const copy = testCopy(), short = new Map([["ui/buttons/saver", "절전 약칭"], ["ui/buttons/hold", "내 배 약칭"]]);
    const stage = document.createElement("main");
    document.body.replaceChildren(stage);
    const game = mountApp(stage, () => {}, createScenes(), { initialCopy: { ...copy, short } });
    game.receive({ type: "state", view: portView({ hull: 4 }), online: true });
    for (const [selector, full, brief] of [
      ['[data-act="saver"]', T.buttons.saver, "절전 약칭"],
      ['[data-open="hold"]', T.buttons.hold, "내 배 약칭"],
    ]) {
      const btn = stage.querySelector(selector)!;
      expect(btn.getAttribute("aria-label")).toBe(full);
      expect(btn.querySelector(".tool-label")!.textContent).toBe(full);
      expect(btn.querySelector(".tool-short")!.textContent).toBe(brief);
      expect(btn.querySelector(".tool-short")!.getAttribute("aria-hidden")).toBe("true");
    }
    const hold = stage.querySelector('[data-open="hold"]')!;
    expect(document.getElementById(hold.getAttribute("aria-describedby")!)?.textContent?.trim()).toBe(T.ship.alert.hull);
    game.receive({ type: "state", view: portView(), online: true });
    expect(hold.hasAttribute("aria-describedby")).toBe(false);
  });
  const bang = (name: "chart" | "log" | "hold") => open(name).querySelector(".bang")?.textContent ?? null;
  const fetch: Job = { id: "f", text: "g1", kind: "fetch", foe: null, from: "p1", to: "p1", good: "rope", count: 2, cells: 0, pay: 90, gift: null };
  it("건넬 수 있는 의뢰는 일지에, 상한 배와 풀 죽은 선원은 내 배에 붙는다. 까닭을 글로도 들려준다", () => {
    show(portView({ jobs: [fetch] })); expect([bang("chart"), bang("log"), bang("hold")]).toEqual([null, null, null]);
    show(portView({ jobs: [fetch], goods: { rope: 2 } })); expect(bang("log")).toContain(T.jobs.alert); expect(bang("hold")).toBeNull();
    show(portView({ hull: 4 })); expect(bang("log")).toBeNull(); expect(bang("hold")).toContain(T.ship.alert.hull); expect(bang("hold")).not.toContain(T.ship.alert.crew);
    show(portView({ hull: 4, crew: [{ id: "boom", mood: 0, aboard: true, tale: 0 }] as unknown as View["crew"] })); expect(bang("hold")).toBe(`! ${T.ship.alert.hull}, ${T.ship.alert.crew}`);
    show(portView({ hull: 5 })); expect(bang("hold")).toBeNull();
  });
});

describe("의뢰를 보러 해도에 다녀오기", () => {
  const spot = { port: "p2", job: "j1" };
  it("닫으면 일지의 그 의뢰로, 한 번 더 닫으면 뒤의 화면으로 돌아간다", () => {
    show(portView()); open("log").click(); envs.log!.open("chart", spot); expect(scenes()).toEqual(["chart"]); expect(envs.chart!.spot!()).toEqual(spot); expect(envs.chart!.region!()).toBeNull();
    envs.chart!.back!(); expect(scenes()).toEqual(["log"]); expect(envs.log!.spot!()).toEqual(spot);
    envs.log!.back!(); expect(scenes()).toEqual(["port"]); open("log").click(); expect(envs.log!.spot!()).toBeNull();
  });
  it("그냥 연 해도는 닫으면 뒤의 화면이다. 해도에서 떠났어도 일지로 돌아가지 않는다", () => {
    show(portView()); open("chart").click(); envs.chart!.back!(); expect(scenes()).toEqual(["port"]);
    open("log").click(); envs.log!.open("chart", spot); envs.chart!.open(null); show(seaView()); expect(scenes()).toEqual(["sea"]); open("chart").click(); expect(envs.chart!.spot!()).toBeNull(); envs.chart!.back!(); expect(scenes()).toEqual(["sea"]);
  });
  it("새 게임이 오면 잊는다", () => {
    show(portView({ revision: 9 })); open("log").click(); envs.log!.open("chart", spot); show(portView({ revision: 0 })); expect(envs.chart!.spot!()).toBeNull(); envs.chart!.back!(); expect(scenes()).toEqual(["port"]);
  });
  it("넓은 창에서도 옆 칸에서 다녀온다", () => {
    size(1280, 800); show(portView()); open("log").click(); envs.log!.open("chart", spot); expect(scenes()).toEqual(["port", "chart"]); envs.chart!.back!(); expect(scenes()).toEqual(["port", "log"]); envs.log!.back!(); expect(scenes()).toEqual(["port"]);
  });
});

it("해도와 일지 단추는 그림과 글자가 함께 있고, 열려 있는 동안에는 숨는다", () => {
  show(portView()); expect(open("chart").textContent).toBe(T.buttons.chart); expect(open("log").textContent).toBe(T.buttons.log); expect(open("chart").querySelector("canvas")).not.toBeNull();
  open("chart").click(); expect(open("chart").closest("[hidden]")).not.toBeNull(); envs.chart!.open(null); expect(open("chart").closest("[hidden]")).toBeNull();
});

describe("넓은 창의 뒤 그림", () => {
  const back = () => document.querySelector<HTMLCanvasElement>("canvas.backdrop")!;
  const width = (w: number) => size(w, 768);
  it("게임보다 한참 넓을 때만 보이고, 화면을 읽는 기기에는 알리지 않는다", () => {
    width(1400); expect(back().hidden).toBe(false); expect(back().getAttribute("aria-hidden")).toBe("true");
    width(400); expect(back().hidden).toBe(true);
  });
  it("이어 그리지 않는다", () => {
    width(1400); show(portView()); const spy = vi.spyOn(back(), "getContext"); show(portView({ revision: 2 })); vi.advanceTimersByTime(10_000); expect(spy).not.toHaveBeenCalled();
    width(1500); expect(spy).toHaveBeenCalledTimes(1);
  });
  it("절전 중 뒤 그림이 복구되면 한 번만 다시 그린다", () => {
    width(1400);
    show(portView());
    app.receive({ type: "prefs", saver: true });
    const spy = vi.spyOn(back(), "getContext");
    back().dispatchEvent(new Event("contextrestored"));
    vi.advanceTimersByTime(1000);
    expect(spy).toHaveBeenCalledTimes(1);
  });
  it("하늘이 바뀌면 한 장 다시 그린다", () => {
    width(1400); show(portView({ arrivals: 3 })); const spy = vi.spyOn(back(), "getContext");
    show(portView({ arrivals: 4 })); expect(spy).toHaveBeenCalledTimes(1); show(portView({ arrivals: 4, revision: 9 })); expect(spy).toHaveBeenCalledTimes(1);
    show(portView({ arrivals: 4, fog: "new" })); expect(spy).toHaveBeenCalledTimes(2); // 새 바다가 열린 순간은 늘 낮이다
  });
});

describe("넓은 창의 두 칸", () => {
  beforeEach(() => { size(1280, 800); made.length = 0; gone.length = 0; }); // 앞 시험의 앱도 창 크기를 듣고 있다
  const layers = () => scenes();
  it("해도를 열어도 뒤의 화면은 그대로 있고, 오른쪽 칸에만 뜬다", () => {
    show(portView()); open("chart").click(); expect(layers()).toEqual(["port", "chart"]); expect(gone).toEqual([]);
    expect(root.querySelector('[data-fake="chart"]')!.classList.contains("beside")).toBe(true); expect(root.dataset.beside).toBe("true");
    show(seaView({ revision: 2 })); expect(layers().sort()).toEqual(["chart", "sea"]); expect(seen.chart?.v.revision).toBe(2); // 여는 동안 떠나도 둘 다 따라간다
    envs.chart!.open(null); expect(layers()).toEqual(["sea"]); expect(root.dataset.beside).toBe("false");
  });
  it("단추는 숨지 않고, 다른 것을 누르면 바꿔 연다", () => {
    show(portView()); open("chart").click(); expect(open("log").closest("[hidden]")).toBeNull();
    const on = () => (["chart", "log", "hold"] as const).filter((x) => open(x).getAttribute("aria-pressed") === "true"); expect(on()).toEqual(["chart"]);
    open("log").click(); expect(on()).toEqual(["log"]); expect(layers()).toEqual(["port", "log"]); expect(gone).toEqual(["chart"]); open("log").click(); expect(layers()).toEqual(["port"]);
  });
  it("열어 둔 채 창을 좁히면 한 줄로 돌아가고, 넓히면 다시 옆에 뜬다", () => {
    show(portView()); open("chart").click(); size(393, 659); expect(layers()).toEqual(["chart"]); expect(root.dataset.wide).toBe("false"); expect(root.dataset.beside).toBe("false");
    size(1280, 800); expect(layers()).toEqual(["port", "chart"]);
  });
  /** 이 앱만의 셈. 앞 시험의 앱들도 창 크기를 듣고 있어 made와 gone에는 그쪽 것이 섞인다. */
  const mount = (over: Partial<Record<Name, (env: Env) => Partial<Scene>>>) => {
    document.body.innerHTML = '<div id="app"></div>'; root = document.getElementById("app")!;
    const all = Object.fromEntries((["port", "sea", "fight", "chart", "log", "hold", "fog", "far"] as const).map((name) => [name, (env: Env): Scene => ({ ...fake(name)(env), ...over[name]?.(env) })]));
    app = mountApp(root, () => {}, all as Scenes, { initialCopy: testCopy() });
  };
  it("창의 너비가 바뀌어도 열어 둔 화면은 그대로 이어 쓴다. 초점도 남는다", () => {
    let logs = 0, closed = 0, ports = 0; mount({ log: () => { logs += 1; return { destroy: () => { closed += 1; } }; }, port: () => { ports += 1; return {}; } });
    show(portView()); open("log").click(); const log = root.querySelector('[data-fake="log"]')!; btn("log").focus(); expect([logs, ports]).toEqual([1, 1]);
    size(393, 659); expect(layers()).toEqual(["log"]); expect(root.querySelector('[data-fake="log"]')).toBe(log); expect(log.classList.contains("beside")).toBe(false); expect(document.activeElement).toBe(btn("log"));
    size(1280, 800); expect(layers()).toEqual(["port", "log"]); expect(root.querySelector('[data-fake="log"]')).toBe(log); expect(log.classList.contains("beside")).toBe(true); expect(document.activeElement).toBe(btn("log")); expect([logs, closed, ports]).toEqual([1, 0, 2]);
    show(seaView({ revision: 2 })); expect(layers()).toEqual(["sea", "log"]); envs.log!.open(null); expect(layers()).toEqual(["sea"]); expect(closed).toBe(1);
  });
  it("좁은 창에서 연 것도 넓히면 이어지고, 뒤의 화면에 있던 초점은 연 화면으로 간다", () => {
    size(393, 659); show(portView()); open("hold").click(); const hold = root.querySelector('[data-fake="hold"]')!; size(1280, 800); expect(root.querySelector('[data-fake="hold"]')).toBe(hold); expect(layers()).toEqual(["port", "hold"]);
    btn("port").focus(); size(393, 659); expect(layers()).toEqual(["hold"]); expect(hold.contains(document.activeElement)).toBe(true);
  });
  it("옆 칸을 열거나 바꾸거나 닫으면 뒤의 화면에 묻던 것이 풀린다", () => {
    let left = 0; mount({ port: () => ({ leave: () => { left += 1; } }) });
    show(portView()); show(portView({ revision: 2 })); expect(left).toBe(0); open("log").click(); expect(left).toBe(1); expect(layers()).toEqual(["port", "log"]);
    show(portView({ revision: 3 })); expect(left).toBe(1); open("log").click(); expect(left).toBe(2);
  });
  it("새 게임으로 다시 뜨면 옆 칸도 새로 만든다", () => {
    show(portView({ revision: 9 })); open("chart").click(); made.length = 0; show(portView({ revision: 1 })); expect(made).toEqual(["port", "chart"]);
  });
});

it("바다에서 항구로 들어올 때만 입항을 알린다", () => {
  let landed = 0; const port = (env: Env): Scene => ({ ...fake("port")(env), arrived: () => { landed += 1; } });
  document.body.innerHTML = '<div id="app"></div>'; root = document.getElementById("app")!;
  app = mountApp(root, () => {}, { port, sea: fake("sea"), fight: fake("fight"), chart: fake("chart"), log: fake("log"), hold: fake("hold"), fog: fake("fog"), far: fake("far"), off: fake("off"), ask: fake("ask"), last: fake("last"), dream: fake("dream"), retire: fake("retire") }, { initialCopy: testCopy() });
  show(portView()); expect(landed).toBe(0); envs.port!.open("chart"); envs.chart!.open(null); expect(landed).toBe(0);
  show(seaView()); envs.sea!.open("chart"); envs.chart!.open(null); expect(landed).toBe(0);
  show(portView()); expect(landed).toBe(1); show(portView({ money: 3 })); envs.port!.open("log"); envs.log!.open(null); expect(landed).toBe(1);
  show(seaView()); show(portView({ fog: "new" })); expect(landed).toBe(1); show(portView({ fog: "seen" })); expect(landed).toBe(2);
});

describe("두 번 누르기", () => {
  const tap = (el: HTMLElement, x: number, y: number) => el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1, clientX: x, clientY: y }));
  const second = () => { const b = document.createElement("button"); b.addEventListener("click", () => envs.port!.act({ type: "repair" })); root.querySelector('[data-fake="port"]')!.append(b); return b; };
  it("누른 자리에 바로 올라온 다른 단추는 눌리지 않는다. 잠시 뒤에는 눌린다", () => {
    show(portView()); const other = second();
    tap(btn("port"), 100, 100); show(portView({ revision: 2 }));
    vi.advanceTimersByTime(200); tap(other, 104, 98); expect(sent).toHaveLength(1);
    vi.advanceTimersByTime(300); tap(other, 104, 98); expect(sent).toHaveLength(1); // 세 번 이어 눌러도
    vi.advanceTimersByTime(600); tap(other, 104, 98); expect(sent).toHaveLength(2);
  });
  function confirmAt(dx: number) {
    app.destroy();
    size(265, 320);
    const words = createCopy(readBundle(locales.en, "en"));
    app = mountApp(root, (m) => { sent.push(fromFrameSchema.parse(m)); }, { ...createScenes(), port: fake("port") }, { initialCopy: words });
    const v = portView({ crew: [], revision: 7 });
    const ready: View = { ...v, captain: { ...v.captain, me: {
      n: 1, name: "Wave", dream: "trade", done: { choice: 0 }, since: 0, until: 1, arrivals: 1, start: "p1", tone: 3,
      look: { ship: "plain", sail: "sail-plain", dye: null, grade: 2 }, crew: [], heir: null, found: [], names: [], best: 0, grown: [], beaten: [], fought: false,
    } } };
    show(ready);
    envs.port!.open("retire");
    const action = (key: string) => root.querySelector<HTMLButtonElement>(`[data-scene="retire"] [data-act="${key}"]`)!;
    action("next").click(); action("next").click(); action("name").click();
    const go = action("retire");
    const rect = vi.spyOn(go, "getBoundingClientRect").mockReturnValue(new DOMRect(58 + dx, 80, 100, 40));
    tap(action("next"), 108, 100);
    const retired = () => sent.filter((m) => m.type === "action" && m.action.type === "retire");
    return { action, go, retired, ready, rect };
  }
  it("같은 판으로 재시작해도 은퇴는 이름을 유지한 채 다시 확인한다", () => {
    const { ready, go, action, retired } = confirmAt(120);
    show(ready);
    expect(go.hidden).toBe(false);
    const epoch = crypto.randomUUID();
    app.receive({ type: "state", view: ready, online: true, epoch });
    expect(go.hidden).toBe(true);
    go.click();
    expect(retired()).toEqual([]);
    action("next").click();
    expect(go.hidden).toBe(false);
    go.click();
    expect(retired()).toMatchObject([{ epoch, revision: ready.revision }]);
  });
  it("은퇴 보호 중 종료하면 기한이 지나도 행동을 전송하지 않는다", () => {
    const { go, retired } = confirmAt(8);
    expect(go.hasAttribute("data-click-guard")).toBe(true);
    app.destroy();
    vi.advanceTimersByTime(1000);
    go.click();
    expect(retired()).toEqual([]);
    expect(go.isConnected).toBe(false);
  });
  it("104ms·8px에서 보호 표시를 연장하되, 시간이 지나도 은퇴를 보내지 않는다", () => {
    const { go, retired } = confirmAt(8);
    expect(go.hasAttribute("data-click-guard")).toBe(true);
    expect(go.disabled).toBe(false);
    vi.advanceTimersByTime(104);
    tap(go, 116, 100);
    expect(retired()).toHaveLength(0);
    vi.advanceTimersByTime(396);
    expect(retired()).toHaveLength(0);
    expect(go.hasAttribute("data-click-guard")).toBe(true);
    vi.advanceTimersByTime(144); // 차단된 클릭에서 540ms
    expect(go.hasAttribute("data-click-guard")).toBe(false);
    expect(retired()).toHaveLength(0);
    tap(go, 116, 100);
    expect(retired()).toHaveLength(1);
    go.click();
    expect(retired()).toHaveLength(1);
  });
  it.each([["먼 포인터", 109], ["키보드", 8]] as const)("%s의 명시적 은퇴는 104ms에도 허용한다", (_, dx) => {
    const { go, retired } = confirmAt(dx);
    vi.advanceTimersByTime(104);
    expect(go.hasAttribute("data-click-guard")).toBe(dx === 8);
    if (dx === 8) go.click(); else tap(go, 108 + dx, 100);
    expect(retired()).toHaveLength(1);
    expect(go.hasAttribute("data-click-guard")).toBe(false);
  });
  it("확정이 스크롤 아래에 있다가 가까워지면 만료 전까지만 표시한다", () => {
    const { go, retired, rect } = confirmAt(506);
    const body = go.closest(".body")!;
    expect(go.hasAttribute("data-click-guard")).toBe(false);
    vi.advanceTimersByTime(108);
    rect.mockReturnValue(new DOMRect(58, 87, 100, 40));
    body.dispatchEvent(new Event("scroll"));
    expect(go.hasAttribute("data-click-guard")).toBe(true);
    rect.mockReturnValue(new DOMRect(58, 586, 100, 40));
    size(270, 320);
    expect(go.hasAttribute("data-click-guard")).toBe(false);
    vi.advanceTimersByTime(392);
    rect.mockReturnValue(new DOMRect(58, 87, 100, 40));
    body.dispatchEvent(new Event("scroll"));
    expect(go.hasAttribute("data-click-guard")).toBe(false);
    expect(retired()).toHaveLength(0);
    tap(go, 108, 107);
    expect(retired()).toHaveLength(1);
  });
  it("다른 창 갱신과 언어 전환으로 확정이 움직이면 렌더 뒤 재판정하되 기한은 그대로다", () => {
    const { go, action, retired, ready, rect } = confirmAt(8);
    expect(go.hasAttribute("data-click-guard")).toBe(true);
    const korean = createCopy(readBundle(locales.ko, "ko"));
    rect.mockImplementation(() => {
      const near = !root.querySelector<HTMLElement>('[data-scene="retire"] [role="alert"]')?.textContent
        || go.textContent === korean.T.retire.go;
      return new DOMRect(near ? 66 : 167, 80, 100, 40);
    });
    vi.advanceTimersByTime(100);
    show({ ...ready, revision: ready.revision + 1 });
    expect(go.hasAttribute("data-click-guard")).toBe(false);
    vi.advanceTimersByTime(100);
    const setting = { status: "ready" as const, locale: "ko" as const, revision: "1" };
    const state = { applied: "en" as const, setting, recommended: "ko" as const, draft: "ko" as const, open: false, temporary: null, issue: null, online: true };
    app.receive({ type: "languageState", generation: 1, requestId: 1, state: { ...state, pending: "ko" } });
    app.receive({ type: "languageData", generation: 1, requestId: 1, locale: "ko", json: locales.ko });
    app.receive({ type: "languageState", generation: 1, requestId: 1, state: { ...state, applied: "ko", pending: null } });
    expect(action("retire").textContent).toBe(korean.T.retire.go);
    expect(go.hasAttribute("data-click-guard")).toBe(true);
    vi.advanceTimersByTime(300);
    expect(go.hasAttribute("data-click-guard")).toBe(false);
    expect(retired()).toHaveLength(0);
    tap(go, 116, 100);
    expect(retired()).toHaveLength(1);
  });
  it("시간이 지나도 오프라인 비활성은 유지하고, 이전 장과 장면 제거에서 표시를 치운다", () => {
    const { go, action, retired, ready } = confirmAt(8);
    show(ready, false);
    vi.advanceTimersByTime(500);
    expect(go.hasAttribute("data-click-guard")).toBe(false);
    expect(go.disabled).toBe(true);
    show({ ...ready, revision: 8 }, true);
    action("prev").click();
    tap(action("next"), 108, 100);
    expect(go.hasAttribute("data-click-guard")).toBe(true);
    action("prev").click();
    expect(go.hasAttribute("data-click-guard")).toBe(false);
    tap(action("next"), 108, 100);
    expect(go.hasAttribute("data-click-guard")).toBe(true);
    action("back").click();
    expect(go.isConnected).toBe(false);
    expect(go.hasAttribute("data-click-guard")).toBe(false);
    vi.advanceTimersByTime(540);
    expect(retired()).toHaveLength(0);
  });
  it("같은 단추를 잇달아 누르거나, 떨어진 다른 단추를 누르거나, 글쇠로 누르는 것은 그대로다", () => {
    show(portView()); const other = second();
    tap(btn("port"), 100, 100); show(portView({ revision: 2 })); tap(btn("port"), 100, 100); expect(sent).toHaveLength(2);
    show(portView({ revision: 3 })); tap(other, 100, 160); expect(sent).toHaveLength(3);
    show(portView({ revision: 4 })); btn("port").click(); expect(sent).toHaveLength(4);
  });
});
it("행동이 받아들여졌는지 알려 준다", () => {
  show(portView()); expect(envs.port!.act({ type: "enter" })).toBe(true); expect(envs.port!.act({ type: "enter" })).toBe(false);
});
it("출항하거나 입항하면 초점이 새 화면으로 이어진다. 다른 데 있던 초점은 그대로다", () => {
  show(seaView()); btn("sea").focus(); show(portView()); expect(document.activeElement).toBe(root.querySelector('[data-fake="port"]'));
  open("chart").focus(); show(seaView()); expect(document.activeElement).toBe(open("chart"));
});
it("바다에서 새 게임으로 바뀌면 입항으로 치지 않는다", () => {
  let landed = 0; const port = (env: Env): Scene => ({ ...fake("port")(env), arrived: () => { landed += 1; } });
  document.body.innerHTML = '<div id="app"></div>'; root = document.getElementById("app")!;
  app = mountApp(root, () => {}, { port, sea: fake("sea"), fight: fake("fight"), chart: fake("chart"), log: fake("log"), hold: fake("hold"), fog: fake("fog"), far: fake("far"), off: fake("off"), ask: fake("ask"), last: fake("last"), dream: fake("dream"), retire: fake("retire") }, { initialCopy: testCopy() });
  show(seaView({ revision: 9 })); show(portView({ revision: 0 })); expect(landed).toBe(0);
});
it("알림은 글이 달라질 때만 고친다. 화면을 읽는 기기가 되풀이해 읽지 않는다", async () => {
  vi.useRealTimers(); const v = portView({ problem: { kind: "unsaved" } as View["problem"], notices: [{ kind: "done", agentId: "a", title: "일", at: 1 }] as unknown as View["notices"] });
  show(v); let n = 0; const seen = new MutationObserver((m) => { n += m.length; });
  for (const line of ['[role="alert"]', "footer"]) seen.observe(root.querySelector(line)!, { childList: true, characterData: true, subtree: true });
  show(v); show(v); await new Promise((r) => setTimeout(r, 20)); expect(n).toBe(0); expect(root.querySelector('[role="alert"]')!.textContent).toBe(T.problem.unsaved);
  show(portView()); await new Promise((r) => setTimeout(r, 20)); expect(n).toBeGreaterThan(0); seen.disconnect();
});

it("그림 묶음이 둘로 나뉘어 와도 앞의 그림이 남는다", async () => {
  const Real = globalThis.Image;
  class Fake { onload: (() => void) | null = null; onerror = null; set src(_: string) { queueMicrotask(() => this.onload?.()); } }
  vi.stubGlobal("Image", Fake);
  const pack = (name: string) => JSON.stringify({ files: [{ name, b64: "AA==" }] });
  show(portView());
  app.receive({ type: "art", json: pack("port-p1") }); await vi.advanceTimersByTimeAsync(5);
  app.receive({ type: "art", json: pack("port-q1") }); await vi.advanceTimersByTimeAsync(5);
  expect(envs.port!.art("port-p1")).not.toBeNull(); expect(envs.port!.art("port-q1")).not.toBeNull();
  vi.stubGlobal("Image", Real);
});
describe("누른 단추가 사라지면", () => {
  /** 단추 둘이 든 줄 둘. gone을 정해 두면 다음에 고칠 때 그렇게 바뀐다. */
  let change: () => void; let el: HTMLElement;
  const at = (q: string) => el.querySelector<HTMLElement>(q)!;
  const press = (q: string) => { at(q).focus(); expect(document.activeElement).toBe(at(q)); show(portView({ revision: 2 })); };
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>'; root = document.getElementById("app")!; change = () => {};
    const rows = (env: Env): Scene => { el = document.createElement("section"); el.innerHTML = '<ul><li id="a"><button>하나</button><button>다섯</button></li><li id="b"><button>둘</button></li></ul>'; const mine = el; void env; return { el, update: () => { if (mine === el) change(); }, destroy: () => {} }; };
    app = mountApp(root, () => {}, { ...createScenes(), port: rows, hold: rows }, { initialCopy: testCopy() });
    show(portView({ revision: 1 }));
  });
  it("초점은 그 단추가 있던 줄로 간다. 이어 누른 글쇠가 옆 단추를 누르지 않는다", () => {
    change = () => at("#a button:last-child")?.remove(); press("#a button:last-child"); expect(document.activeElement).toBe(at("#a"));
  });
  it("막히거나 숨어도 그렇다", () => {
    change = () => { at("#a button").setAttribute("disabled", ""); }; press("#a button"); expect(document.activeElement).toBe(at("#a"));
    change = () => { at("#a button").removeAttribute("disabled"); at("#a button").hidden = true; }; press("#a button:last-child"); at("#a button:last-child").focus();
    change = () => { at("#a button:last-child").hidden = true; at("#a button").hidden = false; }; press("#a button:last-child"); expect(document.activeElement).toBe(at("#a"));
  });
  it("줄까지 사라지면 그 바깥으로, 다 사라지면 화면으로 간다", () => {
    change = () => at("#b button")?.remove(); press("#b button"); expect(document.activeElement, "빈 껍데기").toBe(at("ul"));
    change = () => at("#b")?.remove(); at("#b").innerHTML = "<button>둘</button>"; press("#b button"); expect(document.activeElement).toBe(at("ul"));
    change = () => at("ul")?.remove(); press("#a button"); expect(document.activeElement).toBe(el);
  });
  it("남아 있는 단추, 화면이 스스로 옮긴 초점, 다른 데 있던 초점은 그대로다", () => {
    press("#a button"); expect(document.activeElement).toBe(at("#a button"));
    change = () => { at("#b")?.remove(); at("#a button").focus(); }; press("#b button"); expect(document.activeElement).toBe(at("#a button"));
    change = () => at("ul")?.remove(); (document.activeElement as HTMLElement).blur(); show(portView({ revision: 3 })); expect(document.activeElement).toBe(document.body);
  });
  it("넓은 창의 옆 칸에서도 그렇다", () => {
    size(1280, 800); open("hold").click(); expect(el.classList.contains("beside")).toBe(true);
    change = () => at("#a button:last-child:not(:first-child)")?.remove(); press("#a button:last-child"); expect(document.activeElement).toBe(at("#a"));
  });
});

describe("선장이 바뀔 때", () => {
  const cap = (o: Partial<View["captain"]>, v = portView()): View => ({ ...v, captain: { ...v.captain, ...o } });
  it("안개 해역의 항구에 처음 들어온 뒤에는 꿈을 묻고, 새 바다의 장면과 전투가 먼저다. 마지막 장면은 바다를 덮는다", () => {
    show({ ...cap({ ask: "new" }), fog: "new" }); expect(scenes()).toEqual(["fog"]); show(cap({ ask: "new" })); expect(scenes()).toEqual(["ask"]); show(cap({ ask: "seen" })); expect(scenes()).toEqual(["port"]);
    const s = seaView(), at = (scene: "open" | "seen"): View => ({ ...s, sea: { ...s.sea!, last: { dream: "trade", scene } } }); show(at("open")); expect(scenes()).toEqual(["last"]); show(at("seen")); expect(scenes()).toEqual(["sea"]);
  });
  it("꿈과 은퇴는 연 곳으로 돌아간다", () => {
    show(portView()); open("log").click(); envs.log!.open("dream"); expect(scenes()).toEqual(["dream"]); envs.dream!.back!(); expect(scenes()).toEqual(["log"]); expect(envs.log!.region!()).toBe("captain");
    open("log"); envs.log!.open(null); envs.port!.open("retire"); expect(scenes()).toEqual(["retire"]); envs.retire!.back!(); expect(scenes()).toEqual(["port"]);
  });
  it("앞서 본 번호로 보낼 수 있다", () => { show(portView({ revision: 4 })); envs.port!.act({ type: "dreamSeen" }, 2); expect(sent.at(-1)).toMatchObject({ revision: 2 }); });
  it("은퇴하면 화면을 새로 만들고 은퇴 화면은 닫힌다", () => {
    show(portView({ revision: 5 })); envs.port!.open("retire"); show(cap({ n: 2 }, portView({ revision: 6 }))); expect(scenes()).toEqual(["port"]); expect(gone).toContain("retire");
  });
});

describe("꿈과 은퇴 뒤에", () => {
  const with_ = (o: Partial<View["captain"]>, v = portView()): View => ({ ...v, captain: { ...v.captain, ...o } });
  it.each([[1280, 800], [393, 659]])("%i×%i: 은퇴 화면을 닫거나 새 선장이 되어도 초점이 화면에 남는다", (w, h) => {
    size(w, h); show(portView()); envs.port!.open("retire"); btn("retire").focus(); envs.retire!.open(null);
    expect(document.activeElement).toBe(root.querySelector('[data-fake="port"]'));
    envs.port!.open("retire"); btn("retire").focus(); show(with_({ n: 2 }));
    expect(scenes()).toEqual(["port"]); expect(document.activeElement).toBe(root.querySelector('[data-fake="port"]'));
  });
  it("초점이 밖에 있었으면 새 선장이 되어도 뺏지 않는다", () => {
    show(portView()); open("log").focus(); show(with_({ n: 2 })); expect(document.activeElement).toBe(open("log"));
  });
  it("꿈을 정하면 어디서 보는지 잠깐 알린다. 처음 열 때와 선장이 바뀔 때는 아니다", () => {
    const toast = () => root.querySelector(".toast")!.textContent;
    show(with_({ dream: "trade" })); expect(toast()).toBe(""); show(with_({ n: 2, dream: null })); show(with_({ n: 2, dream: "fleet" })); expect(toast()).toBe(LINES.dreamSet);
    vi.advanceTimersByTime(6000); expect(toast()).toBe("");
  });
});
