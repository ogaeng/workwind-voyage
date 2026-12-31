// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { type Env, mountApp, type Page, type Panel, type Scene, type Scenes } from "../../frame/app";
import { nameWidth, placeLabels } from "../../frame/draw/chart";
import { chartScene } from "../../frame/scenes/chart";
import { portScene } from "../../frame/scenes/port";
import { fogScene } from "../../frame/scenes/sea";
import { LINES } from "../../shared/content/lines";
import { applyAction } from "../../shared/game/act";
import { reveal } from "../../shared/game/off";
import { RULES } from "../../shared/game/rules";
import { makeView } from "../../shared/game/view";
import type { Action, Cell, Game, Past, View } from "../../shared/schema";
import { T } from "../../shared/text";
import { atFar } from "../helpers/far";
import { captain, game } from "../helpers/game";
import { atOff, offCatalog as cat, offGame, offSea, spot } from "../helpers/off";
import { testEnv } from "./env";

const O = T.offmap, P = T.port;
let el: HTMLElement; let scene: Scene; let opened: [Panel | null, unknown][]; let sent: [Action, number | undefined][]; let wanted: Page | null;
const env = testEnv({ act: (a, at) => { sent.push([a, at]); return true; }, open: (p, at) => { opened.push([p, at]); }, region: () => wanted }, cat);
const use = (s: (env: Env) => Scene): void => { scene = s(env); el = scene.el; document.body.replaceChildren(el); };
const pastOf = (n: number, name: string | null, names: Past["names"]): Past => ({ ...makeView(offGame({ captain: captain({ n, name, dream: "chart", done: { choice: 0 }, names }) }), { cat, blowing: false, codex: [], notices: [], problem: null }).captain.me!, names });
const view = (g: Game, past: Past[] = []): View => makeView(g, { cat, blowing: false, codex: [], notices: [], problem: null, captains: past });
const show = (g: Game, past: Past[] = [], online = true): void => scene.update(view(g, past), online);
const q = (sel: string) => [...el.querySelectorAll<HTMLButtonElement>(sel)].filter((e) => !e.closest("[hidden]"));
const cell = (x: number, y: number) => q(`[data-offmap] [data-cell="${x},${y}"]`)[0];
const text = () => q("*").filter((e) => e.children.length === 0).map((e) => e.textContent).join("|");
const nm = (id: string, at: Cell | null, name: string) => ({ id, cell: at, name });
const docked = (over: Partial<Game> = {}): Game => atOff("starnet", { captain: captain({ dream: "chart" }), supply: 9, ...over });

