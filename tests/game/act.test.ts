import { describe, expect, it } from "vitest";
import { applyAction, freshGame, type Ctx } from "../../shared/game/act";
import { sellPrice } from "../../shared/game/market";
import { rng } from "../../shared/game/rng";
import { GOODS, NEAR_GOODS, PARTS, RULES } from "../../shared/game/rules";
import { neighbors } from "../../shared/game/sea";
import { capacity, usedCells } from "../../shared/game/ship";
import { addWork, arrived } from "../../shared/game/voyage";
import { gameSchema, type Action, type Game, type GoodId, type PartId, type Voyage } from "../../shared/schema";
import { testCatalog as cat } from "../helpers/catalog";
import { MIN, atSea, event, game } from "../helpers/game";

const ctx: Ctx = { cat, now: 1000 };
const goods = Object.keys(GOODS) as GoodId[];
const act = (g: Game, a: Action): Game => applyAction(g, a, g.revision, ctx);
const v = (g: Game): Voyage => { if (g.place.at !== "sea") throw new Error("바다가 아니다"); return g.place.voyage; };
const offPort = (over: Partial<Voyage> = {}, more: Partial<Game> = {}): Game => atSea({ sailedMs: 10 * MIN, events: [event({ state: "open" })], ...over }, more);

describe("번호", () => {
  it("적용하면 번호와 난수 자리가 하나씩 오른다", () => {
    const g = act(game({ revision: 4, rolls: 2 }), { type: "buy", good: "salt", count: 1 });
    expect(g).toMatchObject({ revision: 5, rolls: 3, goods: { salt: 1 } });
  });
  it.each([["fog", "fogSeen"], ["far", "farSeen"], ["off", "offSeen"]] as const)("%s 안내 확인은 판만 올린다", (gate, type) => {
    const before = game({ grade: 4, fog: "seen", far: "seen", off: "seen", [gate]: "new", revision: 4, rolls: 2 });
    const after = act(before, { type });
    expect(after[gate]).toBe("seen");
    expect(after.rolls).toBe(before.rolls);
    expect(after.revision).toBe(before.revision + 1);
    expect(after.log).toEqual(before.log);
    expect(applyAction(after, { type }, before.revision, ctx)).toBe(after);
    expect(act(after, { type })).toBe(after);
  });
  it("같은 번호의 두 번째 요청은 적용하지 않는다", () => {
    const a: Action = { type: "buy", good: "salt", count: 1 };
    const once = applyAction(game(), a, 0, ctx);
    expect(applyAction(once, a, 0, ctx)).toBe(once);
    expect(applyAction(once, a, 9, ctx)).toBe(once);
  });
  it("할 수 없는 행동은 번호를 올리지 않는다", () => {
    const g = game();
    const no: Action[] = [
      { type: "enter" }, { type: "choose", event: 0, choice: 0 }, { type: "sell", good: "oil", count: 1 }, { type: "accept", job: "없음" },
      { type: "abandon", job: "없음" }, { type: "hand", job: "없음" }, { type: "repair" }, { type: "upgrade" }, { type: "hear" }, { type: "fogSeen" },
      { type: "depart", to: "p3" }, { type: "buyPart", part: "sail-moon" }, { type: "fitPart", part: "sail-big" }, { type: "supply", count: 99 },
      { type: "sellSupply", count: 99 },
    ];
    for (const a of no) expect(act(g, a), a.type).toBe(g);
  });
});

describe("항구에서", () => {
  it("창고보다 많이 살 수 없다", () => {
    const g = game({ money: 9999 });
    expect(act(g, { type: "buy", good: "salt", count: 11 })).toBe(g);
    expect(act(g, { type: "buy", good: "salt", count: 10 }).goods).toEqual({ salt: 10 });
  });
  it("부품을 사고 등급을 올리면 일지에 남는다", () => {
    const a = act(game({ money: 9999 }), { type: "buyPart", part: "sail-patch" });
    const b = act(a, { type: "upgrade" });
    expect(b.log).toEqual([{ k: "part", part: "sail-patch", n: 0, at: 1000 }, { k: "grade", grade: 2, n: 0, at: 1000 }]);
  });
  it("이 항구의 소문만 듣는다", () => {
    const r = { port: "p3", good: "oil" as const, dir: "up" as const, real: true, left: 3, teller: "t1", heard: false };
    const g = act(game({ rumors: [{ ...r, id: "a", from: "p2" }, { ...r, id: "b", from: "p1" }] }), { type: "hear" });
    expect(g.rumors.map((x) => x.heard)).toEqual([false, true]);
    expect(act(g, { type: "hear" })).toBe(g);
  });
  it("보급, 수리, 심부름, 부탁", () => {
    expect(act(game(), { type: "supply", count: 2 }).supply).toBe(4);
    const sold = act(game({ supply: 5, money: 10 }), { type: "sellSupply", count: 3 }); // 산 값 그대로 돌려받아 사고팔아도 남지 않는다
    expect([sold.supply, sold.money]).toEqual([2, 10 + 3 * RULES.supplyPrice]);
    expect(act(game({ hull: 9 }), { type: "repair" }).hull).toBe(10);
    expect(act(game(), { type: "errand" }).errand?.to).toBe("p2");
    const start = game({ supply: 2, money: 10 }); // 심부름을 받았다 바로 그만두고 되팔아도 남는 것이 없다
    const quit = act(act(start, { type: "errand" }), { type: "abandon", job: "p1-0-errand" });
    expect([quit.supply, quit.money, quit.errand]).toEqual([2, 10, null]);
    expect(act(quit, { type: "sellSupply", count: 2 }).money).toBe(10 + 2 * RULES.supplyPrice);
    const f = { id: "f", text: "g1", kind: "fetch" as const, foe: null, from: "p1", to: "p1", good: "oil" as const, count: 1, cells: 0, pay: 100, gift: null };
    const taken = act(game({ offers: { p1: [f] }, goods: { oil: 1 } }), { type: "accept", job: "f" });
    const done = act(taken, { type: "hand", job: "f" });
    expect(done.money).toBe(220);
    expect(done.log).toEqual([{ k: "job", text: "g1", to: "p1", pay: 100, n: 0, at: 1000 }]);
    expect(act(taken, { type: "abandon", job: "f" }).jobs).toEqual([]);
  });
});

