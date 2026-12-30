import { describe, expect, it } from "vitest";
import { applyAction } from "../../shared/game/act";
import { tripOf } from "../../shared/game/crew";
import { CREW, RULES, TRIPS } from "../../shared/game/rules";
import { hearTale, taleAt } from "../../shared/game/tale";
import { gameSchema, type CrewId, type Game, type Mate } from "../../shared/schema";
import { atFar, farCatalog as cat, farSea } from "../helpers/far";
import { mate, seq } from "../helpers/game";

const [A, B, C, D] = RULES.tale.at, ids = Object.keys(CREW) as CrewId[];
const at = (port: string, crew: Mate[], over: Partial<Game> = {}): Game => atFar(port, { crew, ...over });
const home: Record<CrewId, string> = Object.fromEntries(ids.map((id) => [id, { blue: "z2", lamp: "z1", red: "z4" }[CREW[id].home]])) as Record<CrewId, string>;

describe("털어놓을 때", () => {
  it("함께한 항해가 차야 한다. 첫 토막은 어디서나", () => {
    expect(taleAt(at("p1", [mate("star", { sailed: A - 1 })]))).toBeNull();
    for (const port of ["p1", "q1", "z1"]) expect(taleAt(at(port, [mate("star", { sailed: A })]))).toEqual({ crew: "star", part: 0 });
  });
  it("둘째는 안개 해역에서, 셋째는 저마다 정해진 세력의 항구에서, 넷째는 먼 바다에서", () => {
    const where = (m: Mate) => ["p1", "p2", "q1", "q2", "q3", "z1", "z2", "z4"].filter((p) => taleAt(at(p, [m])) !== null);
    expect(where(mate("star", { sailed: B, tale: 1 }))).toEqual(["q1", "q2", "q3"]); expect(where(mate("star", { sailed: B - 1, tale: 1 }))).toEqual([]);
    expect(where(mate("star", { sailed: C, tale: 2 }))).toEqual(["p2", "q2", "z1"]); // 등대지기회
    expect(where(mate("gull", { sailed: C, tale: 2 }))).toEqual(["p1", "q3", "z2"]); // 푸른 돛
    expect(where(mate("scope", { sailed: C, tale: 2 }))).toEqual(["q1", "z4"]); // 붉은 돛
    expect(where(mate("star", { sailed: D, tale: 3 }))).toEqual(["z1", "z2", "z4"]); expect(where(mate("star", { sailed: 99, tale: 4 }))).toEqual([]);
  });
  it("탄 선원 가운데 먼저 되는 한 사람이고, 정박마다 하나다", () => {
    const crew = [mate("star", { sailed: A - 1 }), mate("boom", { sailed: 99, aboard: false }), mate("needle", { sailed: A, mood: 0 }), mate("coin", { sailed: 99 })];
    expect(taleAt(at("p1", crew))).toEqual({ crew: "needle", part: 0 });
    expect(taleAt(at("p1", crew, { place: { at: "port", port: "p1", bought: {}, errandTaken: false, told: true } }))).toBeNull();
    expect(taleAt(farSea("v1", {}, { crew }))).toBeNull();
  });
});

describe("듣고 나면", () => {
  it("첫 토막: 사기가 가득하고 돈을 조금 받는다", () => {
    const g = at("p1", [mate("coin"), mate("star", { sailed: A, mood: 0 })], { money: 10 }), n = hearTale(g, "star", 7, seq(0));
    expect(n).toEqual({ ...g, money: 10 + RULES.tale.money, crew: [mate("coin"), mate("star", { sailed: A, mood: RULES.crew.mood, tale: 1 })], place: { ...g.place, told: true },
      log: [{ k: "tale", crew: "star", part: 0, got: { money: RULES.tale.money }, n: g.arrivals, at: 7 }] });
    expect(taleAt(n)).toBeNull(); expect(gameSchema.parse(n)).toEqual(n);
  });
  it("둘째 토막: 저마다 간직하던 물건을 나눠 준다. 칸이 모자라면 들어가는 만큼", () => {
    for (const id of ids) {
      const n = hearTale(at("q1", [mate(id, { sailed: B, tale: 1 })]), id, 7, seq(0)), good = CREW[id].keep;
      expect(n.goods).toEqual({ [good]: 3 }); expect(n.log.at(-1)).toMatchObject({ k: "tale", crew: id, part: 1, got: { goods: { good, n: 3, of: 3 } } });
    }
    const full = hearTale(at("q1", [mate("star", { sailed: B, tale: 1 })], { supply: 0, goods: { salt: 15 } }), "star", 7, seq(0));
    expect(full.goods).toEqual({ salt: 15, wax: 1 }); expect(full.log.at(-1)).toMatchObject({ got: { goods: { good: "wax", n: 1, of: 3 } } });
  });
  it("셋째 토막: 숨은 섬 이야기를 하나 듣는다. 들을 것이 없거나 등급 3 전이면 돈이다", () => {
    for (const id of ids) {
      const n = hearTale(at(home[id], [mate(id, { sailed: C, tale: 2 })]), id, 7, seq(0));
      expect(n.clues).toEqual({ y1: 1 }); expect(n.money).toBe(20_000); expect(n.log.at(-1)).toMatchObject({ part: 2, got: { clue: { id: "y1", step: 1 } } });
    }
    const m = mate("star", { sailed: C, tale: 2 });
    for (const over of [{ grade: 2 }, { found: ["y1", "y2", "y3", "y4", "y5", "y6"] }]) {
      const n = hearTale(at("p2", [m], over), "star", 7, seq(0)); expect([n.money, n.clues]).toEqual([20_000 + RULES.tale.late, {}]); expect(n.log.at(-1)).toMatchObject({ got: { money: RULES.tale.late } });
    }
  });
  it("넷째 토막: 항해 재주가 자란다", () => {
    const g = at("z1", [mate("star", { sailed: D, tale: 3 })]), n = hearTale(g, "star", 7, seq(0));
    expect([tripOf(g, "speed"), tripOf(n, "speed")]).toEqual([TRIPS.speed[1], TRIPS.speed[2]]); expect(n.money).toBe(g.money);
    expect(n.log).toEqual([{ k: "tale", crew: "star", part: 3, n: g.arrivals, at: 7 }]);
  });
  it("때가 아니거나 다른 선원이면 그대로다", () => {
    for (const g of [at("p1", [mate("star")]), at("p1", [mate("coin", { sailed: A }), mate("star", { sailed: A })]), farSea("v1", {}, { crew: [mate("star", { sailed: A })] })]) expect(hearTale(g, "star", 7, seq(0))).toBe(g);
    const g = at("p1", [mate("star", { sailed: A })]), n = applyAction(g, { type: "tale", crew: "star" }, g.revision, { cat, now: 3 }); expect([n.revision, n.crew[0].tale]).toEqual([g.revision + 1, 1]);
  });
});
