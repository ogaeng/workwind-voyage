import { describe, expect, it } from "vitest";
import { applyAction } from "../../shared/game/act";
import { canChoose, choose, giveGift, huntEvent } from "../../shared/game/events";
import { giveClue } from "../../shared/game/clue";
import { moreTales } from "../../shared/game/hints";
import { fillOffers } from "../../shared/game/jobs";
import { rng } from "../../shared/game/rng";
import { FAR_GOODS, FOES, FOG_GOODS, GOODS, NEAR_GOODS, RULES } from "../../shared/game/rules";
import { regionOf } from "../../shared/game/sea";
import { capacity, upgrade } from "../../shared/game/ship";
import { makeView } from "../../shared/game/view";
import { T } from "../../shared/text";
import type { Choice, Outcome } from "../../shared/content/types";
import { gameSchema, type Action, type Fight, type FoeId, type Game, type GoodId, type Job, type Voyage } from "../../shared/schema";
import { atFar, farCatalog as cat, farGame, farSea } from "../helpers/far";
import { offCatalog, offSea } from "../helpers/off";
import { atSea, choiceTags, event, fogGame, mate, seq } from "../helpers/game";

const M = RULES.event.money, RICH = RULES.region.far.rich;
const act = (g: Game, a: Action, now = 9): Game => applyAction(g, a, g.revision, { cat, now });
const sail = (g: Game): Voyage => { if (g.place.at !== "sea") throw new Error("바다가 아니다"); return g.place.voyage; };
const c = (cost: Choice["cost"], ...outcomes: Partial<Outcome>[]): Choice => ({ label: "", cost, outcomes: outcomes.map((o) => ({ chance: 1, text: "", ...o })) });
const far: readonly GoodId[] = FAR_GOODS, fog: readonly GoodId[] = FOG_GOODS, near: readonly GoodId[] = NEAR_GOODS;

describe("가장 큰 배", () => {
  const at = (port: string, over: Partial<Game> = {}): Game => fogGame({ place: { at: "port", port, bought: {}, errandTaken: false }, money: RULES.grade3Price, ...over });
  it("등급 2가 안개 해역의 조선소에서 돈을 내고 올린다. 창고가 넓어진다", () => {
    const g = at("q1"), n = upgrade(g);
    expect(n).toEqual({ ...g, grade: 3, money: 0 }); expect(capacity(n)).toBe(capacity(g) + RULES.grade3Cells);
    for (const x of [at("p1"), at("q1", { money: RULES.grade3Price - 1 }), n, atSea({}, { grade: 2, money: 99_999 })]) expect(upgrade(x)).toBe(x);
    const small = at("q1", { grade: 1 }); expect(upgrade(small)).toMatchObject({ grade: 2, money: RULES.grade3Price - RULES.grade2Price });
  });
  it("올리면 먼 바다가 한 번 열린다", () => {
    const g = act(at("q1", { far: "no" }), { type: "upgrade" });
    expect(g.far).toBe("new"); expect(g.log.map((e) => e.k)).toEqual(["grade", "far"]);
    const seen = act(g, { type: "farSeen" }); expect(seen.far).toBe("seen"); expect(act(seen, { type: "repair" }).far).toBe("seen");
    expect(act(at("p1", { grade: 1, far: "no" }), { type: "upgrade" }).far).toBe("no");
  });
});

