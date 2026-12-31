// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, onTestFinished } from "vitest";
import { fakeCanvas, nextFrame } from "./fake-canvas";
import type { Env, Page, Panel, Scene, Spot } from "../../frame/app";
import { dreamScene } from "../../frame/scenes/dream";
import { holdScene } from "../../frame/scenes/hold";
import { logScene } from "../../frame/scenes/log";
import { portScene } from "../../frame/scenes/port";
import { fogScene } from "../../frame/scenes/sea";
import { DREAM_TEXT, NAMES } from "../../shared/content/captain";
import { LINES } from "../../shared/content/lines";
import { PART_TEXT } from "../../shared/content/things";
import { RULES } from "../../shared/game/rules";
import type { Action, LogEntry, PartId, Past, View } from "../../shared/schema";
import { T } from "../../shared/text";
import { testCatalog as cat } from "../helpers/catalog";
import { portView, seaView } from "../helpers/view";
import { testEnv } from "./env";

let sent: Action[]; let opened: [Panel | null, Page | Spot | undefined][]; let backs: number; let page: Page | null; let scene: Scene | null = null;
let env: Env;
beforeEach(() => {
  sent = []; opened = []; backs = 0; page = null; document.body.replaceChildren();
  env = testEnv({ act: (a) => { sent.push(a); return true; }, open: (p, at) => { opened.push([p, at]); }, back: () => { backs += 1; }, region: () => page }, cat);
});
afterEach(() => { scene?.destroy(); scene = null; });
const mount = (make: (env: Env) => Scene, v: View, online = true): Scene => { scene?.destroy(); scene = make(env); document.body.replaceChildren(scene.el); scene.update(v, online); return scene; };
const q = <E extends HTMLElement = HTMLElement>(sel: string) => [...document.body.querySelectorAll<E>(sel)].filter((e) => !e.closest("[hidden]"));
const btn = (act: string) => q<HTMLButtonElement>(`[data-act="${act}"]`)[0];
const text = () => q("*").filter((e) => e.children.length === 0).map((e) => e.textContent).join(" ");
const cap = (o: Partial<View["captain"]>, v = portView()): View => ({ ...v, captain: { ...v.captain, ...o } });
const past = (o: Partial<Past> = {}): Past => ({
  n: 1, name: null, dream: "trade", done: { choice: 0 }, since: 0, until: 86_400_000 * 9, arrivals: 70, start: "p1", tone: 3, look: { ship: "plain", sail: "sail-plain", dye: null, grade: 2 },
  crew: [{ id: "star", sailed: 30, tale: 2 }], heir: "star", found: ["f1"], names: [], best: 12_000, grown: ["p1"], beaten: [], fought: false, ...o,
});

