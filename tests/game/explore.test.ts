import { describe, expect, it } from "vitest";
import { applyAction } from "../../shared/game/act";
import { fits } from "../../shared/game/clue";
import { canExplore, exploreOf, hidden } from "../../shared/game/explore";
import { rng } from "../../shared/game/rng";
import { CREW, RULES } from "../../shared/game/rules";
import { makeView } from "../../shared/game/view";
import { addWork, arrived } from "../../shared/game/voyage";
import { gameSchema, type Action, type Cell, type CrewId, type Game, type Voyage } from "../../shared/schema";
import { atFar, farCatalog as cat, farGame } from "../helpers/far";
import { event, mate } from "../helpers/game";

const ISLES = ["y1", "y2", "y3", "y4", "y5", "y6"];
const E = RULES.explore, grid: Cell[] = Array.from({ length: 48 }, (_, i): Cell => [i % 8, Math.floor(i / 8)]);
const act = (g: Game, a: Action, now = 9): Game => applyAction(g, a, g.revision, { cat, now });
const sail = (g: Game): Voyage => { if (g.place.at !== "sea") throw new Error("바다가 아니다"); return g.place.voyage; };
const cells = (xs: readonly Cell[]): string[] => xs.map((c) => c.join()).sort();
/** z1에서 떠나 그 칸에 닿은 때. 첫 사건은 이미 지났다. */
const landed = (cell: Cell, over: Partial<Game> = {}, sailedMs = 840_000): Game =>
  farGame({ place: { at: "sea", voyage: { from: "z1", to: "z1", lengthMs: E.ms, sailedMs, short: false, fight: null, explore: cell, events: [event({ id: "v1", atMs: 400_000, state: "open" }), event({ id: "x-land", atMs: 840_000, state: "open" })] } }, ...over });

describe("탐사를 떠날 수 있나", () => {
  it("등급 3으로 먼 바다의 항구에 있고 못 찾은 섬이 있을 때만", () => {
    expect([hidden(farGame()), hidden(farGame({ found: ISLES.slice(1) })), hidden(farGame({ found: ISLES }))]).toEqual([true, true, false]);
    expect(canExplore(atFar("z1"), [3, 0], [])).toBe(true);
    for (const g of [atFar("q1"), atFar("p1"), atFar("z1", { grade: 2 }), atFar("z1", { found: ISLES }), landed([3, 0])]) { expect(canExplore(g, [4, 4], [])).toBe(false); expect(exploreOf(g)).toBeNull(); }
  });
  it("항구가 있는 칸, 뒤진 칸, 찾은 섬의 칸, 해도 밖은 안 된다", () => {
    const g = atFar("z1", { tried: [[2, 2], [7, 5]], found: ["y1"] }), no = [[1, 1], [6, 1], [6, 4], [1, 4], [2, 2], [7, 5], [3, 0]].map(String);
    expect(grid.filter((c) => !canExplore(g, c, [])).map(String).sort()).toEqual(no.sort());
    for (const c of [[8, 0], [0, 6]] as Cell[]) expect(canExplore(g, c, [])).toBe(false);
  });
  it("길이와 보급과 순풍을 미리 보여 준다", () => {
    expect(exploreOf(atFar("z1"))).toEqual({ ms: E.ms, tailwindMs: 0, supply: E.supply });
    expect(exploreOf(atFar("z1", { supply: E.supply - 1, tailwindMs: 60_000 }))).toEqual({ ms: Math.round(E.ms / RULES.shortSpeed), tailwindMs: 60_000, supply: E.supply });
    const cook = (Object.keys(CREW) as CrewId[]).find((id) => CREW[id].trip === "supply")!;
    expect(exploreOf(atFar("z1", { crew: [mate(cook)] }))?.supply).toBe(E.supply - 1);
  });
});

