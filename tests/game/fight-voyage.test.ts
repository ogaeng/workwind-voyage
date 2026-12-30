import { describe, expect, it } from "vitest";
import { applyAction } from "../../shared/game/act";
import { fillOffers, settle } from "../../shared/game/jobs";
import { rng } from "../../shared/game/rng";
import { FOES, RULES } from "../../shared/game/rules";
import { dueAt } from "../../shared/game/jobstate";
import { buyPart, capacity, fitPart, hurt, speed } from "../../shared/game/ship";
import { makeView } from "../../shared/game/view";
import { addWork } from "../../shared/game/voyage";
import { gameSchema, viewSchema, type Action, type Fight, type FoeId, type Game, type Job, type Voyage } from "../../shared/schema";
import { testCatalog as cat } from "../helpers/catalog";
import { MIN, event, fogGame } from "../helpers/game";

const act = (g: Game, a: Action, now = 9): Game => applyAction(g, a, g.revision, { cat, now });
const view = (g: Game) => makeView(g, { cat, blowing: false, codex: [], notices: [], problem: null });
const voyage = (g: Game): Voyage => { if (g.place.at !== "sea") throw new Error("바다가 아니다"); return g.place.voyage; };
const fightOf = (g: Game): Fight => { const f = voyage(g).fight; if (f === null) throw new Error("전투가 없다"); return f; };
/** q1에서 q2로 가다 싸움이 열리는 사건을 만난 때. */
const meet = (foe: FoeId, over: Partial<Game> = {}, v: Partial<Voyage> = {}): Game =>
  fogGame({ place: { at: "sea", voyage: { from: "q1", to: "q2", lengthMs: 18 * MIN, sailedMs: 6 * MIN, short: false, fight: null, events: [event({ id: `b-${foe}`, atMs: 5 * MIN, state: "open" }), event({ id: "a1", atMs: 11 * MIN })], ...v } }, ...over });
const face = (foe: FoeId, over: Partial<Game> = {}, v: Partial<Voyage> = {}): Game => act(meet(foe, over, v), { type: "choose", event: 0, choice: 0 });
/** 싸움의 상태를 바꿔 다음 한 수로 끝나게 한다. */
const rig = (g: Game, f: Partial<Fight>): Game => { const v = voyage(g); return { ...g, place: { at: "sea", voyage: { ...v, fight: { ...fightOf(g), ...f } } } }; };
const win = (g: Game): Game => act(rig(g, { them: { hull: 1, sail: 1, crew: 1 }, range: 1, next: "mend", shown: "mend", mine: null }), { type: "fight", move: "iron" });
const lose = (g: Game): Game => act(rig(g, { me: { hull: 1, sail: 4, crew: 4 }, next: "heavy", shown: "heavy" }), { type: "fight", move: "iron" });
const count = (g: Game): number => Object.values(g.goods).reduce((a, b) => a + b, 0);
const hunt = (foe: FoeId, over: Partial<Job> = {}): Job => ({ id: "h", text: `h-${foe}`, kind: "hunt", foe, from: "q1", to: "q2", good: null, count: 0, cells: 0, pay: FOES[foe].bounty, gift: null, ...over });