describe("큰 꿈 고르기", () => {
  const card = (id: string) => q<HTMLButtonElement>(`[data-dream="${id}"] button`)[0];
  it("꿈 셋이 보이고, 누르면 세 걸음과 마지막 항해가 펼쳐진다. 고르기 전에는 정할 수 없다", () => {
    mount(dreamScene("ask"), cap({ ask: "new" }));
    for (const d of Object.values(DREAM_TEXT)) { expect(text()).toContain(d.name); expect(text()).toContain(d.line); }
    expect(btn("pickDream").disabled).toBe(true); expect(text()).not.toContain(DREAM_TEXT.promise.steps[0]);
    card("promise").click(); for (const s of DREAM_TEXT.promise.steps) expect(text()).toContain(s);
    expect(card("promise").getAttribute("aria-expanded")).toBe("true"); expect(btn("pickDream").disabled).toBe(false);
    btn("pickDream").click(); expect(sent).toEqual([{ type: "dream", dream: "promise" }]); // 이름은 짓지 않아도 된다
  });
  it("이름은 후보에서 고르거나 직접 쓴다. 쓸 수 없는 이름이면 막힌다", () => {
    mount(dreamScene("ask"), cap({ ask: "new" })); card("fleet").click();
    const names = () => q('[data-act="name"]').map((b) => b.textContent!), first = names(); expect(first).toHaveLength(3); for (const n of first) expect(NAMES).toContain(n);
    btn("again").click(); expect(names().some((n) => first.includes(n))).toBe(false);
    q('[data-act="name"]')[1].click(); btn("pickDream").click(); expect(sent.at(-1)).toEqual({ type: "dream", dream: "fleet", name: names()[1] });
    const input = q<HTMLInputElement>("input")[0], type = (s: string) => { input.value = s; input.dispatchEvent(new Event("input")); };
    type("아홉글자가넘는이름"); expect(btn("pickDream").disabled).toBe(true); expect(input.value).toBe("아홉글자가넘는이름"); // 쓰던 글은 지우지 않는다
    type("  파도 "); btn("pickDream").click(); expect(sent.at(-1)).toEqual({ type: "dream", dream: "fleet", name: "파도" });
  });
  it("저절로 뜬 화면에서는 미룰 수 있고, 연 화면에서는 닫는다", () => {
    mount(dreamScene("ask"), cap({ ask: "new" })); btn("dreamLater").click(); expect(sent).toEqual([{ type: "dreamLater" }]); expect(btn("back")).toBeUndefined();
    mount(dreamScene("panel"), cap({ ask: "seen" })); expect(btn("dreamLater")).toBeUndefined(); btn("back").click(); expect(backs).toBe(1);
    card("trade").click(); btn("pickDream").click(); expect(sent.at(-1)).toEqual({ type: "dream", dream: "trade" }); expect(backs).toBe(2); // 고르면 선장 칸으로 돌아간다
  });
  it("저절로 뜬 화면을 새로 만들어도 고른 꿈과 쓰던 이름이 남는다. 선장이 바뀌면 비운다", () => {
    const ask = dreamScene("ask"), input = () => q<HTMLInputElement>("input")[0];
    mount(ask, cap({ ask: "new" })); card("promise").click(); input().value = "바다"; input().dispatchEvent(new Event("input"));
    mount(ask, cap({ ask: "new" })); expect(card("promise").getAttribute("aria-expanded")).toBe("true"); expect(input().value).toBe("바다");
    input().value = ""; input().dispatchEvent(new Event("input")); q('[data-act="name"]')[1].click(); const name = q('[data-act="name"]')[1].textContent;
    mount(ask, cap({ ask: "new" })); expect(q('[data-act="name"][aria-pressed="true"]').map((b) => b.textContent)).toEqual([name]);
    btn("pickDream").click(); expect(sent).toEqual([{ type: "dream", dream: "promise", name }]);
    mount(ask, cap({ ask: "new", n: 2, name: "하늘" })); expect(card("promise").getAttribute("aria-expanded")).toBe("false");
  });
  it("언어를 바꿔도 선장 후보 번호와 고른 초안은 유지하고 나머지 후보만 새 글로 표시한다", () => {
    const v = cap({ ask: "new" }), s = mount(dreamScene("ask"), v);
    card("fleet").click(); btn("again").click();
    const choices = q<HTMLButtonElement>('[data-act="name"]'), initial = choices.map((b) => b.textContent ?? "");
    choices[1].click(); choices[1].focus();
    const names = NAMES.map((_, i) => `N${i}`);
    Object.assign(env, { copyRevision: env.copyRevision + 1, copy: { ...env.copy, locale: "en", NAMES: names } });
    s.update(v, true);
    expect(q('[data-act="name"]').map((b) => b.textContent)).toEqual([names[NAMES.indexOf(initial[0])], initial[1], names[NAMES.indexOf(initial[2])]]);
    expect(document.activeElement).toBe(choices[1]); expect(choices[1].getAttribute("aria-pressed")).toBe("true");
    expect(sent).toEqual([]);
    btn("pickDream").click();
    expect(sent).toEqual([{ type: "dream", dream: "fleet", name: initial[1] }]);
  });
  it("선장 이름의 약칭을 표시하더라도 읽기 이름은 전체이며 입력은 보존된다", () => {
    const v = cap({ ask: "new" }), s = mount(dreamScene("ask"), v);
    card("fleet").click();
    const input = q<HTMLInputElement>("[data-naming] input")[0], label = input.closest("label")!;
    expect(label.querySelector(".name-write-short")).toBeNull();
    input.value = "파도"; input.focus(); input.setSelectionRange(1, 2);
    Object.assign(env, { copyRevision: env.copyRevision + 1, copy: {
      ...env.copy, locale: "en", short: new Map([["ui/naming/write", "Other"], ["ui/dream/write", "Custom"]]),
      T: { ...env.copy.T, dream: { ...env.copy.T.dream, write: "Type a name" } },
    } });
    s.update(v, true);
    expect(label.querySelector(".name-write-short")?.textContent).toBe("Custom");
    expect(label.querySelector(".name-write-full")?.textContent).toBe("Type a name");
    expect(input.getAttribute("aria-label")).toBe("Type a name");
    expect(document.activeElement).toBe(input);
    expect([input.value, input.selectionStart, input.selectionEnd]).toEqual(["파도", 1, 2]);
    expect(sent).toEqual([]);
  });
  it("끊겨도 쓰던 이름과 초점이 남고, 정하는 단추만 막힌다", () => {
    const s = mount(dreamScene("ask"), cap({ ask: "new" })); card("fleet").click(); const input = q<HTMLInputElement>("input")[0]; input.focus();
    s.update(cap({ ask: "new" }), false); expect(input.disabled).toBe(false); expect(document.activeElement).toBe(input); expect(btn("pickDream").disabled).toBe(true); expect(btn("dreamLater").disabled).toBe(true);
  });
  it("바꿀 때는 한 번뿐이라고 알리고, 지금 꿈은 고를 수 없고, 이름은 다시 묻지 않는다", () => {
    mount(dreamScene("panel"), cap({ ask: "seen", dream: "trade", name: "파도" }));
    expect(card("trade").disabled).toBe(true); card("fleet").click(); expect(text()).toContain(T.dream.swap); expect(q("[data-naming]")).toHaveLength(0);
    btn("pickDream").click(); expect(sent).toEqual([{ type: "dream", dream: "fleet" }]);
    mount(dreamScene("panel"), cap({ ask: "seen", dream: "fleet", changed: true })); card("trade").click(); expect(btn("pickDream").disabled).toBe(true); expect(text()).toContain(T.captain.changed);
  });
  it("수배가 사라진다는 말은 붉은 돛 꿈에서 수배를 맡았을 때만 한다", () => {
    const hunt = { id: "h", text: "c1", kind: "hunt" as const, foe: "redfox" as const, from: "p1", to: "p2", good: null, count: 0, cells: 0, pay: 300, gift: null };
    mount(dreamScene("panel"), cap({ ask: "seen", dream: "fleet", name: "파도" }, portView({ jobs: [hunt] }))); card("trade").click();
    expect(text()).toContain("꿈을 바꾸면 다시 바꿀 수 없습니다. 맡은 수배는 사라집니다");
    mount(dreamScene("panel"), cap({ ask: "seen", dream: "fleet", name: "파도" }, portView({ jobs: [{ ...hunt, foe: "red" }] }))); card("trade").click(); expect(text()).toContain(T.dream.swap); expect(text()).not.toContain(T.dream.hunt);
    mount(dreamScene("panel"), cap({ ask: "seen", dream: "promise", name: "파도" }, portView({ jobs: [hunt] }))); card("trade").click(); expect(text()).not.toContain(T.dream.hunt);
  });
  it("바다에서는 바꾸지 못하고, 끊기면 막힌다", () => {
    mount(dreamScene("panel"), cap({ ask: "seen", dream: "trade" }, seaView())); card("fleet").click(); expect(btn("pickDream").disabled).toBe(true); expect(text()).toContain(T.captain.atPort);
    mount(dreamScene("ask"), cap({ ask: "new" }), false); card("trade").click(); expect(btn("pickDream").disabled).toBe(true); expect(btn("dreamLater").disabled).toBe(true);
  });
});