describe("먼 바다의 돈", () => {
  it("사건에서 치르고 얻는 돈이 다섯 배다", () => {
    const pay = choose(farSea("v1", {}, { money: 1_000 }), cat, 0, 0, 9, seq(0.9)); // 돈이다
    expect(pay.money).toBe(1_000 - M.s * RICH + M.m * RICH); expect(sail(pay).events[0].got).toEqual({ paid: M.s * RICH, money: M.m * RICH });
    const poor = farSea("v1", {}, { money: M.s * RICH - 1 }); expect(choose(poor, cat, 0, 0, 9, seq(0.9))).toBe(poor);
    expect([canChoose(poor, c({ money: "s" }), "far"), canChoose(poor, c({ money: "s" })), canChoose({ ...poor, money: M.s * RICH }, c({ money: "s" }), "far")]).toEqual([false, true, true]);
    const v = (g: Game) => makeView(g, { cat, blowing: false, codex: [], notices: [], problem: null }).sea!.events[0].can;
    expect([v(poor)[0], v(farSea("v1", {}, { money: M.s * RICH }))[0]]).toEqual([false, true]);
  });
  it("선택의 작은 글도 그 해역의 돈으로 말한다", () => {
    expect(choiceTags(c({ money: "m" }), "far")).toEqual([T.tag.money(M.m * RICH)]); expect(choiceTags(c({ money: "m" }), "fog")).toEqual([T.tag.money(M.m)]); expect(choiceTags(c({ money: "m" }))).toEqual([T.tag.money(M.m)]);
  });
  it("들을 섬 이야기가 남지 않았으면 이야기 자리를 돈으로 적는다", () => {
    const told = c({}, { chance: 0.75, clue: true }, { chance: 0.25 }), both = c({}, { chance: 0.3, money: "s" }, { chance: 0.2, clue: true }, { chance: 0.5 });
    expect(choiceTags(told, "far", false)).toEqual(["돈 얻을 확률 높음"]);
    expect(choiceTags(both, "far", false)).toEqual(["돈 얻을 확률 낮음"]);
    expect(choiceTags(told, "far", true)).toEqual(["섬 이야기 얻을 확률 높음"]);
    const v = (g: Partial<Game>) => makeView(farSea("v1", {}, g), { cat, blowing: false, codex: [], notices: [], problem: null });
    const FAR = farSea("v1").sea.discoveries.filter((d) => d.region === "far").map((d) => d.id), full = Object.fromEntries(FAR.map((id) => [id, 3 as const])), short = { ...full, [FAR[0]]: 2 as const };
    expect(moreTales(v({}))).toBe(true); expect(moreTales(v({ clues: short }))).toBe(true); expect(moreTales(v({ clues: full }))).toBe(false); expect(moreTales(v({ found: FAR }))).toBe(false);
    // 규칙이 정말로 그때 돈을 준다
    const g = (clues: Game["clues"]) => farSea("v1", {}, { clues }); expect(giveClue(g(full), seq(0))).toEqual(g(full)); expect(giveClue(g(short), seq(0)).clues).toEqual(full);
  });
  it("숨은 섬의 돈도, 이미 가진 부품 대신 받는 돈도 다섯 배다", () => {
    const land = (cell: [number, number], over: Partial<Game> = {}) => act(farGame({ money: 0, place: { at: "sea", voyage: { from: "z1", to: "z1", lengthMs: 1_680_000, sailedMs: 840_000, short: false, fight: null, explore: cell, events: [event({ id: "x-land", state: "open" })] } }, ...over }), { type: "choose", event: 0, choice: 1 });
    expect(land([3, 0]).money).toBe(M.l * RICH);
    const parts = farGame().parts; expect(land([0, 3]).parts.owned).toContain("gun-star"); expect(land([0, 3]).money).toBe(0);
    expect(land([0, 3], { parts: { ...parts, owned: [...parts.owned, "gun-star"] } }).money).toBe(M.l * RICH);
    expect(giveGift(farGame({ money: 0 }), { kind: "money", size: "m" }).money).toBe(M.m); expect(giveGift(farGame({ money: 0 }), { kind: "money", size: "m" }, RICH).money).toBe(M.m * RICH);
  });
  it("앞의 두 해역은 그대로다", () => {
    const g = atSea({ events: [event({ id: "h1", state: "open" })] }, { found: ["f1", "f2", "f3", "f4"], money: 0 });
    expect(choose(g, cat, 0, 0, 9, seq(0)).money).toBe(M.m);
  });
  it("무엇이든 줍는 사건에서는 가까운 바다와 안개 해역의 물건이 나온다", () => {
    const seen = new Set<GoodId>(), nearSeen = new Set<GoodId>();
    for (let s = 0; s < 400; s += 1) {
      for (const k of Object.keys(choose(farSea("v1"), cat, 0, 0, 9, rng(s)).goods) as GoodId[]) seen.add(k);
      const any = { ...cat, events: cat.events.map((e) => (e.id === "h1" ? { ...e, choices: [c({}, { goods: { good: "any", size: "s" } })] } : e)) };
      for (const k of Object.keys(choose(atSea({ events: [event({ state: "open" })] }), any, 0, 0, 9, rng(s)).goods) as GoodId[]) nearSeen.add(k);
    }
    expect([...seen].sort()).toEqual([...NEAR_GOODS, ...FOG_GOODS].sort()); expect([...nearSeen].sort()).toEqual([...NEAR_GOODS].sort());
  });
});