describe("싸움을 고르면", () => {
  it("결과 대신 전투가 열리고, 배의 선체로 시작한다", () => {
    const g = face("smuggler", { hull: 7 });
    expect(voyage(g).events[0]).toMatchObject({ state: "done", choice: 0, outcome: null });
    expect(fightOf(g)).toMatchObject({ foe: "smuggler", event: 0, turn: 0, me: { hull: 7 }, end: null });
    expect(gameSchema.parse(g)).toEqual(g);
  });
  it("다른 선택은 전투 없이 끝난다", () => {
    for (const choice of [1, 2]) expect(voyage(act(meet("red"), { type: "choose", event: 0, choice })).fight).toBeNull();
  });
  it("싸우는 동안 다른 사건을 고르거나 입항할 수 없고, 배는 계속 나아간다", () => {
    const g = addWork(face("gunner"), [{ ms: 30 * MIN, agents: ["A"] }]);
    expect(voyage(g).sailedMs).toBe(18 * MIN);
    expect(voyage(g).events[1].state).toBe("open");
    expect(act(g, { type: "enter" })).toBe(g);
    expect(act(g, { type: "choose", event: 1, choice: 2 })).toBe(g);
    const done = act(act(g, { type: "mate" }), { type: "fightSeen" });
    expect(voyage(done).fight).toBeNull();
    expect(act(done, { type: "enter" }).place).toMatchObject({ at: "port", port: "q2" });
  });
  it("결과를 보는 동안에도 닫기 전에는 입항하지 않는다", () => {
    const g = win(face("raider", {}, { sailedMs: 18 * MIN }));
    expect(fightOf(g).end).toBe("win");
    expect(act(g, { type: "enter" })).toBe(g);
    expect(act(g, { type: "fight", move: "iron" })).toBe(g);
    expect(act(g, { type: "mate" })).toBe(g);
  });
  it("전투가 없거나 아직 안 끝났으면 아무 일도 없다", () => {
    const calm = meet("red"), busy = face("red");
    for (const a of [{ type: "fight", move: "iron" }, { type: "mate" }, { type: "fightSeen" }] as Action[]) { expect(act(calm, a)).toBe(calm); expect(act(fogGame(), a)).toEqual(fogGame()); }
    expect(act(busy, { type: "fightSeen" })).toBe(busy);
    expect(act(busy, { type: "fight", move: "board" })).toBe(busy); // 중간 거리라 못 한다
  });
  it("번호가 다른 요청은 적용되지 않는다", () => {
    const g = face("red");
    expect(applyAction(g, { type: "fight", move: "iron" }, g.revision - 1, { cat, now: 1 })).toBe(g);
  });
  it("저장했다 읽어도 다음 수의 결과가 같다", () => {
    const g = act(face("ghost"), { type: "fight", move: "iron" }), again = gameSchema.parse(JSON.parse(JSON.stringify(g)));
    expect(act(again, { type: "fight", move: "dodge" })).toEqual(act(g, { type: "fight", move: "dodge" }));
  });
});

describe("이기면", () => {
  it("돈과 짐을 얻고, 이긴 상대와 일지에 남는다", () => {
    const g = win(face("raider", { hull: 8 }));
    expect(g.money).toBe(5_000 + FOES.raider.loot);
    expect(count(g)).toBe(RULES.event.goods.m);
    expect([g.hull, g.beaten]).toEqual([8, ["raider"]]);
    const entry = g.log.at(-1);
    expect(entry).toMatchObject({ k: "fight", foe: "raider", end: "win", at: 9, got: { money: 130, goods: { n: 3, of: 3 } } });
    expect(entry?.k === "fight" && entry.got).not.toHaveProperty("hurt");
    expect(voyage(g).events[0]).not.toHaveProperty("got.rumor");
  });
  it("창고가 모자라면 들어가는 만큼만 싣는다", () => {
    const g = win(face("raider", { goods: { salt: 6 }, supply: 5 }));
    expect(count(g)).toBe(7);
    expect(g.log.at(-1)).toMatchObject({ got: { goods: { n: 1, of: 3 } } });
  });
  it("붉은 돛을 처음 이기면 붉은 포를 얻는다. 달지는 않는다", () => {
    const g = win(face("red"));
    expect([g.money, g.parts.gun, g.parts.owned.filter((p) => p === "gun-red")]).toEqual([5_300, "gun-plain", ["gun-red"]]);
    expect(g.log.at(-1)).toMatchObject({ got: { money: 300, part: "gun-red" } });
    const twice = win(face("red", { parts: g.parts, beaten: g.beaten }));
    expect([twice.beaten, twice.parts.owned.filter((p) => p === "gun-red")]).toEqual([["red"], ["gun-red"]]);
    expect(JSON.stringify(twice.log.at(-1))).not.toContain("gun-red");
  });
});