describe("일지의 선장 칸", () => {
  const open = (v: View, online = true) => { page = "captain"; return mount(logScene(), v, online); };
  it("꿈을 고르기 전에는 고르는 때를 알리고, 물은 뒤에는 고르기가 있다", () => {
    open(portView()); expect(text()).toContain(T.captain.noDream); expect(text()).toContain(T.captain.noAsk); expect(btn("chooseDream")).toBeUndefined();
    open(cap({ ask: "seen" })); btn("chooseDream").click(); expect(opened).toEqual([["dream", undefined]]);
  });
  it("걸음마다 얼마나 찼는지 보이고, 한 번 바꾼 뒤에는 바꾸기가 없다", () => {
    const steps = [{ n: 4, max: 4 }, { n: 3, max: 8 }];
    open(cap({ ask: "seen", dream: "promise", name: "파도", steps }));
    const s = q("[data-step]"); expect(s).toHaveLength(3); expect(s[0].textContent).toContain(T.captain.met); expect(s[1].textContent).toContain("3/8"); expect(s[2].textContent).toContain(DREAM_TEXT.promise.last);
    expect(q("[data-captain]")[0].textContent).toContain("파도"); btn("changeDream").click(); expect(opened.at(-1)).toEqual(["dream", undefined]);
    open(cap({ ask: "seen", dream: "promise", steps, changed: true })); expect(btn("changeDream")).toBeUndefined(); expect(text()).toContain(T.captain.changed);
    open(cap({ ask: "seen", dream: "promise", steps }, seaView())); expect(btn("changeDream").disabled).toBe(true); expect(text()).toContain(T.captain.atPort);
  });
  it("채비는 금액과 수량을 구분하며 한 번만 필요한 조건은 수를 붙이지 않는다", () => {
    const v = portView();
    open(cap({ ask: "seen", dream: "trade", steps: [{ n: 1, max: 1 }, { n: 3, max: 3 }] }, {
      ...v,
      port: { ...v.port!, last: { ms: 1, tailwindMs: 0, supply: 5, ok: false, needs: [{ k: "money", n: 70, max: 100 }, { k: "wax", n: 1, max: 2 }, { k: "port", n: 1, max: 1 }], pays: { money: 0, goods: {} } } },
    }));
    expect(q("[data-step] [data-need]").map((e) => e.textContent)).toEqual(["· 잔치 비용 70G/100G", "· 밀랍 1/2", "✓ 먼 바다 항구에서 떠나기 갖춤"]);
  });
  it("상단의 꿈 첫 걸음은 지갑이 아니라 가장 많이 쥐었던 돈이라 그렇게 적는다", () => {
    open(cap({ ask: "seen", dream: "trade", steps: [{ n: 4373, max: 10_000 }, { n: 0, max: 3 }] }));
    expect(q("[data-step]")[0].querySelector(".tag")!.textContent).toBe(T.captain.best(T.port.won(4373)));
  });
  it("상단의 꿈 둘째 걸음에는 해역마다 가장 키운 항구를 적는다. 투자한 곳이 없으면 적지 않는다", () => {
    const steps = [{ n: 10_000, max: 10_000 }, { n: 1, max: 3 }], v0 = cap({ ask: "seen", dream: "trade", steps }), v = { ...v0, ports: v0.ports.map((p) => ({ ...p, known: true })) }, name = (id: string) => cat.ports.find((p) => p.id === id)!.name, R = T.chart.region;
    open({ ...v, invested: { p1: 3, p2: 2 } }); let s = q("[data-step]")[1].textContent!;
    expect(s).toContain(`✓ ${T.captain.built(R.near, name("p1"), 3)}`); expect(s).toContain(`· ${T.captain.built(R.fog, null, 0)}`); expect(s).toContain(`· ${T.captain.built(R.far, null, 0)}`);
    open({ ...v, invested: { p2: 2 } }); s = q("[data-step]")[1].textContent!; expect(s).toContain(`· ${T.captain.built(R.near, name("p2"), 2)}`);
    open({ ...v, invested: {} }); expect(q("[data-step]")[1].querySelectorAll("li")).toHaveLength(0);
  });
  it("꿈을 이루면 은퇴하기가 생기고, 처음 본 것을 한 번 알린다", () => {
    const done = cap({ ask: "seen", dream: "trade", steps: [{ n: 1, max: 1 }, { n: 3, max: 3 }], me: past() });
    // 다른 칸이 먼저 열리면(건넬 의뢰가 있으면) 선장 칸의 표시를 보고 눌러야 본 것이다
    const hand = { ...done, port: { ...done.port!, id: "p1" }, jobs: [{ id: "f", text: "g1", kind: "fetch" as const, foe: null, from: "p2", to: "p1", good: "rope" as const, count: 1, cells: 0, pay: 50, gift: null }], goods: { rope: 1 } };
    page = null; mount(logScene(), hand); expect(q('[data-part="captain"] .bang')).toHaveLength(1); expect(sent).toEqual([]);
    q('[data-part="captain"]')[0].click(); expect(sent).toEqual([{ type: "dreamSeen" }]);
    // 그 밖에는 선장 칸이 먼저 열려 바로 본 것이 된다
    sent = []; mount(logScene(), done); expect(q('[data-part="captain"][aria-pressed="true"]')).toHaveLength(1); expect(sent).toEqual([{ type: "dreamSeen" }]);
    open(cap({ ...done.captain, me: past({ done: { choice: 0, seen: true } }) })); expect(q(".bang")).toHaveLength(0); expect(sent).toHaveLength(1);
    btn("openRetire").click(); expect(opened.at(-1)).toEqual(["retire", undefined]); expect(text()).toContain(T.captain.dreams(1, 4));
  });
  it("지난 선장의 배도 합성용 그림판이 나중에 돌아오면 다시 보인다", async () => {
    const fake = fakeCanvas(); onTestFinished(fake.restore);
    const image = new Image();
    page = "captain";
    mount(() => logScene()({ ...env, art: () => image }), cap({ n: 2, past: [past()] }));
    q("[data-past] button")[0].click();
    const ship = q<HTMLCanvasElement>("[data-past] canvas.ship")[0];
    const layer = fake.drawn.get(ship)![0] as HTMLCanvasElement;
    layer.dispatchEvent(new Event("contextlost"));
    fake.blockLayers(true);
    ship.dispatchEvent(new Event("contextrestored"));
    expect(ship.hidden).toBe(true);
    fake.blockLayers(false);
    layer.dispatchEvent(new Event("contextrestored"));
    await nextFrame();
    expect(ship.hidden).toBe(false);
    expect(fake.drawn.get(ship)!.at(-1)).not.toBe(layer);
  });
  it("지난 선장은 최근 사람이 위이고, 누르면 이야기가 펼쳐진다. 같은 꿈은 한 번만 센다", () => {
    open(cap({ n: 3, name: "셋째", past: [past(), past({ n: 2, name: "둘째" })] }));
    expect(q("[data-past]").map((e) => e.dataset.past)).toEqual(["2", "1"]); expect(text()).toContain(T.captain.dreams(1, 4)); expect(q("[data-past] p")).toHaveLength(0);
    q("[data-past] button")[0].click(); expect(q('[data-past="2"] p')).toHaveLength(8); expect(q('[data-past="2"]')[0].textContent).toContain("둘째"); expect(q('[data-past="1"]')[0].textContent).toContain(T.captain.first);
  });
  it("지난 선장 이야기가 열린 채로 언어를 바꿔도 그때의 이름과 초점은 남는다", () => {
    const v = cap({ n: 3, past: [past({ name: "첫선장" }), past({ n: 2, name: "둘째선장" })] });
    const s = open(v), row = q('[data-past="2"]')[0], fold = row.querySelector("button")!;
    fold.click(); fold.focus();
    const { story } = env.copy;
    Object.assign(env, { copyRevision: env.copyRevision + 1, copy: {
      ...env.copy, locale: "en", story: { ...story, line: (slot: number, index: number) => `S${slot}.${index}` },
    } });
    s.update(v, true);
    expect(q('[data-past="2"]')[0]).toBe(row);
    expect(fold.getAttribute("aria-expanded")).toBe("true"); expect(document.activeElement).toBe(fold);
    expect(row.textContent).toContain("둘째선장"); expect(q('[data-past="2"] p').map((p) => p.textContent?.slice(0, 2))).toEqual(["S0", "S1", "S2", "S3", "S4", "S5", "S6", "S7"]);
    expect(sent).toEqual([]);
  });
  it("기록에 걸음과 마지막 항해와 이룬 꿈이 남는다", () => {
    const log: LogEntry[] = [{ k: "step", dream: "fleet", step: 1, n: 3, at: 1 }, { k: "voyage", from: "p1", to: "p1", events: [], last: { dream: "fleet", won: false }, n: 4, at: 2 }, { k: "voyage", from: "p1", to: "p1", events: [], last: { dream: "fleet", won: true }, n: 5, at: 3 }, { k: "dream", dream: "fleet", n: 5, at: 4 }];
    page = null; mount(logScene(), portView({ log })); const [dream, won, lost, step] = q("[data-entry]").map((e) => e.textContent!);
    expect(step).toContain(T.last.step(DREAM_TEXT.fleet.name, 1)); expect(lost).toContain(T.last.logLost); expect(lost).toContain(`${DREAM_TEXT.fleet.last} · 4번째 항해`);
    expect(won).toContain(`${DREAM_TEXT.fleet.last} · 5번째 항해`); expect(won).not.toContain(T.last.logLost); expect(won).not.toContain(T.sea.seeking);
    expect(dream).toBe("꿈을 이뤘습니다 · 붉은 돛 함대 꺾기");
  });
});