describe("떠나기", () => {
  it("본 값을 적고, 사건 하나와 함께 바다로 나간다", () => {
    const before = game({ arrivals: 3 });
    const g = act(before, { type: "depart", to: "p2" });
    expect(v(g).events).toHaveLength(1);
    expect(v(g).events[0].atMs).toBeGreaterThanOrEqual(3 * MIN - 1);
    expect(v(g).events[0].atMs).toBeLessThanOrEqual(7 * MIN + 1);
    expect(g.met).toEqual([v(g).events[0].id]);
    expect(g.memo.p1.n).toBe(3);
    for (const x of NEAR_GOODS) expect(g.memo.p1.sell[x]).toBe(sellPrice(before, "p1", x));
  });
  it("만난 사건은 최근 열두 개만 기억한다", () => {
    const g = act(game({ met: Array.from({ length: 12 }, (_, i) => String(i + 1)) }), { type: "depart", to: "p2" });
    expect(g.met).toHaveLength(12);
    expect(g.met.slice(0, 11)).toEqual(Array.from({ length: 11 }, (_, i) => String(i + 2)));
  });
  it("바다에서는 사고팔기, 수리, 출항이 안 된다", () => {
    const g = atSea({}, { money: 9999, hull: 3, goods: { salt: 1 } });
    const no: Action[] = [{ type: "buy", good: "salt", count: 1 }, { type: "sell", good: "salt", count: 1 }, { type: "repair" }, { type: "depart", to: "p3" }, { type: "supply", count: 1 }, { type: "sellSupply", count: 1 }, { type: "errand" }, { type: "enter" }];
    for (const a of no) expect(act(g, a), a.type).toBe(g);
  });
});

describe("들어가기", () => {
  it("항구 앞에서는 사건을 고를 수 있고, 들어가면 지나친 것이 된다", () => {
    expect(v(act(offPort(), { type: "choose", event: 0, choice: 1 })).events[0]).toMatchObject({ state: "done", choice: 1, outcome: 0 });
    const g = act(offPort(), { type: "enter" });
    expect(g.place).toEqual({ at: "port", port: "p2", bought: {}, errandTaken: false });
    expect(act(g, { type: "choose", event: 0, choice: 1 })).toBe(g);
    expect(g.log).toEqual([{ k: "voyage", from: "p1", to: "p2", events: [], n: 1, at: 1000 }]);
  });
  it("고른 사건이 일지에 남는다", () => {
    const g = act(offPort({ events: [event({ state: "done", choice: 0, outcome: 1 })] }), { type: "enter" });
    expect(g.log[0]).toMatchObject({ k: "voyage", events: [{ id: "h1", choice: 0, outcome: 1 } ]});
  });
  it("시세가 움직이고, 맡은 일이 끝나고, 부탁과 소문이 새로 생긴다", () => {
    const start = offPort({}, { jobs: [{ id: "j", text: "c1", kind: "carry", foe: null, from: "p1", to: "p2", good: null, count: 0, cells: 3, pay: 85, gift: null }] });
    start.market.p1.salt = { flow: 1, steps: 8 };
    const g = act(start, { type: "enter" });
    expect(g).toMatchObject({ arrivals: 1, money: 205, jobs: [] });
    expect(g.market.p1.salt?.steps).toBeCloseTo(6);
    expect(g.offers.p2).toHaveLength(2);
    expect(g.offers.p1).toEqual([]);
    expect(g.rumors).toHaveLength(1);
    expect(g.rumors[0]).toMatchObject({ from: "p2", left: 5, heard: false });
    expect(g.log.map((x) => x.k)).toEqual(["job", "voyage"]);
  });
  it("순풍은 들어가도 그대로다", () => expect(act(offPort({}, { tailwindMs: 7 * MIN }), { type: "enter" }).tailwindMs).toBe(7 * MIN));
});

