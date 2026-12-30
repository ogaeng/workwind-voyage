// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Env, Page, Panel, Scene, Spot } from "../../frame/app";
import { logScene } from "../../frame/scenes/log";
import { FACTION_TEXT, STANDING_TEXT } from "../../shared/content/crew";
import { DYE_TEXT, GOOD_TEXT, PART_TEXT, SHIP_TEXT } from "../../shared/content/index";
import { GUIDE, LINES } from "../../shared/content/lines";
import { RULES } from "../../shared/game/rules";
import type { Action, Job, LogEntry, View } from "../../shared/schema";
import { T } from "../../shared/text";
import { testCatalog as cat } from "../helpers/catalog";
import { captain } from "../helpers/game";
import { portView, seaView } from "../helpers/view";
import { testEnv } from "./env";

let el: HTMLElement; let scene: Scene; let opened: (Panel | null)[]; let sent: Action[]; let went: (Page | Spot | undefined)[]; let spot: Spot | null; let env: Env;
beforeEach(() => {
  opened = []; sent = []; went = []; spot = null;
  env = testEnv({ act: (a) => { sent.push(a); return true; }, open: (p, at) => { opened.push(p); went.push(at); }, spot: () => spot }, cat);
  scene = logScene()(env); el = scene.el; document.body.replaceChildren(el);
});
afterEach(() => { vi.useRealTimers(); });
const known = (v: View): View => ({ ...v, ports: v.ports.map((p) => ({ ...p, known: true })) });
const show = (v: View, online = true) => scene.update(known(v), online);
const part = (name: "jobs" | "found" | "past") => q(`button[data-part="${name}"]`)[0].click();
const q = (sel: string) => [...el.querySelectorAll<HTMLElement>(sel)].filter((e) => !e.closest("[hidden]"));
const log: LogEntry[] = [
  { k: "voyage", from: "p1", to: "p2", events: [{ id: "w1", choice: 0, outcome: 1 }], n: 1, at: 1 }, { k: "job", text: "c1", to: "p2", pay: 90, got: { money: 60 }, n: 1, at: 2 }, { k: "job", text: "errand", to: "p2", n: 1, at: 3 },
  { k: "part", part: "sail-big", n: 1, at: 4 }, { k: "found", id: "f1", n: 1, at: 5 }, { k: "grade", grade: 2, n: 2, at: 6 }, { k: "fog", n: 2, at: 7 },
];