describe("항구에서 알리는 선장의 일", () => {
  const steps = [{ n: 1, max: 1 }, { n: 3, max: 3 }], plan = (o: Partial<NonNullable<NonNullable<View["port"]>["last"]>> = {}) => ({ ms: 1_800_000, tailwindMs: 0, supply: 5, ok: true, needs: [{ k: "near" as const, n: 3, max: 3 }, { k: "money" as const, n: 6000, max: 6000 }], pays: { money: 6000, goods: { salt: 3 } }, ...o });
  const at = (last: ReturnType<typeof plan> | null, o: Partial<View["captain"]> = {}, v = portView()): View => { const x = cap({ ask: "seen", dream: "trade", steps, ...o }, v); return { ...x, port: { ...x.port!, last } }; };
  const tab = (name: string) => q(`[data-tab="${name}"]`)[0].click();
  it("서버가 재시작하면 같은 비용이라도 마지막 항해를 다시 확인한다", () => {
    let epoch = "first";
    env = { ...env, get epoch() { return epoch; } };
    const s = mount(portScene(), at(plan()));
    tab("depart");
    btn("last").click();
    epoch = "second";
    s.update(at(plan()), true);
    btn("last").click();
    expect(sent).toEqual([]);
    btn("last").click();
    expect(sent).toEqual([{ type: "last" }]);
  });
  it("출항 맨 위에 마지막 항해가 있다. 모자란 것을 적고, 갖추면 두 번 눌러 떠난다", () => {
    mount(portScene(), at(plan({ ok: false, needs: [{ k: "near", n: 1, max: 3 }] }))); tab("depart"); expect(q("[data-last]")[0].textContent).toContain("1/3"); expect(btn("last")).toBeUndefined();
    mount(portScene(), at(plan())); tab("depart"); expect(q("[data-last]")[0].textContent).toContain(T.port.won(6000));
    btn("last").click(); expect(sent).toEqual([]); expect(btn("last").textContent).toContain(T.last.sure); btn("last").click(); expect(sent).toEqual([{ type: "last" }]);
    btn("last").click(); tab("market"); tab("depart"); expect(btn("last").textContent).toContain(T.last.go); // 칸을 옮기면 묻던 것이 풀린다
    const s = mount(portScene(), at(plan())); tab("depart"); btn("last").click(); expect(btn("last").textContent).toContain(T.last.sure);
    s.update(at(plan()), true); expect(btn("last").textContent).toContain(T.last.sure);
    s.update(at(plan({ pays: { money: 6000, goods: { mirror: 3 } } })), true); expect(btn("last").textContent).toContain(T.last.go); // 낼 것이 달라지면 다시 묻는다
    btn("last").click(); s.update(at(plan({ pays: { money: 6000, goods: { mirror: 3 } } }), {}, portView({ supply: 9 })), true); expect(btn("last").textContent).toContain(T.last.go); // 보급품이 달라져도 그렇다
    mount(portScene(), at(null)); tab("depart"); expect(q("[data-last]")).toHaveLength(0);
  });
  it("의뢰에 쓸 물건이 빠지거나 창고가 모자라면 알린다", () => {
    const v = at(plan(), {}, portView({ goods: { salt: 3 }, jobs: [{ id: "j", text: "g1", kind: "fetch", foe: null, from: "p1", to: "p1", good: "salt", count: 2, cells: 0, pay: 9, gift: null }], cells: { used: 3, max: 7 } }));
    mount(portScene(), v); tab("depart"); expect(text()).toContain(T.last.jobGoods("소금")); expect(text()).toContain(T.last.room); expect(btn("last").disabled).toBe(false);
    mount(portScene(), { ...v, cells: { used: 3, max: 8 } }); tab("depart"); expect(text()).not.toContain(T.last.room);
  });
  it("기함에게 가기 전에 가진 더 센 포를 안 달았으면 알린다", () => {
    const go = (gun: PartId, owned: PartId[], dream: "fleet" | "trade" = "fleet") => { const b = portView(); mount(portScene(), at(plan(), { dream }, portView({ parts: { ...b.parts, gun, owned: [...b.parts.owned, ...owned] } }))); tab("depart"); return q("[data-last]")[0].textContent!; };
    const tip = (id: PartId) => T.last.betterGun(PART_TEXT[id].name);
    expect(go("gun-lamp", ["gun-lamp", "gun-red"])).toContain(tip("gun-red")); expect(go("gun-lamp", ["gun-lamp", "gun-red", "gun-star"])).toContain(tip("gun-star"));
    expect(go("gun-red", ["gun-red", "gun-star"])).not.toContain(tip("gun-star")); expect(go("gun-lamp", ["gun-lamp"])).not.toContain(tip("gun-red")); expect(go("gun-lamp", ["gun-lamp", "gun-red"], "trade")).not.toContain(tip("gun-red"));
  });
  it("이번 정박에 찬 걸음을 한마디로, 꿈을 이룬 뒤에는 은퇴하기를 함께 보인다", () => {
    const log: LogEntry[] = [{ k: "step", dream: "trade", step: 1, n: 5, at: 1 }], half = [{ n: 1, max: 1 }, { n: 0, max: 3 }];
    mount(portScene(), at(null, { steps: half }, portView({ log, arrivals: 5 }))); expect(q("[data-news]")[0].textContent).toContain(LINES.step1); expect(btn("openRetire")).toBeUndefined();
    mount(portScene(), at(null, { steps }, portView({ log, arrivals: 5 }))); expect(q("[data-news]")[0].textContent).toContain(LINES.step2); // 첫 걸음을 나중에 채워도 남은 것은 마지막 항해다
    mount(portScene(), at(null, { steps: half }, portView({ log, arrivals: 6 }))); expect(q("[data-news]")).toHaveLength(0);
    mount(portScene(), at(null, { me: past() }, portView({ arrivals: 9 }))); expect(q("[data-news]")[0].textContent).toContain(DREAM_TEXT.trade.done); btn("openRetire").click(); expect(opened).toEqual([["retire", undefined]]);
  });
  it("둘째 선장의 첫말은 지난 선장의 꿈에 따라 다르다", () => {
    mount(portScene(), portView({ arrivals: 0 })); expect(text()).toContain(LINES.first);
    for (const dream of ["trade", "promise", "fleet"] as const) { mount(portScene(), cap({ n: 2, past: [past({ dream })] }, portView({ arrivals: 0 }))); expect(text()).toContain(DREAM_TEXT[dream].next); expect(text()).not.toContain(LINES.first); }
  });
  it("붉은 돛의 꿈인데 보통 현상금을 맡고 있으면 부두에서 알린다", () => {
    mount(portScene(), cap({ dream: "fleet", wanted: { left: ["fog"], blocked: true } })); tab("pier"); expect(text()).toContain(LINES.wantedBlocked);
    mount(portScene(), cap({ dream: "fleet", wanted: { left: ["fog"], blocked: false } })); tab("pier"); expect(text()).not.toContain(LINES.wantedBlocked);
  });
  it("안개와 먼 바다가 열리는 글은 둘째 선장부터 짧아진다", () => {
    for (const [gate, a, b] of [["fog", LINES.fog, LINES.fogAgain], ["far", LINES.far, LINES.farAgain]] as const) { mount(fogScene(gate), portView()); expect(text()).toContain(a); mount(fogScene(gate), cap({ n: 2 })); expect(text()).toContain(b); }
  });
});

