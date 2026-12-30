import { describe, expect, it } from "vitest";
import { departHints, goalOf, type Hint } from "../../shared/game/hints";
import { koreanPlaceCopy, namesFor } from "../../shared/copy/place";
import { LAST_ISLE } from "../../shared/game/names";
import { litCells, shardsOf } from "../../shared/game/off";
import { RULES } from "../../shared/game/rules";
import { makeView } from "../../shared/game/view";
import { viewSchema, type Captain, type Cell, type DreamId, type Game, type Named, type Past, type View } from "../../shared/schema";
import { captain, event } from "../helpers/game";
import { atOff, offCatalog as cat, offGame, spot, SPOTS } from "../helpers/off";

const past = (n: number, names: Named[]): Past => ({
  n, name: null, dream: "chart", done: { choice: 0 }, since: 0, until: 1, arrivals: 90, start: "p1", tone: 0, look: { ship: "plain", sail: "sail-plain", dye: null, grade: 4 },
  crew: [], heir: null, found: [], best: 0, grown: [], beaten: [], fought: null, names,
});
const named = (id: string, name: string, cell: Cell | null = [2, 5]): Named => ({ id, cell, name });
const view = (g: Game, captains: Past[] = []): View => {
  const v = makeView(g, { cat, blowing: false, codex: [], notices: [], problem: null, captains, now: 9 });
  expect(viewSchema.parse(JSON.parse(JSON.stringify(v)))).toEqual(v);
  return v;
};
const c = (dream: DreamId | null, over: Partial<Captain> = {}): Captain => captain({ ask: "seen", dream, ...over });
const at = (port: string, over: Partial<Game> = {}): Game => atOff(port, over);
/** 메아리 골짜기(echo)의 이름을 물려받은 바다. dewfall [6,4]의 바로 옆 칸 [5,5]다. */
const ECHO: Cell = [5, 5], ONE = [past(1, [named("echo", "하품 골짜기", ECHO), named(LAST_ISLE, "샛별 끝섬", null)])];
const heir = (over: Partial<Game> = {}): Game => atOff("starnet", { captain: c("chart", { n: 2 }), ...over }, [...SPOTS, spot("echo", ECHO)]);
const THREE = ["y1", "y2", "x1"]; // 조각 셋이 되는 발견물

