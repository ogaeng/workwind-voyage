import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CATALOG } from "../../shared/content";
import { applyAction } from "../../shared/game/act";
import { canExplore, exploreOf } from "../../shared/game/explore";
import { migrate } from "../../shared/game/migrate";
import { around, hitOf, litCells, offOpen, reveal, starsOf } from "../../shared/game/off";
import { RULES } from "../../shared/game/rules";
import { type Charted, neighbors, newGame } from "../../shared/game/sea";
import { addWork, arrived } from "../../shared/game/voyage";
import { gameSchema, savedStateSchema, type Action, type Cell, type Game, type LogEntry, type Past, type Voyage } from "../../shared/schema";
import { atFar } from "../helpers/far";
import { captain, event, mate } from "../helpers/game";
import { atOff, offCatalog as cat, offGame, SPOTS, spot } from "../helpers/off";

const O = RULES.offExplore, grid: Cell[] = Array.from({ length: 48 }, (_, i): Cell => [i % 8, Math.floor(i / 8)]);
const act = (g: Game, a: Action, past: readonly Past[] = []): Game => applyAction(g, a, g.revision, { cat, now: 9, past });
const sail = (g: Game): Voyage => { if (g.place.at !== "sea") throw new Error("바다가 아니다"); return g.place.voyage; };
const keys = (xs: readonly Cell[]): string[] => xs.map(String).sort();
type Spots = Game["sea"]["discoveries"];
/** starnet에서 떠나 그 칸에 닿은 때. 첫 사건은 지났다. */
const landed = (cell: Cell, over: Partial<Game> = {}, spots?: Spots, sailedMs = O.ms / 2): Game =>
  offGame({ place: { at: "sea", voyage: { from: "starnet", to: "starnet", lengthMs: O.ms, sailedMs, short: false, fight: null, explore: cell, events: [event({ id: "o-napwind", atMs: 700_000, state: "passed" }), event({ id: "o-land", atMs: O.ms / 2, state: "open" })] } }, ...over }, spots);
const pick = (g: Game, choice: number): Game => act(g, { type: "choose", event: 1, choice });
const kept = (id: string, cell: Cell): Charted => ({ id, cell, name: "하품 골짜기", by: 1 });
/** 그곳에 이름을 적고 은퇴한 앞 선장. */
const pastOf = (...names: Past["names"]): Past => ({ n: 1, name: null, dream: "chart", done: { choice: 0 }, since: 0, until: 1, arrivals: 90, start: "p1", tone: 0, look: { ship: "plain", sail: "sail-plain", dye: null, grade: 4 }, crew: [], heir: null, found: [], best: 0, grown: [], beaten: [], fought: null, names });

describe("둘레와 밝힌 칸", () => {
  it("둘레는 고른 칸까지 아홉이고, 가장자리에서는 여섯, 모서리에서는 넷이다", () => {
    expect(keys(around([3, 3]))).toEqual(keys([[2, 2], [3, 2], [4, 2], [2, 3], [3, 3], [4, 3], [2, 4], [3, 4], [4, 4]]));
    expect(around([0, 3])).toHaveLength(6); expect(around([4, 5])).toHaveLength(6);
    expect(keys(around([0, 0]))).toEqual(keys([[0, 0], [1, 0], [0, 1], [1, 1]])); expect(around([7, 5])).toHaveLength(4);
  });
  it("항구 둘의 둘레는 처음부터 밝다. 한 칸은 한 번만 센다", () => {
    const g = offGame(), lit = litCells(g);
    expect(keys(lit)).toEqual(keys([...around([1, 1]), ...around([6, 4])])); expect(lit).toHaveLength(18);
    expect(litCells({ ...g, drawn: [[0, 0], [4, 0], [5, 0]] })).toHaveLength(20);
  });
  it("밝혀졌지만 못 찾은 곳만 표시된다. 안 밝힌 곳, 찾은 곳, 물려받은 곳은 아니다", () => {
    const g = offGame({ drawn: [[4, 0], [3, 3]] });
    expect(keys(starsOf(g, []))).toEqual(keys([[4, 0], [3, 3]])); expect(starsOf(offGame(), [])).toEqual([]);
    expect(starsOf({ ...g, found: ["rapids"] }, [])).toEqual([[3, 3]]); expect(starsOf(g, [kept("shadow", [3, 3])])).toEqual([[4, 0]]);
  });
});