describe("지도 밖의 장", () => {
  beforeEach(() => { sent = []; opened = []; wanted = "blank"; use(chartScene()); });
  it("2등급에는 단추가 없고, 3등급에는 조각과 배 값의 잠긴 장, 4등급에는 뱃길과 찾기가 있다", () => {
    wanted = null; use(chartScene()); show(game({ grade: 2, captain: captain({ dream: "chart" }) })); expect(q('[data-region="off"]')).toEqual([]);
    show(atFar("z1", { found: ["y1", "x1"] })); q('[data-region="off"]')[0].click();
    expect(q("[data-shard]").map((e) => [e.dataset.shard, e.hasAttribute("data-got")])).toEqual([["isle", true], ["isle2", false], ["fog", true], ["kin", false]]);
    for (const s of [O.shards(2, 4), O.enough(3), O.ship(P.won(RULES.grade4Price)), O.where]) expect(text()).toContain(s);
    expect(q("[data-mode]")).toEqual([]); expect(q("[data-cell]")).toEqual([]);
    show(docked()); expect(q("[data-mode]").map((b) => b.textContent)).toEqual([T.chart.ways, O.find]); expect(q("[data-port]").map((b) => b.dataset.port)).toEqual(["starnet", "dewfall"]);
    q('[data-mode="isles"]')[0].click(); expect(q("[data-cell]")).toHaveLength(46);
  });
  it("칸을 고르면 작은 화면에서도 보이게 내린다. 떠날 수 있으면 떠나기 단추를, 그린 칸이면 그 칸의 이름을", () => {
    const seen: Element[] = [], was = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function (this: Element) { seen.push(this); };
    try {
      show(docked()); cell(4, 3).click(); expect(seen).toEqual([q('[data-act="explore"]')[0]]);
      seen.length = 0; cell(0, 0).click(); expect(seen.map((e) => e.tagName)).toEqual(["H3"]); expect(seen[0].closest("[hidden]")).toBeNull();
    } finally { Element.prototype.scrollIntoView = was; }
  });
  it("첫 칸과 끝 칸을 포함한 48자리를 행 순서로 만들고 지도 갱신에 선택과 가로 위치를 지킨다", () => {
    const g = docked();
    const v = { ...g, sea: { ...g.sea, ports: g.sea.ports.map((p) => p.id === "dewfall" ? { ...p, cell: [6, 3] as Cell } : p) } };
    show(v);
    const scroll = el.querySelector<HTMLElement>("[data-offmap] .map-scroll")!;
    const buttons = [...scroll.querySelectorAll<HTMLButtonElement>("[data-cell]")];
    expect(buttons.map((btn) => btn.dataset.cell)).toEqual(Array.from({ length: 48 }, (_, i) => `${i % 8},${Math.floor(i / 8)}`));
    const last = cell(7, 5);
    last.click();
    last.focus();
    scroll.scrollLeft = 144;
    show(v);
    expect(document.activeElement).toBe(last);
    expect(scroll.scrollLeft).toBe(144);
    expect(last.getAttribute("aria-pressed")).toBe("true");
    expect(sent).toEqual([]);
    q('[data-act="explore"]')[0].click();
    expect(sent.map(([action]) => action)).toEqual([{ type: "explore", cell: [7, 5] }]);
  });
  it("빈칸을 골라 떠난다. 그린 칸은 못 떠나고, 글쇠로도 고를 수 있게 칸마다 이름표가 있다", () => {
    show(docked()); expect(text()).toContain(LINES.offPick); expect(q('[data-act="explore"]')).toEqual([]);
    cell(4, 3).click(); expect(text()).toContain(O.blank); expect(text()).toContain(P.useSupply(7)); expect(cell(4, 3).getAttribute("aria-pressed")).toBe("true");
    q('[data-act="explore"]')[0].click(); expect(sent[0][0]).toEqual({ type: "explore", cell: [4, 3] }); expect(opened).toEqual([[null, undefined]]);
    cell(0, 0).click(); expect(text()).toContain(O.lit); expect(q('[data-act="explore"]')).toEqual([]);
    for (const b of q("[data-offmap] [data-cell]")) { expect(b.tagName).toBe("BUTTON"); expect(b.getAttribute("aria-label")).toMatch(/^가로 \d, 세로 \d · ./); expect(b.tabIndex).toBe(0); }
    show(docked(), [], false); cell(4, 3).click(); expect(q('[data-act="explore"]')[0].disabled).toBe(true);
  });
  it("다른 바다에 있으면 떠날 수 없다. 먼 바다의 섬 찾기도 지도 밖의 항구에서는 떠나지 않는다", () => {
    show({ ...docked(), place: { at: "port", port: "z1", bought: {}, errandTaken: false } }); cell(4, 3).click(); expect(q('[data-act="explore"]')).toEqual([]); expect(text()).toContain(O.notHere);
    wanted = "isles"; use(chartScene()); show(docked()); q("[data-isles] [data-cell]").find((b) => b.dataset.cell === "4,2")!.click(); expect(q('[data-act="explore"]')).toEqual([]); expect(text()).toContain(T.isles.notHere);
  });
  it("보인 자리는 ✦로 말하고 그 칸으로 떠난다. 화살표는 떠났던 칸과 쪽만 말한다", () => {
    const g = reveal(docked(), [5, 1], { found: false, look: true }); show(g); // rapids [4,0]이 둘레에 보인다
    cell(4, 0).click(); expect(text()).toContain(O.star); expect(q('[data-act="explore"]')).toHaveLength(1);
    expect(text()).toContain(O.glow(T.isles.side.nw)); expect(cell(5, 1).getAttribute("aria-label")).toContain(O.glow(T.isles.side.nw)); expect(el.innerHTML).not.toMatch(/rapids|sandbar|shadow|paperbay/);
  });
  it("찾은 곳은 지은 이름으로 부르고 누가 지었는지 말한다. 이름이 없으면 생김새다", () => {
    show(docked({ found: ["rapids", "shadow"], captain: captain({ dream: "chart", names: [nm("rapids", [4, 0], "<b>여울</b>")] }) }));
    expect(q("[data-place]").map((b) => b.textContent)).toEqual(["<b>여울</b>", cat.discoveries.find((d) => d.id === "shadow")!.name]); expect(el.querySelector(".places b")).toBeNull();
    expect(q("h3").map((h) => h.textContent)).toContain("지도에 적은 이름 · 찾은 곳 2");
    q('[data-place="rapids"]')[0].click(); expect(text()).toContain(O.mine); expect(text()).toContain(O.looks(cat.discoveries.find((d) => d.id === "rapids")!.name)); expect(q('[data-act="explore"]')).toEqual([]);
    q('[data-place="shadow"]')[0].click(); expect(text()).toContain(O.noName); expect(cell(3, 3).getAttribute("aria-pressed")).toBe("true");
  });
  it("물려받은 곳은 흐리게 적혀 있고 바로 떠난다. 생김새는 가 보기 전에 말하지 않는다. 마지막 섬들도 차례로 있다", () => {
    const past = [pastOf(1, "물마루", [nm("rapids", [4, 0], "늦잠여울"), nm("last", null, "첫끝섬")]), pastOf(2, null, [nm("last", null, "둘째끝섬")])];
    show(docked({ captain: captain({ n: 3, dream: "chart", names: [nm("last", null, "셋째끝섬")] }) }), past);
    const b = q('[data-place="rapids"]')[0]; expect(b.hasAttribute("data-faint")).toBe(true); b.click();
    expect(cell(4, 0).getAttribute("aria-label")).toBe(`가로 5, 세로 1 · 늦잠여울 · ${O.kept}`);
    for (const s of ["늦잠여울", O.by("물마루"), O.kept]) expect(text()).toContain(s); expect(text()).not.toContain(cat.discoveries.find((d) => d.id === "rapids")!.name); expect(q('[data-act="explore"]')).toHaveLength(1);
    expect(q("[data-end]").map((e) => e.textContent)).toEqual(["첫끝섬 · 물마루", `둘째끝섬 · ${T.captain.nth(2)}`, `셋째끝섬 · ${T.captain.nth(3)}`]);
    expect(el.querySelector(".map-scroll")!.textContent).not.toMatch(/첫끝섬|둘째끝섬|셋째끝섬/);
  });
  it("찾아가는 길에는 그 칸이 밝고, 다 찾으면 떠나는 단추가 없다", () => {
    show(offSea("o-land", { to: "starnet", explore: [4, 3] })); expect(q("[data-target]").map((b) => b.dataset.cell)).toEqual(["4,3"]); cell(4, 3).click(); expect(text()).toContain(T.isles.seeking);
    const ship = q("[data-ship]")[0], outgoing = ship.style.cssText;
    scene.progress!(view(offSea("o-land", { to: "starnet", explore: [4, 3], sailedMs: 1_200_000 })));
    expect(parseFloat(ship.style.left)).toBeCloseTo(56.25);
    const chosen = cell(4, 3);
    chosen.focus();
    el.querySelector("[data-offmap] canvas")!.dispatchEvent(new Event("contextrestored"));
    expect(document.activeElement).toBe(chosen);
    expect(chosen.getAttribute("aria-pressed")).toBe("true");
    expect(parseFloat(ship.style.left)).toBeCloseTo(56.25);
    expect(ship.style.cssText).not.toBe(outgoing);
    scene.progress!(view(offSea("o-land", { to: "starnet", explore: [4, 3], sailedMs: 1_400_000 })));
    expect(ship.style.cssText).toBe(outgoing);
    show(docked({ found: ["rapids", "sandbar", "shadow", "paperbay"] })); expect(text()).toContain(LINES.offAll); cell(5, 0).click(); expect(q('[data-act="explore"]')).toEqual([]); expect(text()).not.toContain(O.notHere);
  });
});