describe("선원에게 맡기는 선택", () => {
  const role: Choice = { ...c({}, {}), role: "pilot" };
  it("그 직책의 선원이 타고 있을 때만 고를 수 있다. 사기는 따지지 않는다", () => {
    expect([[], [mate("scope")], [mate("star", { aboard: false })], [mate("star")], [mate("gull", { mood: 0 })]].map((crew) => canChoose(farGame({ crew }), role, "far"))).toEqual([false, false, false, true, true]);
    const g = farSea("u1"); expect(act(g, { type: "choose", event: 0, choice: 2 })).toBe(g);
    expect(Object.values(act(farSea("u1", {}, { crew: [mate("star")] }), { type: "choose", event: 0, choice: 2 }).clues)).toEqual([1]);
  });
});

describe("선택의 작은 글", () => {
  it("이야기를 들을 확률과 둘레를 살피는 것을 말한다", () => {
    expect(choiceTags(c({ ms: "m" }, { chance: 0.75, clue: true }, { chance: 0.25 }), "far")).toEqual(["5분 더 걸림", "섬 이야기 얻을 확률 높음"]);
    expect(choiceTags(c({}, { chance: 0.3, money: "s" }, { chance: 0.2, clue: true }, { chance: 0.5 }), "far")).toEqual(["돈·섬 이야기 얻을 확률 낮음"]);
  });
  it("나올 수 없는 결과는 말하지 않는다. 찍은 자리에서는 빈손일 때 얻는 것만 보인다", () => {
    const land = cat.events.find((e) => e.id === "x-land")!;
    expect(land.choices.map((x) => choiceTags(x, "far"))).toEqual([["2분 더 걸림", "물건 얻을 확률 높음"], ["돈 얻을 확률 높음"], ["둘레까지 살핌"]]);
  });
});