describe("떠나기", () => {
  it("떠난 항구로 돌아오는 항해다. 첫 자리는 보통 사건, 가운데는 찍은 자리다", () => {
    const ids = new Set<string>();
    for (let s = 0; s < 300; s += 1) {
      const g = atFar("z2", { seed: s * 31 + 1, arrivals: 7 }), n = act(g, { type: "explore", cell: [3, 0] }), v = sail(n);
      expect(v).toMatchObject({ from: "z2", to: "z2", lengthMs: E.ms, sailedMs: 0, short: false, fight: null, explore: [3, 0] });
      expect(v.events).toHaveLength(2);
      expect(v.events[0].atMs).toBeGreaterThanOrEqual(E.ms * E.at[0]); expect(v.events[0].atMs).toBeLessThanOrEqual(E.ms * E.at[1]);
      expect(v.events[1]).toEqual(event({ id: "x-land", atMs: E.ms * E.landAt }));
      expect(cat.events.find((e) => e.id === v.events[0].id)).toMatchObject({ region: "far" });
      expect(n.met).toEqual([v.events[0].id]); expect(n.supply).toBe(10 - E.supply); expect(n.memo.z2.n).toBe(7); expect(Object.keys(n.memo.z2.sell)).toHaveLength(8);
      ids.add(v.events[0].id);
      if (s < 20) expect(gameSchema.parse(n)).toEqual(n);
    }
    expect(ids.has("x-land")).toBe(false); expect(ids.size).toBe(10);
  });
  it("보급이 모자라면 느리고, 모자란 만큼 사기가 내려간다. 순풍을 쓴다", () => {
    const g = act(atFar("z1", { supply: 3, crew: [mate("star", { mood: 5 })] }), { type: "explore", cell: [3, 0] });
    expect(sail(g).short).toBe(true); expect([g.supply, g.crew[0].mood]).toEqual([0, 3]);
    const w = act(atFar("z1", { tailwindMs: 1_200_000 }), { type: "explore", cell: [3, 0] });
    expect(sail(w).sailedMs).toBe(1_200_000); expect(w.tailwindMs).toBe(0); expect(sail(w).events.map((e) => e.state)).toEqual(["open", "open"]);
  });
  it("못 떠나는 칸이면 아무것도 바뀌지 않는다", () => {
    for (const [g, cell] of [[atFar("z1"), [1, 1]], [atFar("z1", { tried: [[5, 0]] }), [5, 0]], [atFar("q1"), [3, 0]], [landed([3, 0]), [4, 0]]] as [Game, Cell][]) expect(act(g, { type: "explore", cell })).toBe(g);
  });
});