describe("해도의 이름표", () => {
  it("여덟 글자 이름 여섯과 그림 글자도 서로 겹치지 않는다. 자리가 없으면 적지 않는다", () => {
    const ports = [{ cell: [1, 1] as Cell, name: "별 건지는 나루", line: 2 }, { cell: [6, 4] as Cell, name: "이슬 모으는 곳", line: 5 }];
    for (const names of [Array(6).fill("여덟글자이름이다"), Array(6).fill("🐳🐳🐳🐳🐳🐳🐳🐳")]) for (const unit of [26, 29, 39, 60]) {
      const places = [[4, 0], [7, 1], [3, 3], [0, 4], [4, 5], [2, 5]].map((c, i) => ({ id: `d${i}`, cell: c as Cell, name: names[i] }));
      const got = placeLabels(places, ports, unit); expect(got.size).toBeGreaterThan(0);
      const box = [...ports, ...places.filter((p) => got.has(p.id)).map((p) => ({ ...p, line: got.get(p.id)! }))].map((p) => { const w = nameWidth(p.name) / unit; return { line: p.line, w, x: Math.min(8 - w / 2, Math.max(w / 2, p.cell[0] + 0.5)) }; });
      box.forEach((a, i) => box.forEach((b, j) => { if (i < j && a.line === b.line) expect(Math.abs(a.x - b.x)).toBeGreaterThanOrEqual((a.w + b.w) / 2 - 1e-9); }));
    }
  });
  it("이어 붙인 그림 글자와 겹친 기호는 보이는 글자로 너비를 잰다", () => {
    expect(nameWidth("👨‍👩‍👧‍👦👨‍👩‍👧‍👦")).toBe(nameWidth("🐳🐳")); expect(nameWidth("🇰🇷🇰🇷")).toBe(nameWidth("🐳🐳")); expect(nameWidth("섬\u0301\u0302\u0303")).toBe(nameWidth("섬")); expect(nameWidth("늦잠 여울")).toBe(61);
  });
  it("해도에 못 적은 이름도 아래 줄에는 모두 있다", () => {
    wanted = "blank"; use(chartScene());
    const at: [string, Cell][] = [["rapids", [4, 0]], ["sandbar", [7, 1]], ["shadow", [3, 3]], ["paperbay", [0, 4]], ["echo", [4, 5]], ["moonpool", [2, 5]]];
    show(atOff("starnet", { captain: captain({ n: 2 }) }, at.map(([id, c]) => spot(id, c))), [pastOf(1, "물마루", at.map(([id, c], i) => nm(id, c, `여덟글자이름이${i}`)))]);
    expect(q("[data-place]").map((b) => b.textContent)).toEqual(at.map((_, i) => `여덟글자이름이${i}`)); expect(q("[data-tag]").length).toBeLessThan(8);
  });
});