describe("먼 바다의 의뢰", () => {
  const offers = (port: string, over: Partial<Game> = {}): Job[] => Array.from({ length: 800 }, (_, s) => fillOffers(atFar(port, { arrivals: 3, ...over }), port, cat, rng(s)).offers[port]).flat();
  const kindOf = (id: string) => cat.jobs.find((t) => t.id === id)!;
  const sea = farGame().sea;
  it("먼 항구에는 가까운 바다와 먼 바다의 글이 붙고, 안개 해역의 글은 붙지 않는다", () => {
    const texts = new Set(offers("z1").map((j) => j.text));
    expect([...texts].sort()).toEqual(cat.jobs.filter((t) => t.region !== "fog").map((t) => t.id).sort());
    expect(offers("q1").some((j) => kindOf(j.text).region === "far")).toBe(false); expect(offers("p1").every((j) => kindOf(j.text).region === undefined)).toBe(true);
  });
  it("먼 바다를 지나는 길은 삯이 다섯 배고, 안개를 지나는 길은 그대로다", () => {
    const jobs = [...offers("z1"), ...offers("q2"), ...offers("p2")].filter((j) => j.kind === "carry" || j.kind === "ride");
    const nextTo = (a: string, b: string) => sea.routes.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
    for (const j of jobs) {
      const base = j.kind === "carry" ? RULES.job.carryBase + RULES.job.carryPerCell * j.cells : RULES.job.ridePay, way = regionOf(sea, j.from, j.to);
      expect(j.pay).toBe(Math.round(base * (nextTo(j.from, j.to) ? 1 : RULES.job.farRate) * (way === "far" ? RULES.job.seaRate : way === "fog" ? RULES.job.fogRate : 1)));
    }
    expect(jobs.filter((j) => regionOf(sea, j.from, j.to) === "far").length).toBeGreaterThan(300);
  });
  it("먼 항구가 찾는 것은 그 항구가 다루지 않는 가까운 바다의 물건이고 삯이 다섯 배다", () => {
    const jobs = offers("z1").filter((j) => j.kind === "fetch"); expect(jobs.length).toBeGreaterThan(100);
    for (const j of jobs) { expect(near).toContain(j.good); expect(j.pay).toBe(Math.round(GOODS[j.good!] * j.count * RULES.job.fetchRate * RULES.job.seaRate)); }
  });
  it("안개 항구는 등급 3이 되어야 먼 바다의 물건을 찾는다", () => {
    const goods = (grade: number) => new Set(offers("q1", { grade }).filter((j) => j.kind === "fetch").map((j) => j.good!));
    expect([...goods(2)].some((g) => far.includes(g))).toBe(false); expect(goods(2).size).toBeGreaterThan(0);
    expect([...goods(3)].some((g) => far.includes(g))).toBe(true); expect(goods(3).has("cotton")).toBe(false); // q1이 다룬다
  });
  it("먼 항구의 덤은 섬 이야기나 안개 해역의 물건이다. 들을 이야기가 없으면 돈이다", () => {
    const gifts = (over: Partial<Game> = {}) => offers("z1", over).flatMap((j) => (j.gift === null ? [] : [j.gift]));
    const some = gifts(); expect(new Set(some.map((x) => x.kind))).toEqual(new Set(["clue", "goods"]));
    for (const x of some) if (x.kind === "goods") { expect(fog).toContain(x.good); expect(x.size).toBe("m"); }
    expect(new Set(gifts({ found: ["y1", "y2", "y3", "y4", "y5", "y6"] }).map((x) => x.kind))).toEqual(new Set(["money", "goods"]));
    for (const j of offers("q1")) if (j.gift?.kind === "goods") expect(near).toContain(j.gift.good);
    expect(offers("q1").some((j) => j.gift?.kind === "clue")).toBe(false);
  });
  it("먼 항구에서 맡은 의뢰의 덤은 돈이 다섯 배다", () => {
    const job = (from: string): Job => ({ id: "j", text: "zc", kind: "carry", foe: null, from, to: "z2", good: null, count: 0, cells: 2, pay: 100, gift: { kind: "money", size: "m" } });
    const done = (from: string) => act(farGame({ money: 0, jobs: [job(from)], place: { at: "sea", voyage: { from: "z1", to: "z2", lengthMs: 1, sailedMs: 1, short: false, fight: null, events: [] } } }), { type: "enter" }).money;
    expect([done("z1"), done("q1")]).toEqual([100 + M.m * RICH, 100 + M.m]);
  });
  it("한 항구의 의뢰 하나하나가 저장 형식에 맞다", () => {
    for (let s = 0; s < 100; s += 1) { const g = fillOffers(atFar("z1"), "z1", cat, rng(s)); expect(gameSchema.parse(g)).toEqual(g); }
  });
});