describe("지도 밖에서 화면에 보내는 것", () => {
  it("4등급 전에는 항구도 숨은 곳도 말하지 않는다. 물려받은 이름은 자리를 빼고 보낸다", () => {
    for (const grade of [1, 2, 3]) for (const before of [[], ONE]) {
      const v = view({ ...heir({ grade }), place: { at: "port", port: "p1", bought: {}, errandTaken: false } }, before), s = JSON.stringify(v);
      for (const id of ["starnet", "dewfall", "rapids", "sandbar", "shadow", "paperbay", '"region":"off"']) expect(s, `${grade} ${id}`).not.toContain(id);
      expect(s.includes("echo")).toBe(before.length > 0); expect(v.offmap).toBeNull(); expect(v.naming).toEqual([]);
      for (const p of v.captain.past) for (const x of p.names) expect(x.cell).toBeNull();
      expect(v.captain.past.flatMap((p) => p.names.map((x) => x.name))).toEqual(before.length > 0 ? ["하품 골짜기", "샛별 끝섬"] : []);
    }
  });
  it("이 선장이 지은 이름과 지금 은퇴할 때의 기록도 4등급 전에는 자리를 뺀다", () => {
    const own = [named("rapids", "늦잠 여울", [4, 0])], g = (grade: number) => atOff("starnet", { grade, captain: c("chart", { names: own, done: { choice: 0 } }), found: ["rapids"], place: { at: "port", port: "z1", bought: {}, errandTaken: false } });
    expect(view(g(3)).captain).toMatchObject({ names: [{ id: "rapids", cell: null }], me: { names: [{ id: "rapids", cell: null }] } });
    expect(view(g(4)).captain).toMatchObject({ names: own, me: { names: own } });
  });
  it("조각은 3등급부터, 또는 이 꿈을 골랐을 때 보낸다", () => {
    const g = (grade: number, dream: DreamId | null) => at("starnet", { grade, found: ["y1", "x1"], captain: c(dream), place: { at: "port", port: "p1", bought: {}, errandTaken: false } });
    expect(view(g(1, null)).shards).toBeNull(); expect(view(g(2, "trade")).shards).toBeNull();
    for (const x of [g(2, "chart"), g(3, null), g(4, "fleet")]) expect(view(x).shards).toEqual(shardsOf(x));
  });
  it("4등급이면 밝힌 칸, ✦, 화살표, 남은 수와 찾은 곳을 보낸다", () => {
    const glow = { from: [2, 0] as Cell, east: true, south: false };
    const g = at("starnet", { found: ["shadow"], drawn: [[3, 0], [4, 0], [3, 3]], glow }), v = view(g);
    expect(v.off).toBe("seen"); expect(v.ports.filter((p) => p.region === "off").map((p) => p.id)).toEqual(["starnet", "dewfall"]);
    expect(v.offmap).toEqual({ lit: litCells(g), stars: [[4, 0]], glow, left: 3, fresh: 3, places: [{ id: "shadow", cell: [3, 3], found: true, name: null, by: null }], ends: [] });
  });
  it("못 찾은 곳은 어디에 있든 화면 자료가 같다. 있다는 것도 말하지 않는다", () => {
    const g = at("starnet", { seed: 987_654_321 }), moved = atOff("starnet", { seed: 987_654_321 }, [spot("rapids", [7, 1]), spot("sandbar", [3, 3]), spot("moonpool", [0, 4]), spot("echo", [4, 0])]);
    expect(view(moved)).toEqual(view(g)); const s = JSON.stringify(view(g));
    for (const id of ["rapids", "sandbar", "shadow", "paperbay", "987654321"]) expect(s).not.toContain(id);
  });
  it("물려받은 곳은 가 보기 전에도 자리와 이름이 보인다. 항구 옆이라도 ✦가 아니다", () => {
    const v = view(heir(), ONE);
    expect(v.offmap).toMatchObject({ stars: [], left: 5, fresh: 5, places: [{ id: "echo", cell: ECHO, found: false, name: "하품 골짜기", by: 1 }], ends: [{ n: 1, name: "샛별 끝섬" }] });
    // 이 선장이 새로 지으면 그 이름과 이 선장이다
    const mine = view(heir({ found: ["echo"], captain: c("chart", { n: 2, names: [named("echo", "귤껍질 골짜기", ECHO), named(LAST_ISLE, "먼길 끝섬", null)] }) }), ONE);
    expect(mine.offmap).toMatchObject({ places: [{ id: "echo", found: true, name: "귤껍질 골짜기", by: 2 }], ends: [{ n: 1, name: "샛별 끝섬" }, { n: 2, name: "먼길 끝섬" }] });
  });
  it("내려 둘 수 있는 짐", () => {
    expect(view(at("starnet", { goods: { salt: 2, dew: 1, tea: 1 } })).port!.drops).toEqual(["salt", "tea"]); expect(view(at("z1", { goods: { salt: 2 } })).port!.drops).toEqual([]);
  });
});