describe("떠날 수 있는 칸", () => {
  it("안 밝힌 칸과 표시된 칸만이다. 밝힌 빈 칸, 항구, 찾은 곳, 해도 밖은 안 된다", () => {
    const g = atOff("starnet", { drawn: around([4, 1]), found: [] }), lit = litCells(g).map(String); // [4, 0]이 표시됐다
    for (const c of grid) expect(offOpen(g, c, []), String(c)).toBe(!lit.includes(String(c)) || String(c) === "4,0");
    expect(offOpen({ ...g, found: ["rapids"] }, [4, 0], [])).toBe(false);
    for (const c of [[8, 0], [0, 6], [-1, 2]] as Cell[]) expect(offOpen(g, c, [])).toBe(false);
  });
  it("지도 밖의 항구에 있을 때만이고, 다 찾으면 사라진다", () => {
    expect(canExplore(atOff("starnet"), [4, 0], [])).toBe(true); expect(canExplore(atOff("dewfall"), [4, 0], [])).toBe(true);
    expect(exploreOf(atOff("starnet"))).toEqual({ ms: O.ms, tailwindMs: 0, supply: O.supply }); expect(O).toEqual({ ms: 2_400_000, supply: 7 });
    const all = atOff("starnet", { found: SPOTS.map((d) => d.id) });
    expect(exploreOf(all)).toBeNull(); expect(grid.some((c) => canExplore(all, c, []))).toBe(false);
    for (const g of [atOff("p1"), atOff("q1"), landed([4, 0])]) { expect(exploreOf(g)).toBeNull(); expect(canExplore(g, [4, 4], [])).toBe(false); }
  });
  it("앞 선장이 이름을 적은 곳은 밝힌 칸에 있어도 떠날 수 있고, 가면 꼭 찾는다. 찾은 뒤에는 안 된다", () => {
    const spots = [spot("echo", [2, 1]), ...SPOTS.slice(0, 3)], g = atOff("starnet", {}, spots), past = [pastOf({ id: "echo", cell: [2, 1], name: "하품 골짜기" })];
    expect(starsOf(g, [kept("echo", [2, 1])])).toEqual([]);
    expect(canExplore(g, [2, 1], [kept("echo", [2, 1])])).toBe(true); expect(canExplore(g, [2, 0], [kept("echo", [2, 1])])).toBe(false);
    const out = act(g, { type: "explore", cell: [2, 1] }, past); expect(sail(out).explore).toEqual([2, 1]);
    for (const choice of [0, 1, 2]) expect(pick(landed([2, 1], {}, spots), choice).found).toEqual(["echo"]);
    expect(canExplore({ ...g, found: ["echo"] }, [2, 1], [kept("echo", [2, 1])])).toBe(false);
  });
});

describe("떠나기", () => {
  it("보통 사건 하나와 닿는 사건이 있고, 떠난 항구로 돌아온다", () => {
    for (let s = 0; s < 200; s++) {
      const n = act(atOff("dewfall", { seed: s * 31 + 1 }), { type: "explore", cell: [4, 0] }), v = sail(n);
      expect(v).toMatchObject({ from: "dewfall", to: "dewfall", lengthMs: O.ms, sailedMs: 0, explore: [4, 0] });
      expect(v.events[1]).toEqual(event({ id: "o-land", atMs: O.ms / 2 })); expect(v.events[0].id).toMatch(/^o-/); expect(v.events[0].id).not.toBe("o-land");
      expect(v.events[0].atMs).toBeLessThan(O.ms / 2); expect(n.supply).toBe(10 - O.supply); expect(n.met).toEqual([v.events[0].id]);
      if (s < 20) expect(gameSchema.parse(n)).toEqual(n);
    }
  });
  it("못 떠나는 칸이면 아무것도 바뀌지 않는다", () => { for (const cell of [[1, 1], [0, 0], [6, 4], [5, 3]] as Cell[]) { const g = atOff("starnet"); expect(act(g, { type: "explore", cell })).toBe(g); } });
  it("먼 바다의 찾기는 지도 밖이 있어도 먼 바다의 것이다", () => {
    const n = act(atOff("z1"), { type: "explore", cell: [3, 0] });
    expect(sail(n)).toMatchObject({ lengthMs: RULES.explore.ms, events: [{}, { id: "x-land" }] }); expect(10 - n.supply).toBe(RULES.explore.supply);
    expect(cat.events.find((e) => e.id === sail(n).events[0].id)?.region).toBe("far");
  });
});