describe("지도 밖에 처음 나서는 장면", () => {
  it("선장과 물려받은 이름에 따라 말이 다르고, 누르면 빈 지도가 펼쳐진다", () => {
    const say = (n: number, past: Past[] = []): string => { use(fogScene("off")); show(docked({ off: "new", captain: captain({ n }) }), past); return text(); };
    sent = []; opened = []; expect(say(1)).toContain(LINES.off); expect(say(2)).toContain(LINES.offAgainBare); expect(say(2, [pastOf(1, null, [nm("rapids", [4, 0], "늦잠여울")])])).toContain(LINES.offAgain);
    q('[data-act="offGo"]')[0].click(); expect(sent[0][0]).toEqual({ type: "offSeen" }); expect(opened).toEqual([["chart", "blank"]]);
  });
});

describe("조선소와 출항", () => {
  const tab = (name: string): void => { q(`[data-tab="${name}"]`)[0].click(); };
  beforeEach(() => { sent = []; opened = []; use(portScene()); });
  it("4등급 배는 먼 바다에서만 팔고, 조각이 모자라면 돈이 있어도 못 산다", () => {
    show(atFar("z1", { money: 50_000, found: ["y1"] })); tab("yard"); const b = () => q('[data-act="upgrade"]')[0];
    expect(b().textContent).toContain(P.upgradeOff); expect(b().textContent).toContain(P.won(RULES.grade4Price)); expect(b().disabled).toBe(true); expect(text()).toContain(P.upgradeOffNeed(1, 3)); expect(text()).not.toContain(LINES.offShip);
    show(atFar("z1", { money: 50_000, found: ["y1", "y2", "x1"] })); expect(b().disabled).toBe(false); expect(text()).toContain(LINES.offShip); b().click(); expect(sent[0][0]).toEqual({ type: "upgrade" });
    show(atFar("z1", { money: 100, found: ["y1", "y2", "x1"] })); expect(b().disabled).toBe(true); expect(text()).toContain(P.goalLeft(RULES.grade4Price - 100));
    show(atFar("q1", { money: 50_000, found: ["y1", "y2", "x1"] })); expect(q('[data-act="upgrade"]')).toEqual([]);
    show(docked()); expect(q('[data-act="upgrade"]')).toEqual([]); expect(text()).toContain(LINES.grade4);
  });
  const named = captain({ dream: "chart", names: [nm("rapids", [4, 0], "가"), nm("sandbar", [7, 1], "나"), nm("shadow", [3, 3], "다")] });
  const ready = (over: Partial<Game> = {}): Game => docked({ captain: named, found: ["y1", "y2", "x1", "rapids", "sandbar", "shadow"], ...over });
  it("빈칸 채우기는 해도의 그 장을 연다", () => { show(docked()); tab("depart"); const b = q('[data-act="isles"]')[0]; expect(b.textContent).toContain(O.find); b.click(); expect(opened).toEqual([["chart", "blank"]]); });
  it("다른 채비가 다 차고 보급만 모자라면 모자란 수와 [사기]를 보인다", () => {
    show(ready({ supply: 7 })); tab("depart"); const buy = () => q('[data-prep] [data-act="supply"]')[0];
    expect(text()).toContain(P.lackSupply(5)); expect(buy().textContent).toContain(P.pieces(5)); buy().click(); expect(sent.at(-1)![0]).toEqual({ type: "supply", count: 5 });
    show(ready({ supply: 11 })); expect(text()).toContain(P.lackSupply(1)); buy().click(); expect(sent.at(-1)![0]).toEqual({ type: "supply", count: 1 });
    show(ready({ supply: 12 })); expect(q("[data-prep]")).toEqual([]); expect(q('[data-act="last"]')).toHaveLength(1);
    show(ready({ supply: 11, hull: 9 })); // 선체도 모자라면 목록에는 둘 다 적되, 보급품 [사기] 상자는 아직 권하지 않는다
    expect(q("[data-last] li").map((r) => r.dataset.need).sort()).toEqual(["hull", "supply"]); expect(q("[data-last]")[0].textContent).toContain(P.lackSupply(1));
    expect(q("[data-prep]").map((e) => e.textContent).join()).not.toContain(P.lackSupply(1));
  });
  it("칸이 모자라면 몇 칸인지와 짐마다 비울 방법을 적는다", () => {
    const W = T.last.byWay, room = (goods: Game["goods"], over: Partial<Game> = {}): string => { show(ready({ supply: 7, goods, ...over })); return text(); }; show(ready()); tab("depart");
    const all = view(ready({ supply: 7 })).cells.max; let t = room({ dew: all - 9 }); expect(t).toContain(T.last.cells(3)); expect(t).toContain(W.sell); expect(t).not.toContain(W.drop); expect(t).not.toContain(W.job);
    t = room({ salt: all - 9 }); expect(t).toContain(W.drop); expect(t).not.toContain(W.sell);
    t = room({ dew: 1 }); for (const s of [W.sell, W.drop, W.job]) expect(t).not.toContain(s);
  });
});