it("최근 것이 위에 오고, 종류마다 문장이 있다", () => {
  show(portView({ log }));
  expect(q("[data-entry]").map((e) => e.dataset.entry)).toEqual(["fog", "grade", "found", "part", "job", "job", "voyage"]);
  const all = q("[data-entry]").map((e) => e.textContent!);
  [T.log.fog, T.log.grade, T.log.found("발견일"), T.log.part(PART_TEXT["sail-big"].name), T.log.errand("항구이"), T.log.job("항구이"), T.log.voyage("항구일", "항구이")].forEach((s, i) => expect(all[i]).toContain(s));
  expect(all[6]).toContain("빗물을 팔았다."); expect(all[5]).toContain(`${T.port.paid(90)} · ${T.port.giftGot(60, "", 0, 0)}`);
  expect(q("[data-entry]")[6].firstElementChild!.textContent).toBe("항구일 → 항구이 · 1번째 항해");
});
it("같은 일지를 다른 언어로 보면 선택한 결과 번호를 유지하고 새 본문만 표시한다", () => {
  const v = known(portView({ log }));
  scene.update(v, true);
  const row = () => q('[data-entry="voyage"]')[0];
  expect(row().textContent).toContain("빗물을 팔았다.");
  const events = env.copy.cat.events.map((e) => e.id !== "w1" ? e : {
    ...e, choices: e.choices.map((c, i) => ({ ...c, outcomes: c.outcomes.map((o, j) => ({ ...o, text: `R${i}.${j}` })) })),
  });
  Object.assign(env, { copyRevision: env.copyRevision + 1, copy: { ...env.copy, locale: "en", cat: { ...env.copy.cat, events } } });
  scene.update(v, true);
  expect(row().textContent).toContain("R0.1"); expect(row().textContent).not.toContain("빗물을 팔았다.");
  expect(sent).toEqual([]);
});
it("도감이 열린 채로 글만 바꾸면 선택과 스크롤은 유지되고 숨은 이름은 드러나지 않는다", () => {
  const v = known(portView({ codex: ["f1", "f2"], found: ["f1"] }));
  scene.update(v, true); part("found"); q('[data-found="f1"]')[0].click(); q('[data-found="f1"]')[0].focus();
  const body = q(".body")[0]; body.scrollTop = 120;
  const discoveries = env.copy.cat.discoveries.map((place) => ({ ...place, name: `L-${place.id}`, text: `D-${place.id}` }));
  Object.assign(env, { copyRevision: env.copyRevision + 1, copy: { ...env.copy, locale: "en", cat: { ...env.copy.cat, discoveries } } });
  scene.update(v, true);
  expect(q('[data-seen="f1"]')[0].textContent).toContain("D-f1");
  expect(document.activeElement).toBe(q('[data-found="f1"]')[0]); expect(body.scrollTop).toBe(120);
  expect(el.innerHTML).not.toContain("L-f3"); expect(sent).toEqual([]);
});
it("도감은 찾은 곳만 고를 수 있고, 못 찾은 곳은 이름 없는 물음표다", () => {
  show(portView({ codex: ["f2", "f1"], found: ["f1"] })); part("found");
  expect(q("[data-found]").map((e) => e.dataset.found)).toEqual(["f1", "f2"]);
  expect(q("[data-unfound]")).toHaveLength(3); expect(q("[data-seen]")[0].dataset.seen).toBe("f1"); // 가장 최근 것을 먼저 편다
  q('[data-found="f2"]')[0].click(); expect(q("[data-seen]")[0].textContent).toContain("발견이");
  expect(el.innerHTML).not.toContain("발견삼"); expect(el.innerHTML).not.toContain("f3");
});
it("먼저 펴는 것은 해역의 차례가 아니라 찾은 차례로 가장 최근 것이다", () => {
  show(portView({ codex: ["f1", "x1"], found: ["f1", "x1"] })); part("found"); expect(q("[data-seen]")[0].dataset.seen).toBe("x1");
  show(portView({ codex: ["f1", "x1", "f2"], found: ["f1", "x1", "f2"], revision: 2 })); expect(q("[data-found]").map((e) => e.dataset.found)).toEqual(["f1", "f2", "x1"]); expect(q("[data-seen]")[0].dataset.seen).toBe("f2"); // 안개를 다녀와 가까운 바다에서 찾았다
});
it("다음 목표가 맨 위에 있다", () => { show(portView({ nearFound: 1 })); expect(q("[data-goal]")[0].textContent).toContain(T.goal.find(1)); });
it("비었으면 비었다고 말한다", () => { show(portView()); expect(el.textContent).toContain(T.log.empty); });
it("처음에는 40줄, 더 보기로 40줄씩 늘고, 새 상태가 와도 줄지 않는다", () => {
  const many: LogEntry[] = Array.from({ length: 100 }, (_, i) => ({ k: "fog", n: i, at: i }));
  show(portView({ log: many })); expect(q("[data-entry]")).toHaveLength(40);
  q('button[data-act="more"]')[0].click(); expect(q("[data-entry]")).toHaveLength(80);
  show(portView({ log: many, revision: 2 })); expect(q("[data-entry]")).toHaveLength(80);
  q('button[data-act="more"]')[0].click(); expect(q("[data-entry]")).toHaveLength(100); expect(q('button[data-act="more"]')).toHaveLength(0);
});
it("글이 없는 옛 기록이 있어도 던지지 않고 건너뛴다", () => {
  show(portView({ log: [{ k: "found", id: "없는곳", n: 1, at: 1 }, { k: "voyage", from: "x", to: "y", events: [{ id: "z", choice: 9, outcome: 9 }], n: 1, at: 2 }], codex: ["없는곳"] }));
  expect(el.textContent).not.toContain("undefined");
});
it("닫기를 누르면 돌아간다", () => { show(portView()); q('button[data-act="back"]')[0].click(); expect(opened).toEqual([null]); });
const fogged = (o: Partial<View> = {}): View => { const v = portView(o); return { ...v, ports: [...v.ports, { id: "q1", region: "fog", cell: [1, 1], owner: "red", known: true, memo: null }] }; };
it("사건이 둘인 항해는 두 사건의 글을 줄을 나눠 적는다", () => {
  show(portView({ log: [{ k: "voyage", from: "p1", to: "p2", events: [{ id: "w1", choice: 0, outcome: 1 }, { id: "d1", choice: 0, outcome: 0, got: { goods: { good: "salt", n: 2, of: 2 } } }], n: 1, at: 1 }] }));
  const dims = [...q("[data-entry]")[0].querySelectorAll(".dim")].map((e) => e.textContent!);
  expect(dims).toHaveLength(2); expect(dims[0]).toContain("빗물을 팔았다."); expect(dims[1]).toContain("짐이다."); expect(dims[1]).toContain(T.sea.got.goods("소금", 2));
});
it("전투는 상대와 결과, 얻고 잃은 것을 적는다", () => {
  const name = cat.foes.find((f) => f.id === "red")!.name;
  show(portView({ log: [{ k: "fight", foe: "red", end: "win", got: { money: 300, part: "gun-red" }, n: 3, at: 1 }, { k: "fight", foe: "red", end: "part", n: 4, at: 2 }] }));
  const [part, win] = q("[data-entry]");
  expect(win.dataset.entry).toBe("fight"); expect(win.textContent).toContain(T.log.fight(name, T.log.fightEnd.win)); expect(win.textContent).toContain("+300G"); expect(win.textContent).toContain(T.sea.part(PART_TEXT["gun-red"].name));
  expect(part.textContent).toBe(T.log.fight(name, T.log.fightEnd.part)); // 얻고 잃은 것이 없으면 줄도 없다
});
it("도감은 해역마다 따로 세고, 안개 해역은 갈 수 있을 때부터 보인다", () => {
  show(portView({ codex: ["f1"], found: ["f1"] })); part("found"); expect(el.textContent).toContain(`${T.log.codex} 1/4`); expect(el.textContent).not.toContain(T.log.codexFog); expect(q("[data-unfound]")).toHaveLength(3);
  show(fogged({ codex: ["f1", "x2"], found: ["f1", "x2"] })); expect(q("h3").map((e) => e.textContent)).toEqual(expect.arrayContaining([`${T.log.codex} 1/4`, `${T.log.codexFog} 1/6`]));
  expect(q("[data-codex]").map((e) => e.dataset.codex)).toEqual(["near", "fog"]); expect(q("[data-unfound]")).toHaveLength(8);
  expect(q("[data-seen]")).toHaveLength(1); expect(q("[data-seen]")[0].dataset.seen).toBe("x2");
  q('[data-found="f1"]')[0].click(); expect(q("[data-seen]").map((e) => e.dataset.seen)).toEqual(["f1"]); expect((document.activeElement as HTMLElement).dataset.found).toBe("f1");
});
it("이 바다에서 찾을 수 있는 것을 다 찾으면 물음표가 남지 않는다. 앞 판에서 찾은 것은 그대로 걸려 있다", () => {
  const near = ["f1", "f2", "f3", "f4"]; show(portView({ codex: near, found: near })); part("found"); expect(el.textContent).toContain(`${T.log.codex} 4/4`); expect(q("[data-unfound]")).toHaveLength(0);
  show(portView({ codex: ["f5", "f1"], found: ["f1"] })); expect(el.textContent).toContain(`${T.log.codex} 2/5`); expect(q("[data-found]").map((e) => e.dataset.found)).toEqual(["f1", "f5"]);
  show(portView({ codex: ["f1", "f2", "f3", "f4", "f5", "f6", "f7"], found: [] })); expect(el.textContent).toContain(`${T.log.codex} 7/8`); // 자료에 있는 것보다 많이 세지 않는다
});
it("도감에는 실제 이름과 다를 때만 생김새를 덧붙인다", () => {
  const v = portView({ codex: ["f1"], found: ["f1"] });
  const rename = (name: string) => show({ ...v, captain: { ...v.captain, names: [{ id: "f1", name, cell: null }] } });
  rename("발견일"); part("found");
  expect(q("[data-seen] p").map((p) => p.textContent)).toEqual([cat.discoveries.find((d) => d.id === "f1")!.text]);
  rename("{n}$&<b>");
  expect(q("[data-seen] b").map((b) => b.textContent)).toEqual(["{n}$&<b>"]);
  expect(q("[data-seen] p.dim").map((p) => p.textContent)).toEqual(["생김새 · 발견일"]);
});
it("앞 판에서 찾은 안개 발견물이 있으면 갈 수 없어도 도감이 보인다", () => { show(portView({ codex: ["x1"] })); part("found"); expect(q("[data-codex]").map((e) => e.dataset.codex)).toEqual(["near", "fog"]); });
it("그림이 늦게 와도 고른 발견물의 초점이 남는다", () => {
  let pic: HTMLImageElement | null = null; const late = logScene()({ ...env, art: () => pic }); document.body.replaceChildren(late.el);
  const tile = () => late.el.querySelector<HTMLElement>('[data-found="f1"]')!;
  late.update(portView({ codex: ["f1"] }), true); late.el.querySelector<HTMLElement>('[data-part="found"]')!.click(); tile().focus();
  pic = document.createElement("img"); late.update(portView({ codex: ["f1"] }), true); expect(document.activeElement).toBe(tile()); late.destroy();
});