describe("약속의 선원", () => {
  const crew = [{ id: "star" as const, aboard: true, mood: 3, sailed: 6, tale: 0 }], sailed: View["captain"]["sailed"] = [{ crew: "star", n: 6, aboard: true, port: null }, { crew: "gull", n: 12, aboard: false, port: "p1" }, { crew: "boom", n: 2, aboard: false, port: null }];
  it("내 배에서 함께한 항해와 어디서 기다리는지 보인다. 다른 꿈이면 없다", () => {
    const show = (v: View) => { mount(holdScene(), v); q('[data-part="crew"]')[0].click(); };
    show(cap({ dream: "promise", sailed }, portView({ crew }))); expect(q('[data-mate="star"]')[0].textContent).toContain(T.captain.sailed(6, RULES.dream.sailed));
    const row = (id: string) => q(`[data-ashore="${id}"]`)[0].textContent!; expect(q("[data-ashore]")).toHaveLength(7);
    expect(row("gull")).toContain("10/10"); expect(row("gull")).toContain(T.captain.waits("항구일")); expect(row("boom")).toContain(T.captain.lost); expect(row("scope")).toContain(T.captain.unmet);
    show(cap({ dream: "trade" }, portView({ crew }))); expect(q("[data-ashore]")).toHaveLength(0); expect(q('[data-mate="star"]')[0].textContent).not.toContain(T.captain.sailed(6, RULES.dream.sailed));
  });
  it("물려받은 선원은 작은 배의 주점에도 보인다", () => {
    mount(portScene(), portView({ crew, grade: 1 })); q('[data-tab="pub"]')[0].click(); expect(q('[data-mate="star"]')).toHaveLength(1);
    mount(portScene(), portView({ grade: 1 })); q('[data-tab="pub"]')[0].click(); expect(q("[data-mate]")).toHaveLength(0);
  });
});