describe("짐 내려 두기", () => {
  const load = (over: Partial<Game> = {}): Game => docked({ goods: { salt: 3, dew: 1 }, revision: 5, ...over }), ask = () => q('[data-drop="salt"] [data-act="dropAsk"]')[0], yes = () => q('[data-act="drop"]')[0];
  beforeEach(() => { sent = []; use(portScene()); show(load()); });
  it("여기서 안 사는 짐만 따로 보이고, 되물은 뒤 앞서 본 번호로 보낸다", () => {
    expect(q("[data-drop]").map((e) => e.dataset.drop)).toEqual(["salt"]); expect(q('[data-row="supply"] ~ [data-drops]')).toHaveLength(1);
    ask().click(); expect(sent).toEqual([]); expect(text()).toContain(P.drop.sure("소금", 3)); expect(document.activeElement).toBe(yes());
    yes().click(); expect(sent).toEqual([[{ type: "drop", good: "salt" }, 5]]);
    show(applyAction(load(), { type: "drop", good: "salt" }, 5, { cat, now: 9 })); expect(q("[data-drops]")).toEqual([]);
  });
  it("그만두면 접는다. 칸을 옮겨도 접힌다", () => {
    ask().click(); q('[data-act="dropNo"]')[0].click(); expect(yes()).toBeUndefined(); expect(sent).toEqual([]); expect(document.activeElement).toBe(ask());
    ask().click(); q('[data-tab="pub"]')[0].click(); q('[data-tab="market"]')[0].click(); expect(yes()).toBeUndefined(); expect(text()).not.toContain(P.drop.changed);
  });
  it("짐과 판이 같아도 서버 실행이 바뀌면 이전 확인을 받지 않는다", () => {
    let epoch = "first";
    use(() => portScene()({ ...env, get epoch() { return epoch; } }));
    show(load());
    ask().click();
    const old = yes();
    epoch = "second";
    show(load());
    expect(yes()).toBeUndefined();
    old.click();
    expect(sent).toEqual([]);
    ask().click();
    yes().click();
    expect(sent).toEqual([[{ type: "drop", good: "salt" }, 5]]);
  });
  it("묻는 사이에 수량이나 번호가 달라지면 접고 까닭을 적는다", () => {
    for (const over of [{ goods: { salt: 2, dew: 1 }, revision: 6 }, { revision: 6 }]) { show(load()); ask().click(); show(load(over)); expect(yes()).toBeUndefined(); expect(text()).toContain(P.drop.changed); expect(sent).toEqual([]); ask().click(); expect(text()).not.toContain(P.drop.changed); q('[data-act="dropNo"]')[0].click(); }
  });
  it("보낸 뒤에 서버가 오래된 번호라 받지 않았으면 까닭을 적는다", () => { ask().click(); yes().click(); show(load({ revision: 6, money: 1 })); expect(text()).toContain(P.drop.changed); expect(yes()).toBeUndefined(); });
  it("의뢰에 쓸 물건이면 그 말을 함께 적는다", () => {
    show(load({ jobs: [{ id: "p1-1-0", text: "zg", kind: "fetch", foe: null, from: "p1", to: "p1", good: "salt", count: 2, cells: 0, pay: 90, gift: null }] })); expect(text()).toContain(P.drop.job);
  });
});