it("큰 배부터 세 세력과의 사이가 보이고, 배를 바꾼 일이 남는다", () => {
  show(portView()); expect(q("[data-faction]")).toHaveLength(0);
  show(portView({ log: [{ k: "ship", ship: "swift", n: 3, at: 1 }] }, { grade: 2 })); expect(q("[data-faction]").map((e) => e.dataset.faction)).toEqual(["blue", "lamp", "red"]);
  for (const f of q("[data-faction]")) expect(f.textContent).toContain(STANDING_TEXT.plain);
  expect(q('[data-faction="lamp"]')[0].textContent).toContain(FACTION_TEXT.lamp.line); expect(q("[data-entry]")[0].textContent).toContain(T.log.ship(SHIP_TEXT.swift.name));
});
it("돛을 물들인 줄에는 물감의 이름이 나온다", () => { show(portView({ log: [{ k: "dye", dye: "tea", n: 1, at: 1 }] })); expect(q("[data-entry]")[0].textContent).toContain(T.log.dye(DYE_TEXT.tea.name)); });

const job = (over: Partial<Job> = {}): Job => ({ id: "j1", text: "c1", kind: "carry", foe: null, from: "p1", to: "p2", good: null, count: 0, cells: 2, pay: 70, gift: null, ...over }) as Job;
const fish = job({ id: "f", text: "g1", kind: "fetch", good: "rope", count: 4, cells: 0, to: "p1", pay: 200 });
const row = (id: string) => q(`[data-job="${id}"]`)[0];
describe("의뢰 칸", () => {
  const on = () => q("button[data-part]").filter((b) => b.getAttribute("aria-pressed") === "true").map((b) => b.dataset.part);
  it("맡은 의뢰나 심부름이 있으면 의뢰가, 없으면 기록이 먼저 열린다. 보는 동안에는 다 끝나도 그 칸에 머문다", () => {
    show(portView()); expect(on()).toEqual(["past"]);
    scene = logScene()(env); el = scene.el; show(portView({ errand: job({ id: "e", text: "errand", kind: "errand" }) })); expect(on()).toEqual(["jobs"]);
    scene = logScene()(env); el = scene.el; show(portView({ jobs: [job()] })); expect(on()).toEqual(["jobs"]); expect(el.textContent).toContain(`${T.port.mine} ${T.port.of(1, RULES.jobsMax)}`);
    show(portView({ jobs: [], revision: 2 })); expect(on()).toEqual(["jobs"]); expect(q("p").map((e) => e.textContent)).toContain(T.jobs.none);
    part("past"); show(portView({ jobs: [job()], revision: 3 })); expect(on()).toEqual(["past"]);
  });
  it("꿈을 이룬 것을 아직 못 봤으면 선장 칸이 먼저 열린다. 건넬 의뢰가 있으면 의뢰가 먼저다", () => {
    const done = { captain: captain({ dream: "trade", done: { choice: 0 } }) };
    show(portView({ jobs: [job()] }, done)); expect(on()).toEqual(["captain"]);
    scene = logScene()(env); el = scene.el; show(portView({ jobs: [fish], goods: { rope: 4 } }, done)); expect(on()).toEqual(["jobs"]);
  });
  it("줄마다 형편과 이름과 삯, 어떻게 하면 끝나는지가 보인다. 심부름은 따로 센다", () => {
    const foe = cat.foes.find((f) => f.id === "red")!.name;
    const v = portView({ arrivals: 5, jobs: [job(), { ...fish, to: "p3" }, job({ id: "h", kind: "hunt", foe: "red", to: "p4", cells: 0 })], errand: job({ id: "e", text: "errand", kind: "errand", to: "p2", pay: 45 }) }, { goods: { rope: 1 } });
    show({ ...v, ports: v.ports.map((p) => (p.id === "p2" ? { ...p, memo: { n: 4, sell: { rope: 1 } } } : p)) });
    expect(q("[data-job]").map((e) => [e.dataset.job, e.dataset.state])).toEqual([["j1", "carry"], ["f", "gather"], ["h", "hunt"], ["e", "carry"]]);
    for (const s of [T.jobs.state.carry, T.jobs.carry, T.port.won(70), T.jobs.endCarry("항구이")]) expect(row("j1").textContent).toContain(s);
    for (const s of [T.jobs.state.gather, `${GOOD_TEXT.rope.name} 1/4`, T.jobs.endHand("항구삼"), T.jobs.low("항구이")]) expect(row("f").textContent).toContain(s);
    for (const s of [T.jobs.state.hunt, T.jobs.hunt(foe), T.jobs.endHunt("항구사")]) expect(row("h").textContent).toContain(s);
    expect(row("e").textContent).toContain(T.hold.errand); expect(q("h3")[0].textContent).toBe(`${T.port.mine} ${T.port.of(3, RULES.jobsMax)} · ${T.jobs.errands(1)}`);
  });
  it("파는 곳을 못 봤으면 모른다고 하고, 다 모으면 다 모았다고 한다", () => {
    show(seaView({ jobs: [{ ...fish, good: "glass", to: "p3" }] })); expect(row("f").textContent).toContain(T.jobs.lowNone);
    show(seaView({ jobs: [{ ...fish, to: "p3" }], goods: { rope: 4 } })); expect(row("f").dataset.state).toBe("ready"); expect(row("f").textContent).toContain(T.jobs.state.ready); expect(row("f").textContent).not.toContain(T.jobs.lowNone);
  });
  it("맡긴 항구에 물건을 갖고 정박했으면 여기서 바로 건넨다. 끊기면 막힌다", () => {
    show(portView({ jobs: [job(), fish], goods: { rope: 4 } })); expect(q("[data-job]")[0].dataset.job).toBe("f"); expect(q('button[data-act="hand"]')).toHaveLength(1);
    expect(q('button[data-part="jobs"] .bang')).toHaveLength(1); q('button[data-act="hand"]')[0].click(); expect(sent).toEqual([{ type: "hand", job: "f" }]);
    show(portView({ jobs: [job(), fish], goods: { rope: 4 } }), false); expect((q('button[data-act="hand"]')[0] as HTMLButtonElement).disabled).toBe(true);
    show(portView({ jobs: [job(), fish], goods: { rope: 3 } })); expect(q('button[data-act="hand"]')).toHaveLength(0); expect(q('button[data-part="jobs"] .bang')).toHaveLength(0);
  });
  it("한 줄만 펼쳐지고, 새 상태가 와도 펼친 줄이 남는다", () => {
    const v = portView({ jobs: [job({ gift: { kind: "money", size: "m" } }), job({ id: "j2", text: "r1", kind: "ride", to: "p3" })] });
    show(v); expect(q(".about")).toHaveLength(0);
    row("j1").querySelector<HTMLElement>('[data-act="job"]')!.click(); expect(q(".about")).toHaveLength(1);
    for (const s of ["날라 주게.", T.jobs.from("항구일"), T.port.carry("항구이", 2)]) expect(row("j1").textContent).toContain(s);
    show({ ...v, revision: 9 }); expect(row("j1").querySelector('[data-act="job"]')!.getAttribute("aria-expanded")).toBe("true");
    row("j2").querySelector<HTMLElement>('[data-act="job"]')!.click(); expect(q(".about")).toHaveLength(1); expect(row("j2").textContent).toContain("태워 주게.");
    row("j2").querySelector<HTMLElement>('[data-act="job"]')!.click(); expect(q(".about")).toHaveLength(0);
  });
  it("그만두기는 정박했을 때만 있고, 두 번 눌러야 보낸다. 끊기거나 다른 줄을 펴거나 칸을 옮기면 확인이 풀린다", () => {
    vi.useFakeTimers({ toFake: ["Date"] }); const v = portView({ jobs: [job(), job({ id: "j2" })] }), quit = () => q('button[data-act="abandon"]')[0];
    show(v); row("j1").querySelector<HTMLElement>('[data-act="job"]')!.click(); quit().click(); expect(quit().textContent).toBe(T.port.abandonSure);
    show({ ...v, revision: 9 }); expect(quit().textContent).toBe(T.port.abandonSure); // 새 상태가 와도 묻던 것은 남는다
    show(v, false); show(v); expect(quit().textContent).toBe(T.port.abandon);
    quit().click(); part("past"); part("jobs"); expect(quit().textContent).toBe(T.port.abandon);
    quit().click(); row("j2").querySelector<HTMLElement>('[data-act="job"]')!.click(); expect(quit().textContent).toBe(T.port.abandon);
    vi.advanceTimersByTime(900); quit().click(); vi.advanceTimersByTime(200); quit().click(); expect(sent).toEqual([]); vi.advanceTimersByTime(400); quit().click(); expect(sent).toEqual([{ type: "abandon", job: "j2" }]);
    show(seaView({ jobs: [job()] })); row("j1").querySelector<HTMLElement>('[data-act="job"]')!.click(); expect(q('button[data-act="abandon"]')).toHaveLength(0); expect(q('button[data-act="map"]')).toHaveLength(1);
  });
  it("해도에서 보기를 누르면 갈 항구와 의뢰를 들고 해도로 가고, 돌아오면 그 줄이 펴져 있다", () => {
    show(portView({ jobs: [job(), job({ id: "j2", to: "p4" })] })); row("j2").querySelector<HTMLElement>('[data-act="job"]')!.click(); q('button[data-act="map"]')[0].click();
    expect(opened).toEqual(["chart"]); expect(went).toEqual([{ port: "p4", job: "j2" }]);
    spot = { port: "p4", job: "j2" }; scene = logScene()(env); el = scene.el; show(portView({ jobs: [job(), job({ id: "j2", to: "p4" })] })); expect(row("j2").querySelectorAll(".about:not([hidden])")).toHaveLength(1); expect(q(".about")).toHaveLength(1);
    scene = logScene()(env); el = scene.el; show(portView()); expect(on()).toEqual(["jobs"]); expect(q(".about")).toHaveLength(0); // 그사이 끝난 의뢰면 펼 것이 없다
  });
  it("보던 의뢰를 건네 없어지면 초점은 남은 줄로 간다", () => {
    show(portView({ jobs: [fish, job()], goods: { rope: 4 } })); q('button[data-act="hand"]')[0].focus(); show(portView({ jobs: [job()], revision: 2 })); expect(row("j1").contains(document.activeElement)).toBe(true);
  });
  it("다른 의뢰가 끝나거나 차례가 바뀌어도 초점은 보던 의뢰에 남는다. 누르던 단추가 숨으면 그 줄로 간다", () => {
    const fold = (id: string) => row(id).querySelector<HTMLElement>('[data-act="job"]')!, three = [job(), job({ id: "j2", to: "p3" }), job({ id: "j3", to: "p4" })];
    show(portView({ jobs: three })); fold("j2").focus(); show(portView({ jobs: three.slice(1), revision: 2 })); expect(document.activeElement).toBe(fold("j2"));
    show(portView({ jobs: [job(), fish], goods: {}, revision: 3 })); fold("f").focus(); show(portView({ jobs: [job(), fish], goods: { rope: 4 }, revision: 4 })); expect(q("[data-job]")[0].dataset.job).toBe("f"); expect(document.activeElement).toBe(fold("f"));
    q('button[data-act="hand"]')[0].focus(); show(portView({ jobs: [job(), fish], goods: { rope: 1 }, revision: 5 })); expect(document.activeElement).toBe(fold("f"));
  });
  it("구해 오기를 펼치면 거기가 바로 가는 곳인지도 보인다", () => {
    show(portView({ jobs: [{ ...fish, to: "p2" }], goods: { rope: 4 } })); row("f").querySelector<HTMLElement>('[data-act="job"]')!.click(); expect(row("f").textContent).toContain(T.port.near);
    show(portView({ jobs: [fish], goods: { rope: 4 }, revision: 2 })); expect(row("f").textContent).not.toContain(T.port.near); expect(row("f").textContent).not.toContain(T.port.far); // 여기가 그곳이다
  });
  it("마지막 의뢰가 없어지면 초점은 제목으로 간다. 다른 데 있던 초점은 그대로다", () => {
    show(portView({ jobs: [fish], goods: { rope: 4 } })); q('button[data-act="hand"]')[0].focus(); show(portView({ jobs: [], revision: 2 })); expect(document.activeElement).toBe(q("h3")[0]); expect(q("h3")[0].textContent).toContain(T.port.mine);
    show(portView({ jobs: [job()], revision: 3 })); const past = q('button[data-part="past"]')[0]; past.focus(); show(portView({ jobs: [], revision: 4 })); expect(document.activeElement).toBe(past);
  });
});
describe("최근 끝낸 의뢰", () => {
  it("의뢰인의 인사말과 받은 것이 최근 것부터 열 건씩 보인다. 심부름과 덤도 있다", () => {
    const done: LogEntry[] = Array.from({ length: 12 }, (_, i) => ({ k: "job", text: "c1", to: "p2", pay: 100 + i, n: i, at: i }));
    show(portView({ jobs: [job()], log: [...done, { k: "job", text: "errand", to: "p3", n: 20, at: 20 }, { k: "job", text: "c1", to: "p2", pay: 90, got: { money: 60 }, n: 21, at: 21 }, { k: "fog", n: 1, at: 30 }] }));
    const list = () => q("[data-done]").map((e) => e.textContent!); expect(list()).toHaveLength(10);
    for (const s of ["고맙네.", "항구이", T.log.nth(21), "+90G", T.port.giftGot(60, "", 0, 0)]) expect(list()[0]).toContain(s);
    for (const s of [LINES.errandThanks, T.hold.errand, "항구삼"]) expect(list()[1]).toContain(s); expect(list()[1]).not.toContain("+");
    q('button[data-act="moreDone"]')[0].click(); expect(list()).toHaveLength(14); expect(q('button[data-act="moreDone"]')).toHaveLength(0);
  });
  it("현상금은 입항하기 전에 끝나지만, 같은 항해에서 마친 짐과 같은 번호로 적는다", () => {
    show(portView({ jobs: [job()], log: [{ k: "job", text: "h-red", to: "p2", pay: 300, n: 12, at: 1 }, { k: "voyage", from: "p1", to: "p2", events: [], n: 13, at: 2 }, { k: "job", text: "c1", to: "p2", pay: 90, n: 13, at: 3 }] }));
    expect(q("[data-done]").map((e) => e.textContent!.includes(T.log.nth(13)))).toEqual([true, true]);
  });
  it("더 보기를 끝까지 눌러 단추가 숨으면 초점은 새로 나온 첫 줄로 간다. 항해 기록도 같다", () => {
    const many: LogEntry[] = Array.from({ length: 45 }, (_, i) => ({ k: "job", text: "c1", to: "p2", pay: i, n: i, at: i }));
    show(portView({ jobs: [job()], log: many.slice(0, 15) })); const more = q('button[data-act="moreDone"]')[0]; more.focus(); more.click(); expect(more.hidden).toBe(true); expect(document.activeElement).toBe(q("[data-done]")[10]);
    show(portView({ jobs: [job()], log: many, revision: 2 })); part("past"); const past = q('button[data-act="more"]')[0]; past.focus(); past.click(); expect(past.hidden).toBe(true); expect(document.activeElement).toBe(q("[data-entry]")[40]);
  });
  it("없으면 없다고 하고, 글이 사라진 옛 의뢰도 던지지 않는다", () => {
    show(portView({ jobs: [job()] })); expect(el.textContent).toContain(T.jobs.recentNone);
    show(portView({ jobs: [job()], log: [{ k: "job", text: "없는글", to: "p2", n: 1, at: 1 }] })); expect(q("[data-done]")).toHaveLength(1); expect(q("[data-done]")[0].textContent).not.toContain("undefined");
  });
});
describe("갑판장의 귀띔", () => {
  const ids = () => q("[data-guide]").map((e) => e.dataset.guide), open = () => q('button[data-act="guide"]')[0].click();
  it("접혀 있다가 누르면 펴진다. 아직 열리지 않은 것은 새지 않는다", () => {
    show(portView()); expect(ids()).toEqual([]); open(); expect(ids()).toEqual(GUIDE.filter((g) => g.grade === undefined).map((g) => g.id)); expect(q('button[data-act="guide"]')[0].getAttribute("aria-expanded")).toBe("true");
    show(portView({ revision: 2 }, { grade: 2 })); expect(ids()).toContain("omen"); expect(ids()).not.toContain("isles");
    show(portView({ revision: 3 }, { grade: 3 })); expect(ids()).toEqual(GUIDE.filter((g) => (g.grade ?? 0) <= 3).map((g) => g.id)); expect(ids()).toContain("shards"); expect(ids()).not.toContain("blank");
    show(portView({ revision: 4 }, { grade: 4 })); expect(ids()).toEqual(GUIDE.map((g) => g.id)); open(); expect(ids()).toEqual([]);
  });
  it("펴면 작은 화면에서도 첫 귀띔이 보이게 필요한 만큼만 내린다. 접을 때는 내리지 않는다", () => {
    const seen: [Element, unknown][] = [], was = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (this: Element, o?: unknown) { seen.push([this, o]); };
    try {
      show(portView()); seen.length = 0; open(); expect(seen).toEqual([[q("[data-guide]")[0], { block: "nearest" }]]);
      seen.length = 0; open(); expect(seen).toEqual([]);
    } finally { Element.prototype.scrollIntoView = was; }
  });
  it("작은 배로도 싸워 봤으면 싸움의 귀띔이 보인다", () => {
    show(portView({ log: [{ k: "fight", foe: "red", end: "part", n: 1, at: 1 }] })); open(); expect(ids()).toEqual(expect.arrayContaining(["omen", "again", "mate"])); expect(ids()).not.toContain("crew");
  });
});