describe("지면", () => {
  it.each([[0, 0], [1, 1], [3, 1], [4, 2]])("짐 %i개에서 %i개를 잃고 선체가 1이 된다", (have, lost) => {
    const job = hunt("ghost", { id: "c", kind: "carry", foe: null, cells: 3 });
    const goods: Game["goods"] = have === 0 ? {} : have === 1 ? { oil: 1 } : { salt: 1, oil: have - 1 };
    const g = lose(face("gunner", { goods, supply: 2, jobs: [job] }));
    expect(count(g)).toBe(have - lost);
    if (lost > 0 && have > 1) expect(g.goods.salt).toBeUndefined(); // 싼 것부터
    expect([g.hull, g.money, g.supply, g.jobs, g.beaten]).toEqual([1, 5_000, 2, [job], []]);
    expect(g.log.at(-1)).toMatchObject({ k: "fight", end: "lose", got: { hurt: 9, ...(lost === 0 ? {} : { lost }) } });
  });
  it("선원을 잃어 져도 선체가 1이 된다", () => {
    const g = act(rig(face("raider"), { me: { hull: 9, sail: 4, crew: 1 }, range: 2, next: "grape", shown: "grape", mine: null }), { type: "fight", move: "iron" });
    expect(fightOf(g)).toMatchObject({ end: "lose", me: { crew: 0 } });
    expect([g.hull, fightOf(g).me.hull]).toEqual([1, 1]);
    expect(g.log.at(-1)).toMatchObject({ k: "fight", end: "lose", got: { hurt: 9 } });
  });
  it("선체 1로 시작해 져도 항해가 이어진다", () => {
    const g = act(lose(face("red", { hull: 1 })), { type: "fightSeen" });
    expect([g.hull, voyage(g).fight]).toEqual([1, null]);
    const arrived = addWork(g, [{ ms: 30 * MIN, agents: [] }]);
    expect(act(arrived, { type: "enter" }).place.at).toBe("port");
  });
});

it("물러나면 얻는 것도 잃는 것도 없고, 상한 선체만 남는다", () => {
  const g = act(rig(face("raider", { goods: { salt: 3 } }), { turn: 7, me: { hull: 6, sail: 4, crew: 4 }, next: "mend", shown: "mend" }), { type: "fight", move: "dodge" });
  expect(fightOf(g).end).toBe("part");
  expect([g.hull, g.money, g.goods, g.beaten]).toEqual([6, 5_000, { salt: 3 }, []]);
  expect(g.log.at(-1)).toMatchObject({ k: "fight", foe: "raider", end: "part", got: { hurt: 4 } });
});

it("부선장에게 맡기면 한 번에 여덟 수 안에 끝난다", () => {
  for (const { id: foe } of cat.foes) for (let seed = 0; seed < 60; seed++) {
    const start = face(foe, { seed }), g = act(act(start, { type: "fight", move: "iron" }), { type: "mate" });
    expect(fightOf(g).end).not.toBeNull();
    expect(fightOf(g).turn).toBeLessThanOrEqual(RULES.fight.turns);
    expect(g.log.filter((e) => e.k === "fight")).toHaveLength(1);
    expect(g.hull).toBeGreaterThanOrEqual(1);
  }
});

describe("현상금", () => {
  const offers = (over: Partial<Game> = {}, port = "q1") => Array.from({ length: 400 }, (_, i) => fillOffers(fogGame({ place: { at: "port", port, bought: {}, errandTaken: false }, arrivals: i, ...over }), port, cat, rng(i)).offers[port]);
  it("안개 항구에서만 나오고, 다른 안개 항구로 가며, 삯은 상대를 따른다", () => {
    const hunts = offers().flat().filter((j) => j.kind === "hunt");
    expect(hunts.length).toBeGreaterThan(50);
    for (const j of hunts) {
      expect(j).toMatchObject({ from: "q1", cells: 0, good: null, count: 0, gift: null });
      expect(["q2", "q3", "q4"]).toContain(j.to);
      expect(j.foe).toBe(cat.jobs.find((t) => t.id === j.text)?.foe);
      expect(j.pay).toBe(j.foe === "red" ? 520 : 260);
    }
    expect(offers({}, "p2").flat().some((j) => j.kind === "hunt")).toBe(false);
    for (const j of offers().flat()) if (j.kind !== "hunt") expect(j.foe).toBeNull();
  });
  it("한 번에 하나만 나오고 하나만 맡는다", () => {
    for (const list of offers()) expect(list.filter((j) => j.kind === "hunt").length).toBeLessThanOrEqual(1);
    for (const list of offers({ jobs: [hunt("red")] })) expect(list.some((j) => j.kind === "hunt")).toBe(false);
    const g = fogGame({ place: { at: "port", port: "q1", bought: {}, errandTaken: false }, jobs: [hunt("red")], offers: { ...fogGame().offers, q1: [hunt("raider", { id: "h2" })] } });
    expect(act(g, { type: "accept", job: "h2" })).toBe(g);
    expect(act({ ...g, jobs: [] }, { type: "accept", job: "h2" }).jobs).toHaveLength(1);
  });
  it("그 항구로 가는 항해의 첫 사건이 그 상대다", () => {
    for (let seed = 0; seed < 100; seed++) {
      const g = act(fogGame({ seed, place: { at: "port", port: "q1", bought: {}, errandTaken: false }, jobs: [hunt("gunner")] }), { type: "depart", to: "q2" });
      const { events, lengthMs } = voyage(g), share = events[0].atMs / lengthMs;
      expect(events[0].id).toBe("b-gunner");
      expect(share >= 0.2 && share <= 0.4501).toBe(true);
      expect(events[1].id).not.toBe("b-gunner");
      expect(g.met.slice(-2)).toEqual(events.map((e) => e.id));
    }
    const away = Array.from({ length: 60 }, (_, seed) => voyage(act(fogGame({ seed, place: { at: "port", port: "q1", bought: {}, errandTaken: false }, jobs: [hunt("gunner")] }), { type: "depart", to: "q4" })).events[0].id);
    expect(new Set(away).size).toBeGreaterThan(3);
  });
  it("이기면 그 자리에서 삯을 받고 끝난다", () => {
    const g = win(face("raider", { jobs: [hunt("raider"), hunt("red", { id: "x", kind: "carry", foe: null, cells: 1 })] }));
    expect(g.money).toBe(5_000 + 130 + 260);
    expect(g.jobs.map((j) => j.id)).toEqual(["x"]);
    expect(g.log.slice(-2)).toMatchObject([{ k: "fight", end: "win" }, { k: "job", text: "h-raider", to: "q2", pay: 260 }]);
    expect(win(face("raider", { jobs: [hunt("red")] })).jobs).toHaveLength(1); // 다른 상대다
  });
  it("지거나 지나치면 남아서 다음에 다시 만난다. 도착해도 저절로 끝나지 않는다", () => {
    expect(lose(face("raider", { jobs: [hunt("raider")] })).jobs).toHaveLength(1);
    expect(act(meet("raider", { jobs: [hunt("raider")] }), { type: "choose", event: 0, choice: 2 }).jobs).toHaveLength(1);
    const g = fogGame({ jobs: [hunt("raider")] });
    expect(settle(g, "q2", 1)).toBe(g);
    expect(dueAt(view(g), "q2")).toEqual([]);
  });
});