describe("안개 앞", () => {
  const four = ["f1", "f2", "f3", "f4"];
  it("등급 2와 발견 넷이 모이면 한 번 알린다", () => {
    const g = act(game({ money: RULES.grade2Price, found: four }), { type: "upgrade" });
    expect(g.fog).toBe("new");
    expect(g.log.map((x) => x.k)).toEqual(["grade", "fog"]);
    const seen = act(g, { type: "fogSeen" });
    expect(seen.fog).toBe("seen");
    expect(act({ ...seen, goods: { oil: 1 } }, { type: "sell", good: "oil", count: 1 }).fog).toBe("seen");
  });
  it("바다에서 넷째를 찾아도 된다", () => {
    let g = atSea({ sailedMs: 6 * MIN, events: [event({ state: "open" })] }, { grade: 2, found: ["f1", "f2", "f3"] });
    for (let i = 0; i < 40 && g.found.length < 4; i++) g = act({ ...atSea({ sailedMs: 6 * MIN, events: [event({ state: "open" })] }, { grade: 2, found: ["f1", "f2", "f3"], rolls: i }) }, { type: "choose", event: 0, choice: 0 });
    expect(g.found).toHaveLength(4);
    expect(g.fog).toBe("new");
  });
  it("하나라도 모자라면 아니다", () => {
    expect(act(game({ money: RULES.grade2Price, found: ["f1", "f2", "f3"] }), { type: "upgrade" }).fog).toBe("no");
    expect(act(game({ found: four }), { type: "supply", count: 1 }).fog).toBe("no");
  });
});

it("새 게임에는 첫 항구의 부탁 둘과 소문이 있다", () => {
  const g = freshGame(21, [], ctx);
  if (g.place.at !== "port") throw new Error("정박이 아니다");
  expect(g.offers[g.place.port]).toHaveLength(2);
  expect(g.rumors).toHaveLength(1);
  expect(g).toEqual(freshGame(21, [], ctx));
  expect(g.revision).toBe(0);
});

/** 아무 행동이나 만든다. 되는 것도 안 되는 것도 섞인다. */
function anyAction(g: Game, r: () => number): Action {
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
  const ports = g.sea.ports.map((p) => p.id);
  const jobs = [...Object.values(g.offers).flat(), ...g.jobs].map((j) => j.id);
  const count = 1 + Math.floor(r() * 6);
  const here = g.place.at === "port" ? neighbors(g.sea, g.place.port) : ports;
  const options: Action[] = [
    { type: "depart", to: pick(here) }, { type: "enter" }, { type: "enter" }, { type: "choose", event: 0, choice: Math.floor(r() * 3) },
    { type: "buy", good: pick(goods), count }, { type: "sell", good: pick(goods), count }, { type: "supply", count }, { type: "hear" },
    { type: "accept", job: jobs.length > 0 ? pick(jobs) : "x" }, { type: "abandon", job: jobs.length > 0 ? pick(jobs) : "x" }, { type: "hand", job: jobs.length > 0 ? pick(jobs) : "x" },
    { type: "errand" }, { type: "repair" }, { type: "buyPart", part: pick(Object.keys(PARTS) as PartId[]) }, { type: "fitPart", part: pick(Object.keys(PARTS) as PartId[]) },
    { type: "upgrade" }, { type: "fogSeen" },
  ];
  return pick(options);
}

function wander(seed: number, steps: number, check?: (g: Game) => void): Game {
  const r = rng(seed);
  let g = freshGame(seed, [], ctx);
  for (let i = 0; i < steps; i++) {
    g = act(g, anyAction(g, r));
    if (r() < 0.5) g = addWork(g, [{ ms: Math.floor(r() * 6 * MIN), agents: ["A"] }]);
    check?.(g);
  }
  return g;
}

it("같은 씨앗과 같은 행동이면 결과가 같다", () => expect(wander(3, 200)).toEqual(wander(3, 200)));

it("아무 행동이나 해도 상태가 깨지지 않는다", () => {
  let trips = 0;
  for (let s = 0; s < 20; s++) {
    const g = wander(s, 3000, (x) => {
      if (usedCells(x) > capacity(x) || x.money < 0 || x.supply < 0 || x.hull < 1 || x.hull > 10) throw new Error(`씨앗 ${s}: 깨진 상태`);
      if (x.jobs.length > 3) throw new Error(`씨앗 ${s}: 부탁이 너무 많다`);
    });
    expect(gameSchema.parse(g)).toEqual(g);
    expect(g.log.length).toBeLessThanOrEqual(600);
    trips += g.arrivals;
    if (g.place.at === "sea") expect(typeof arrived(g)).toBe("boolean");
  }
  expect(trips).toBeGreaterThan(200);
});