describe("닿으면", () => {
  it("고른 칸의 곳이 먼저고, 없으면 가까운 곳, 거리가 같으면 위쪽, 그다음 왼쪽이다", () => {
    const at = (...cells: Cell[]) => offGame({}, cells.map((c, i) => spot(["rapids", "sandbar", "shadow", "paperbay"][i], c)));
    expect(hitOf(at([3, 1], [4, 2]), [3, 1])?.cell).toEqual([3, 1]);
    expect(hitOf(at([4, 3], [3, 4]), [3, 3])?.cell).toEqual([4, 3]); // 옆과 아래: 위쪽
    expect(hitOf(at([4, 3], [2, 3]), [3, 3])?.cell).toEqual([2, 3]); // 양옆: 왼쪽
    expect(hitOf(at([2, 2], [3, 4]), [3, 3])?.cell).toEqual([3, 4]); // 비스듬한 위보다 곧은 아래가 가깝다
    expect(hitOf(at([5, 1]), [3, 1])).toBeNull(); expect(hitOf({ ...at([3, 1]), found: ["rapids"] }, [3, 1])).toBeNull();
  });
  it("둘레 안에 있으면 무엇을 골라도 찾고, 그 둘레가 밝혀진다", () => {
    for (const choice of [0, 1, 2]) for (const seed of [1, 2, 3]) {
      const g = landed([4, 1], { seed }), n = pick(g, choice);
      expect(n.found).toEqual(["rapids"]); expect(keys(n.drawn)).toEqual(keys(around([4, 1]))); expect(n.tried).toEqual([]); expect(n.goods.scale).toBe(1);
      expect(sail(n).events[1]).toMatchObject({ state: "done", choice, outcome: 0, got: { found: "rapids", goods: { good: "scale", n: 1 } } });
      expect(n.log.filter((e) => e.k === "found")).toMatchObject([{ id: "rapids" }]); expect(gameSchema.parse(n)).toEqual(n);
    }
  });
  it("돈을 주는 곳의 돈에는 지도 밖의 배수가 붙는다", () => { const g = landed([7, 1]), n = pick(g, 1); expect(n.found).toEqual(["sandbar"]); expect(n.money - g.money).toBe(RULES.event.money.l * 7); });
  it("없으면 고른 것에 따라 짐, 돈, 귀띔을 얻고 둘레가 밝혀진다", () => {
    const got = (choice: number) => pick(landed([4, 5]), choice), dig = got(0), round = got(1), mast = got(2), g = landed([4, 5]);
    for (const n of [dig, round, mast]) { expect(n.found).toEqual([]); expect(keys(n.drawn)).toEqual(keys(around([4, 5]))); expect(n.tried).toEqual([]); }
    expect(Object.entries(dig.goods)).toMatchObject([[expect.stringMatching(/^(cotton|amber|sand|wind)$/), 1]]); expect(sail(dig).lengthMs).toBe(O.ms + RULES.event.ms.s);
    expect(round.money - g.money).toBe(RULES.event.money.s * 7); expect([dig.glow, round.glow]).toEqual([null, null]);
    expect(mast.money).toBe(g.money); expect(mast.glow).toEqual({ from: [4, 5], east: false, south: false }); // 가장 가까운 그림자 섬 [3, 3]
  });
  it("한 번에 둘이 보이면 하나를 찾고 하나는 표시된다. 표시로 떠나면 꼭 찾는다", () => {
    const spots = [spot("rapids", [3, 0]), spot("shadow", [5, 0]), spot("sandbar", [7, 1]), spot("paperbay", [0, 4])], n = pick(landed([4, 0], {}, spots), 1);
    expect(n.found).toEqual(["rapids"]); expect(starsOf(n, [])).toEqual([[5, 0]]);
    const back = { ...atOff("starnet", {}, spots), found: n.found, drawn: n.drawn }; expect(canExplore(back, [5, 0], [])).toBe(true); expect(canExplore(back, [3, 0], [])).toBe(false);
    for (const choice of [0, 1, 2]) { const m = pick({ ...landed([5, 0], {}, spots), found: n.found, drawn: n.drawn }, choice); expect(m.found).toEqual(["rapids", "shadow"]); expect(new Set(m.drawn.map(String)).size).toBe(m.drawn.length); }
  });
  it("고르지 않고 들어가면 한 바퀴 돈 것이다. 일한 시간이 한꺼번에 들어와 도착까지 가도 밝혀지고 찾는다", () => {
    const start = act(atOff("starnet"), { type: "explore", cell: [4, 1] }), there = addWork(start, [{ ms: 9_000_000, agents: ["a"] }]);
    expect(arrived(there)).toBe(true);
    const home = act(there, { type: "enter" });
    expect(home.place).toMatchObject({ at: "port", port: "starnet" }); expect(home.found).toEqual(["rapids"]); expect(keys(home.drawn)).toEqual(keys(around([4, 1])));
    expect(home.log.find((e) => e.k === "voyage")).toMatchObject({ from: "starnet", to: "starnet", events: [{ id: "o-land", choice: 1, outcome: 0, got: { found: "rapids" } }] });
  });
  it("두 바다의 해도는 따로다. 같은 칸을 골라도 다른 바다의 섬은 나오지 않는다", () => {
    // [7, 2]에는 먼 바다의 y4, [4, 0]에는 지도 밖의 rapids가 있다
    const off = pick(landed([4, 5], {}, [spot("rapids", [4, 0])]), 1); expect(off.found).toEqual([]);
    const spots = [spot("rapids", [0, 0])], same = pick(landed([7, 2], {}, spots), 1); expect(same.found).toEqual([]); // y4는 그대로 숨어 있다
    const far = (cell: Cell) => offGame({ place: { at: "sea", voyage: { from: "z1", to: "z1", lengthMs: RULES.explore.ms, sailedMs: 840_000, short: false, fight: null, explore: cell, events: [event({ id: "x-land", atMs: 840_000, state: "open" })] } } });
    const n = act(far([4, 0]), { type: "choose", event: 0, choice: 1 }); expect(n.found).toEqual([]); expect(n.tried).toEqual([[4, 0]]); expect(n.drawn).toEqual([]); expect(n.glow).toBeNull();
    expect(act(far([7, 2]), { type: "choose", event: 0, choice: 1 }).found).toEqual(["y4"]);
  });
});