describe("이름을 지을 곳", () => {
  it("찾은 곳마다 후보 번호를 보내고 이름은 화면에서 고른다", () => {
    const g = heir({ found: ["rapids", "echo"] }), v = view(g, ONE);
    expect(v.naming.map(({ order, ...rest }) => rest)).toEqual([{ at: "rapids", choice: null, kept: null }, { at: "echo", choice: null, kept: "하품 골짜기" }]);
    for (const e of v.naming) expect([...e.order].sort((a, b) => a - b)).toEqual(cat.naming.heads.map((_, i) => i));
    const withName = view({ ...g, captain: { ...g.captain, names: [named("echo", "하품 여울", ECHO)] } }, ONE);
    expect(withName.naming[0].order).toEqual(v.naming[0].order);
    expect(namesFor(withName, withName.naming[0], koreanPlaceCopy(cat))).not.toContain("하품 여울");
    expect(view({ ...g, captain: c("trade", { n: 2 }) }, ONE).naming).toEqual([]); expect(view(heir(), ONE).naming).toEqual([]);
  });
  it("셋을 다 적었으면 적은 곳만 고친다", () => {
    const names = ["rapids", "sandbar", "shadow"].map((id, i) => named(id, `이름${i}`, [i, 0]));
    expect(view(at("starnet", { found: ["rapids", "sandbar", "shadow", "paperbay"], captain: c("chart", { names }) })).naming.map((x) => x.at)).toEqual(["rapids", "sandbar", "shadow"]);
  });
  it("물려받은 이름을 다른 곳에 써 버렸으면 그대로 둘 수 없다", () => {
    const g = heir({ found: ["rapids", "echo"], captain: c("chart", { n: 2, names: [named("echo", "귤껍질 골짜기", ECHO), named("rapids", "하품 골짜기", [4, 0])] }) });
    expect(view(g, ONE).naming.find((x) => x.at === "echo")!.kept).toBeNull();
  });
  it("마지막 섬은 장면에서 고른 뒤에 맨 뒤로 들어간다", () => {
    const sail = (choice: number | null): Game => offGame({ captain: c("chart"), found: ["rapids"], place: { at: "sea", voyage: { from: "starnet", to: "starnet", lengthMs: 100, sailedMs: 60, short: false, fight: null, last: { dream: "chart", won: choice !== null, seen: false }, events: [event({ id: "last-chart", atMs: 50, state: choice === null ? "open" : "done", choice, outcome: choice === null ? null : 0 })] } } });
    expect(view(sail(null)).naming.map((x) => x.at)).toEqual(["rapids"]);
    const e = view(sail(2)).naming[1];
    expect(e).toMatchObject({ at: LAST_ISLE, choice: 2, kept: null });
    expect([...e.order].sort((a, b) => a - b)).toEqual(cat.naming.last[2].map((_, i) => i));
    const bad = sail(3);
    expect(view(bad).naming.map(({ at }) => at)).toEqual(["rapids"]);
    const small = { ...cat, naming: { ...cat.naming, heads: ["A", "B"], last: [["A"], ["B"], ["C", "D"]] as const } };
    const v = makeView(sail(2), { cat: small, blowing: false, codex: [], notices: [], problem: null });
    expect(v.naming.map(({ order }) => [...order].sort((a, b) => a - b))).toEqual([[0, 1], [0, 1]]);
  });
});

describe("다음 목표", () => {
  const goal = (g: Game, before: Past[] = []) => goalOf(view(g, before));
  const far6 = ["y1", "y2", "y3", "y4", "y5", "y6"];
  it("이름 적기의 꿈: 큰 배, 조각, 지도 밖에 갈 배, 이름, 마지막 항해", () => {
    const d = { k: "dream", dream: "chart" }, names = ["rapids", "sandbar", "shadow"].map((id, i) => named(id, `이름${i}`, [i, 0]));
    expect(goal(at("q1", { grade: 2, captain: c("chart") }))).toEqual({ ...d, step: 1, lack: "big" }); expect(goal(at("q1", { grade: 2, found: THREE, captain: c("chart") }))).toMatchObject({ lack: "big" });
    expect(goal(at("z1", { grade: 3, captain: c("chart") }))).toEqual({ ...d, step: 1, lack: null });
    expect(goal(at("z1", { grade: 3, found: THREE, captain: c("chart") }))).toEqual({ ...d, step: 2, lack: "off" });
    expect(goal(at("z1", { found: THREE, captain: c("chart") }))).toEqual({ ...d, step: 2, lack: null });
    expect(goal(at("z1", { found: [...THREE, "rapids"], captain: c("chart") }))).toEqual({ ...d, step: 2, lack: "name" });
    expect(goal(at("z1", { found: [...THREE, "rapids"], captain: c("chart", { names: names.slice(0, 1) }) }))).toMatchObject({ lack: null }); // 적은 곳은 고칠 수 있어도 말하지 않는다
    expect(goal(at("z1", { found: [...THREE, "rapids", "sandbar", "shadow", "paperbay"], captain: c("chart", { names }) }))).toEqual({ ...d, step: 3, lack: null });
  });
  it("꿈이 없거나 이룬 선장: 숨은 섬 다음에 조각, 배, 찾기, 그다음이 단골이다", () => {
    for (const cap of [c(null), c("trade", { done: { choice: 0 } })]) {
      const g = (grade: number, found: string[]) => goal(at("z1", { grade, found, captain: cap }));
      expect(g(3, far6.slice(1))).toEqual({ k: "isles", n: 5, max: 6 }); expect(g(3, far6)).toEqual({ k: "shards", n: 2, max: RULES.shards });
      expect(g(3, [...far6, "x1"])).toEqual({ k: "ship4" }); expect(g(4, [...far6, "x1", "rapids"])).toEqual({ k: "off", n: 1, max: 4 });
      expect(g(4, [...far6, "x1", "rapids", "sandbar", "shadow", "paperbay"]).k).toBe("bond");
    }
  });
});