describe("옛 해도 조각이 늘었을 때", () => {
  const fake = (): Scene => ({ el: document.createElement("div"), update: () => {}, destroy: () => {} });
  const names = ["port", "sea", "fight", "chart", "log", "hold", "fog", "far", "off", "ask", "last", "dream", "retire"] as const;
  const boot = (): { said(): string | null; state(g: Game): void } => {
    document.body.innerHTML = '<div id="app"></div>'; const root = document.getElementById("app")!, app = mountApp(root, () => {}, Object.fromEntries(names.map((n) => [n, fake])) as unknown as Scenes, { initialCopy: env.copy });
    return { said: () => root.querySelector(".toast")!.textContent, state: (g) => app.receive({ type: "state", view: view(g), online: true }) };
  };
  const got = (...n: number[]): Game["log"] => n.map((k) => ({ k: "shard", got: k, n: 1, at: 1 }) as Game["log"][number]);
  it("새 줄이 생기면 한 번 말한다. 1등급에서도, 한 번에 둘이 늘어도 한마디다. 처음 받은 화면에서는 말하지 않는다", () => {
    let a = boot(); a.state(game({ log: got(1) })); expect(a.said()).toBe(""); a.state(game({ log: got(1, 2), revision: 2 })); expect(a.said()).toBe(LINES.shard[1]);
    a = boot(); a.state(game()); a.state(game({ log: got(1), revision: 2 })); expect(a.said()).toBe(LINES.shard[0]);
    a = boot(); a.state(game()); a.state(game({ log: got(1, 2), revision: 2 })); expect(a.said()).toBe(LINES.shard[1]);
    a = boot(); a.state(game({ log: got(1, 2, 3) })); a.state(game({ log: got(1, 2, 3, 4), revision: 2 })); expect(a.said()).toBe(""); // 넷째는 덤이다
    a = boot(); a.state(game({ log: got(1, 2) })); a.state(game({ log: got(1, 2, 3, 4), revision: 2 })); expect(a.said()).toBe(LINES.shard[2]); // 셋째와 넷째를 함께 얻어도 셋이 이어진 것은 알린다
  });
});