describe("찍은 자리에 닿으면", () => {
  it("섬이 있는 칸이면 무엇을 골라도 바로 그 섬을 찾는다", () => {
    for (const [cell, id] of [[[3, 0], "y1"], [[7, 2], "y4"]] as [Cell, string][]) for (const choice of [0, 1, 2]) for (const seed of [1, 2, 3]) {
      const g = landed(cell, { seed, clues: { [id]: 2 } }), n = act(g, { type: "choose", event: 1, choice });
      expect(n.found).toEqual([id]); expect(n.tried).toEqual([]); expect(n.money).toBeGreaterThan(g.money);
      expect(sail(n).events[1]).toMatchObject({ state: "done", choice, outcome: 0, got: { found: id } });
      expect(n.log.filter((e) => e.k === "found")).toEqual([{ k: "found", id, n: g.arrivals, at: 9 }]);
      expect(gameSchema.parse(n)).toEqual(n);
    }
  });
  it("빈 칸이면 그 칸에 뒤졌다는 표시가 남고, 섬을 찾았다는 결과는 나오지 않는다", () => {
    for (const choice of [0, 1]) for (let seed = 0; seed < 40; seed += 1) {
      const n = act(landed([5, 3], { seed, tried: [[0, 0]] }), { type: "choose", event: 1, choice });
      expect(n.found).toEqual([]); expect(n.tried).toEqual([[0, 0], [5, 3]]); expect([1, 2]).toContain(sail(n).events[1].outcome);
    }
    const slow = act(landed([5, 3]), { type: "choose", event: 1, choice: 0 }); expect(sail(slow).lengthMs).toBe(E.ms + RULES.event.ms.s);
  });
  it("돛대에서 살피면 위아래와 양옆의 빈 칸에도 표시가 남는다. 섬과 항구와 이미 뒤진 칸은 빼고", () => {
    const look = (cell: Cell, over: Partial<Game> = {}) => cells(act(landed(cell, over), { type: "choose", event: 1, choice: 2 }).tried);
    expect(look([5, 3])).toEqual(cells([[5, 3], [4, 3], [6, 3], [5, 2], [5, 4]]));
    expect(look([3, 1])).toEqual(cells([[3, 1], [2, 1], [4, 1], [3, 2]])); // 위는 섬 y1
    expect(look([3, 1], { found: ["y1"] })).toEqual(cells([[3, 1], [2, 1], [4, 1], [3, 2]]));
    expect(look([1, 0])).toEqual(cells([[1, 0], [0, 0], [2, 0]])); // 아래는 항구 z1, 위는 해도 밖
    expect(look([0, 5], { tried: [[0, 4]] })).toEqual(cells([[0, 4], [0, 5], [1, 5]]));
  });
  it("돛대에서 살필 때 옆 칸에 못 찾은 섬이 있으면 둘레가 비었다고 하지 않는다", () => {
    const got = (cell: Cell, over: Partial<Game> = {}) => sail(act(landed(cell, over), { type: "choose", event: 1, choice: 2 })).events[1].outcome;
    for (const seed of [1, 2, 3, 4, 5]) { expect(got([3, 1], { seed })).toBe(2); expect(got([2, 0], { seed })).toBe(2); expect(got([5, 3], { seed })).toBe(1); expect(got([2, 1], { seed })).toBe(1); } // 위, 오른쪽, 없음, 비스듬히
    expect(got([3, 1], { found: ["y1"] })).toBe(1);
  });
  it("고르지 않고 돌아오면 한 바퀴 돈 것으로 친다", () => {
    const g = act(landed([3, 0], {}, E.ms), { type: "enter" });
    expect(g.place).toMatchObject({ at: "port", port: "z1" }); expect(g.found).toEqual(["y1"]); expect(g.arrivals).toBe(1);
    expect(g.log.find((e) => e.k === "voyage")).toMatchObject({ k: "voyage", from: "z1", to: "z1", events: [{ id: "x-land", choice: 1, outcome: 0, got: { found: "y1" } } ]});
    const none = act(landed([5, 3], {}, E.ms), { type: "enter" });
    expect([none.found, none.tried]).toEqual([[], [[5, 3]]]);
    expect(none.money).toBeGreaterThan(20_000);
  });
  it("닿기 전에는 고를 수 없고, 골랐으면 다시 셈하지 않는다", () => {
    const early = act(atFar("z1"), { type: "explore", cell: [3, 0] }); expect(act(early, { type: "choose", event: 1, choice: 1 })).toBe(early);
    const once = act(landed([5, 3], {}, E.ms), { type: "choose", event: 1, choice: 2 }), home = act(once, { type: "enter" });
    expect(home.tried).toEqual(once.tried); expect(home.log.at(-1)).toMatchObject({ events: [{ id: "x-land", choice: 2 }] });
  });
});

describe("이야기로 섬을 찾아가기", () => {
  it("화면에 보이는 것만으로 여섯 섬을 모두 찾는다", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      let g = atFar("z1", { seed, money: 100_000 }); const r = rng(seed);
      let trips = 0;
      while (hidden(g) && trips < 40) {
        g = act(act(g, { type: "supply", count: 5 }), { type: "askClue" });
        const v = makeView(g, { cat, blowing: false, codex: [], notices: [], problem: null });
        const open = grid.filter((c) => canExplore(g, c, [])), ports = v.ports.filter((p) => p.region === "far");
        const best = v.clues.map((c) => open.filter((x) => fits(c.hint, ports, v.marks, x))).filter((xs) => xs.length > 0).sort((a, b) => a.length - b.length)[0] ?? open;
        g = act(g, { type: "explore", cell: best[Math.floor(r() * best.length)] });
        g = addWork(g, [{ ms: 3_600_000, agents: ["A"] }]);
        g = act(g, { type: "choose", event: 1, choice: 2 });
        expect(arrived(g)).toBe(true);
        g = act(g, { type: "enter" }); trips += 1;
      }
      expect(hidden(g), `씨앗 ${seed}`).toBe(false); expect(g.arrivals).toBe(trips);
      expect(gameSchema.parse(g)).toEqual(g);
    }
  });
});