describe("먼 바다의 현상금", () => {
  const hunt = (foe: FoeId, to = "z2"): Job => ({ id: "h", text: `h-${foe}`, kind: "hunt", foe, from: "z1", to, good: null, count: 0, cells: 0, pay: FOES[foe].bounty, gift: null });
  const list = (port: string, over: Partial<Game> = {}) => Array.from({ length: 600 }, (_, s) => fillOffers(atFar(port, { arrivals: 3, ...over }), port, cat, rng(s)).offers[port]);
  it("먼 항구에는 먼 바다의 상대만, 안개 항구에는 안개의 상대만 걸린다", () => {
    const z = list("z1").flat().filter((j) => j.kind === "hunt"), q = list("q1").flat().filter((j) => j.kind === "hunt");
    expect(new Set(z.map((j) => j.foe))).toEqual(new Set(["shell", "twin"])); expect(q.length).toBeGreaterThan(30);
    for (const j of z) { expect(["z2", "z3", "z4"]).toContain(j.to); expect(j.pay).toBe(FOES[j.foe!].bounty); expect(j.gift).toBeNull(); }
    for (const j of q) { expect(["q2", "q3", "q4"]).toContain(j.to); expect(["shell", "twin"]).not.toContain(j.foe); }
    for (const x of list("z1")) expect(x.filter((j) => j.kind === "hunt").length).toBeLessThanOrEqual(1);
    expect(list("z1", { jobs: [hunt("shell")] }).flat().some((j) => j.kind === "hunt")).toBe(false);
  });
  it("그 항구로 가는 첫 자리에서 그 상대를 만난다", () => {
    for (let seed = 0; seed < 60; seed += 1) {
      const g = act(atFar("z1", { seed, jobs: [hunt("twin")] }), { type: "depart", to: "z2" }), [lo, hi] = RULES.region.far.eventAt[0];
      expect(sail(g).events[0].id).toBe("b-twin"); expect(sail(g).events[0].atMs).toBeGreaterThanOrEqual(sail(g).lengthMs * lo - 1); expect(sail(g).events[0].atMs).toBeLessThanOrEqual(sail(g).lengthMs * hi + 1);
    }
    expect(huntEvent(atFar("z1", { jobs: [hunt("twin")] }), cat, "far", "z4", rng(1))).toBeNull(); expect(huntEvent(atFar("z1", { jobs: [hunt("twin", "q1")] }), cat, "fog", "q1", rng(1))).toBeNull();
  });
  it("먼 바다에서 안개 항구로 갈 때도 안개의 상대를 만난다", () => {
    const foe = cat.events.flatMap((e) => (e.region === "fog" ? e.choices.flatMap((c) => c.fight ?? []) : []))[0]; expect(foe).toBeDefined();
    for (let seed = 0; seed < 20; seed += 1) {
      const g = act(atFar("z1", { seed, jobs: [hunt(foe, "q2")] }), { type: "depart", to: "q2" });
      expect(cat.events.find((e) => e.id === sail(g).events[0].id)!.choices.some((c) => c.fight === foe)).toBe(true);
    }
  });
  it("이기면 먼 바다의 물건 하나를 얻는다", () => {
    const seen = new Set<string>();
    for (let seed = 0; seed < 60; seed += 1) {
      const open = act(farSea("b-shell", {}, { seed, jobs: [hunt("shell")], money: 0 }), { type: "choose", event: 0, choice: 0 }), f: Fight = { ...sail(open).fight!, them: { ...sail(open).fight!.them, hull: 1 } };
      let g: Game = { ...open, place: { at: "sea", voyage: { ...sail(open), fight: f } } };
      g = act(g, { type: "mate" }); if (sail(g).fight?.end !== "win") continue;
      const goods = Object.entries(g.goods); expect(goods).toHaveLength(1); expect(far).toContain(goods[0][0]); expect(goods[0][1]).toBe(RULES.event.goods.s); seen.add(goods[0][0]);
      expect(g.money).toBe(FOES.shell.loot + FOES.shell.bounty); expect(g.jobs).toEqual([]);
    }
    expect(seen.size).toBe(4);
  });
  it("지도 밖에서 먼 바다로 돌아오는 길에 이겨도 먼 바다의 물건 하나다", () => {
    let wins = 0;
    for (let seed = 0; seed < 30; seed += 1) {
      const from = offSea("b-shell", { from: "starnet", to: "z1" }, { seed, jobs: [{ ...hunt("shell"), to: "z1" }], money: 0, goods: {} }), open = applyAction(from, { type: "choose", event: 0, choice: 0 }, from.revision, { cat: offCatalog, now: 9 });
      const f: Fight = { ...sail(open).fight!, them: { ...sail(open).fight!.them, hull: 1 } }, g = applyAction({ ...open, place: { at: "sea", voyage: { ...sail(open), fight: f } } }, { type: "mate" }, open.revision, { cat: offCatalog, now: 9 });
      if (sail(g).fight?.end !== "win") continue;
      wins += 1; const goods = Object.entries(g.goods); expect(goods).toHaveLength(1); expect(far).toContain(goods[0][0]); expect(goods[0][1]).toBe(RULES.event.goods.s);
    }
    expect(wins).toBeGreaterThan(10);
  });
});