describe("돛대에서 본 쪽", () => {
  const from: Cell = [3, 3], old = { from: [0, 0] as Cell, east: true, south: true };
  const see = (cells: Cell[], o: { found: boolean; look: boolean }, found: string[] = [], glow: Game["glow"] = old) => reveal(offGame({ glow, found }, cells.map((c, i) => spot(["rapids", "sandbar", "shadow", "paperbay"][i], c))), from, o).glow;
  it("가장 가까운 곳의 쪽을 네 방향으로 말한다. 같은 세로줄은 동쪽, 같은 가로줄은 남쪽이다", () => {
    const look = { found: false, look: true };
    expect(see([[6, 1]], look)).toEqual({ from, east: true, south: false }); expect(see([[0, 5]], look)).toEqual({ from, east: false, south: true });
    expect(see([[3, 0]], look)).toEqual({ from, east: true, south: false }); expect(see([[0, 3]], look)).toEqual({ from, east: false, south: true });
    expect(see([[0, 0], [5, 5]], look)).toEqual({ from, east: true, south: true }); expect(see([[5, 5], [0, 0]], look, ["rapids"])).toEqual({ from, east: false, south: false });
  });
  it("찾으면 옛 귀띔이 지워지고, 살폈으면 새것이 남는다. 못 찾고 살피지 않았으면 그대로다", () => {
    const cells: Cell[] = [[3, 3], [6, 1]];
    expect(see(cells, { found: true, look: false }, ["rapids"])).toBeNull(); expect(see(cells, { found: true, look: true }, ["rapids"])).toEqual({ from, east: true, south: false });
    expect(see(cells.slice(1), { found: false, look: false })).toEqual(old); expect(see([[3, 3]], { found: true, look: true }, ["rapids"])).toBeNull();
  });
  it("행동으로도 같다. 찾으면서 살피면 남은 곳을 가리키고, 마지막 한 곳이면 아무것도 남지 않는다", () => {
    expect(pick(landed([4, 0], { glow: old }), 2)).toMatchObject({ found: ["rapids"], glow: { from: [4, 0], east: true, south: true } }); // [7, 1]과 [3, 3]은 거리가 같아 위쪽
    expect(pick(landed([4, 0], { glow: old }), 1).glow).toBeNull(); expect(pick(landed([4, 5], { glow: old }), 1).glow).toEqual(old);
    expect(pick(landed([4, 0], { glow: old, found: ["sandbar", "shadow", "paperbay"] }), 2).glow).toBeNull();
  });
});