describe("선체 보강과 포", () => {
  const at = (over: Partial<Game> = {}): Game => fogGame({ place: { at: "port", port: "q2", bought: {}, errandTaken: false }, ...over });
  it("네 자리에 따로 단다", () => {
    const g = buyPart(buyPart(at(), "plate-cork"), "gun-chain");
    expect(g.parts).toMatchObject({ sail: "sail-plain", hold: "hold-plain", plate: "plate-cork", gun: "gun-chain" });
    expect(g.money).toBe(5_000 - 800 - 700);
    expect(fitPart(g, "plate-plain").parts).toEqual({ ...g.parts, plate: "plate-plain" });
  });
  it("창고, 빠르기, 덜 다치기는 네 부품을 모두 더한다", () => {
    const g = at({ parts: { ...at().parts, sail: "sail-storm", hold: "hold-tough", plate: "plate-cork" } });
    expect(capacity(g)).toBe(RULES.baseCells + 2 + 2);
    expect(speed(g, false)).toBeCloseTo(1 + 0.05 - 0.03 - 0.03, 9);
    expect(hurt(g, "l").hull).toBe(10 - (4 - 3));
  });
});

describe("화면에 보내는 것", () => {
  it("상대의 진짜 다음 행동은 없고, 할 수 있는 것과 예상 피해가 있다", () => {
    const g = rig(face("ghost"), { next: "heavy", shown: "brace" }), v = view(g), f = v.sea?.fight;
    expect(viewSchema.parse(v)).toEqual(v);
    expect(f).toMatchObject({ foe: "ghost", shown: "brace", can: ["iron", "chain", "close", "open", "dodge", "mend"] });
    expect(Object.keys(f?.guess ?? {}).sort()).toEqual([...(f?.can ?? [])].sort());
    expect(f?.guess.iron).toEqual({ them: { hull: 1, sail: 0, crew: 0 }, me: { hull: 0, sail: 0, crew: 0 } });
    expect(f).not.toHaveProperty("next");
    expect(JSON.stringify(v)).not.toMatch(/"next"|heavy/);
  });
  it("끝나면 할 수 있는 것이 없다. 전투가 없으면 null이다", () => {
    expect(view(win(face("red"))).sea?.fight).toMatchObject({ end: "win", can: [], guess: {} });
    expect(view(meet("red")).sea?.fight).toBeNull();
  });
});