describe("출항의 귀띔", () => {
  const hint = (g: Game, to: string): Hint["k"][] => departHints(view(g), to).map((h) => h.k).filter((k) => k !== "new" && k !== "gate"); // 처음 가는 곳과 새 해역 조각은 hints.test에서 본다
  const rich = (port: string, over: Partial<Game> = {}) => at(port, { grade: 3, money: RULES.grade4Price, found: THREE, captain: c("chart"), ...over });
  it("조각과 돈이 있으면 먼 바다로 가는 길에 배를 말한다", () => {
    expect(hint(rich("q2"), "z1")).toEqual(["ship4"]); expect(hint(rich("q2"), "q1")).toEqual([]); expect(hint(rich("z1"), "z2")).toEqual([]);
    expect(hint(rich("q2", { money: RULES.grade4Price - 1 }), "z1")).toEqual([]); expect(hint(rich("q2", { found: THREE.slice(1) }), "z1")).toEqual([]); expect(hint(rich("q2", { grade: 4 }), "z1")).toEqual([]);
  });
  it("4등급이고 찾을 곳이 남았으면 지도 밖으로 가는 길에 말한다", () => {
    const all = ["rapids", "sandbar", "shadow", "paperbay"];
    expect(hint(at("z1", { captain: c("chart") }), "starnet")).toEqual(["off"]); expect(hint(at("z1", { captain: c("chart") }), "z2")).toEqual([]); expect(hint(at("starnet", { captain: c("chart") }), "dewfall")).toEqual([]);
    expect(hint(at("z1", { found: all, captain: c("chart") }), "starnet")).toEqual([]);
    // 다 찾았어도 두 걸음을 채웠으면 마지막 항해를 떠날 곳이다
    const names = all.slice(1).map((id, i) => named(id, `이름${i}`, [i, 0])), full = { found: [...THREE, ...all] };
    expect(hint(at("z1", { ...full, captain: c("chart", { names }) }), "starnet")).toEqual(["off"]); expect(hint(at("z1", { ...full, captain: c("chart", { names, done: { choice: 0 } }) }), "starnet")).toEqual([]);
  });
  it("꿈이 없거나 이룬 선장에게도 말하고, 다른 꿈의 선장에게는 말하지 않는다", () => {
    for (const cap of [c(null), c("fleet", { done: { choice: 0 } })]) { expect(hint(rich("q2", { captain: cap }), "z1")).toEqual(["ship4"]); expect(hint(at("z1", { captain: cap }), "starnet")).toEqual(["off"]); }
    for (const dream of ["trade", "promise", "fleet"] as const) { expect(hint(rich("q2", { captain: c(dream), rep: { blue: 0, lamp: 0, red: 0 } }), "z1")).not.toContain("ship4"); expect(hint(at("z1", { captain: c(dream) }), "starnet")).not.toContain("off"); }
  });
  it("상단의 투자 귀띔은 지도 밖의 항구에 붙지 않는다", () => {
    const g = at("z1", { captain: c("trade"), rep: { blue: 50, lamp: 50, red: 50 } }); expect(hint(g, "z2")).toContain("grow"); expect(hint(g, "starnet")).not.toContain("grow");
  });
});