it("지도 밖의 뱃길을 아무리 다녀도 새 곳은 찾지 못한다", () => {
  for (let s = 0; s < 300; s++) {
    let g: Game = { ...newGame(s, CATALOG, []), grade: 4, off: "seen", supply: 9, money: 5_000 };
    const [a, b] = g.sea.ports.filter((p) => p.region === "off").map((p) => p.id); expect(neighbors(g.sea, a)).toContain(b);
    g = { ...g, place: { at: "port", port: a, bought: {}, errandTaken: false } };
    const go = (x: Action) => { g = applyAction(g, x, g.revision, { cat: CATALOG, now: 9 }); };
    go({ type: "depart", to: b }); g = addWork(g, [{ ms: 9_000_000, agents: ["a"] }]);
    for (let i = 0; i < 3; i++) go({ type: "choose", event: i, choice: s % 3 });
    g = addWork(g, [{ ms: 9_000_000, agents: ["a"] }]); go({ type: "enter" });
    expect(g.place, `씨앗 ${s}`).toMatchObject({ at: "port", port: b }); expect(g.found).toEqual([]); expect(g.drawn).toEqual([]);
  }
});

it("형식 4에서 섬을 찾으러 나가 있던 배는 옮긴 뒤에도 같은 결과로 돌아온다", () => {
  const read = (f: string) => JSON.parse(readFileSync(`tests/fixtures/${f}.json`, "utf8")), done = read("trips-v4-done");
  for (const name of ["trip-out", "trip-land", "trip-back"]) for (const choice of [0, 1, 2]) {
    const s = savedStateSchema.parse(migrate(read(`saved-v4-${name}`), CATALOG));
    let g: Game = s.game;
    const go = (a: Action) => { g = applyAction(g, a, g.revision, { cat: CATALOG, now: 7, tales: s.tales }); };
    for (let i = 0; i < 40 && g.place.at === "sea"; i++) {
      const k = g.place.voyage.events.findIndex((e) => e.state === "open");
      if (k !== -1 && g.place.voyage.events[k].id === "x-land") go({ type: "choose", event: k, choice });
      g = addWork(g, [{ ms: 120_000, agents: ["a"] }]);
      if (arrived(g)) go({ type: "enter" });
    }
    if (g.place.at !== "port") throw new Error(name);
    const { event: one, also, ...rest } = done[`${name}/${choice}`].last;
    const last = g.log.filter((e): e is Extract<LogEntry, { k: "voyage" }> => e.k === "voyage").at(-1);
    expect({ port: g.place.port, money: g.money, goods: g.goods, hull: g.hull, supply: g.supply, found: g.found, tried: g.tried, rumors: g.rumors, clues: g.clues, last }, `${name}/${choice}`)
      .toEqual({ ...done[`${name}/${choice}`], last: { ...rest, events: [one, also].filter(Boolean) } });
    expect(g.drawn).toEqual([]);
  }
});

it("먼 바다만 있는 바다에서는 지도 밖의 찾기가 없다", () => { expect(exploreOf(atFar("z1"))).not.toBeNull(); expect(exploreOf(atFar("z1", { captain: captain(), crew: [mate("star")] }))).not.toBeNull(); expect(litCells(atFar("z1"))).toEqual([]); });
