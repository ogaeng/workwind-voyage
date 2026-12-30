import { describe, expect, it } from "vitest";
import { applyAction } from "../../shared/game/act";
import { invest, investAt, takeShare } from "../../shared/game/invest";
import { sellPrice, sellTotals, trade } from "../../shared/game/market";
import { rng } from "../../shared/game/rng";
import { FAR_GOODS, FOG_GOODS, NEAR_GOODS, PARTS, RULES } from "../../shared/game/rules";
import { gameSchema, type Action, type Game, type GoodId, type PartId } from "../../shared/schema";
import { atFar, farCatalog as cat, farGame, farSea } from "../helpers/far";
import { fogGame, seq } from "../helpers/game";
import { atOff } from "../helpers/off";

const I = RULES.invest, warm = { blue: 40, lamp: 40, red: 40 };
const at = (port: string, over: Partial<Game> = {}): Game => atFar(port, { rep: warm, ...over });
const port = (g: Game, id: string) => g.sea.ports.find((p) => p.id === id)!;
const act = (g: Game, a: Action, now = 9): Game => applyAction(g, a, g.revision, { cat, now });
/** 그 항구에 막 닿은 상태. */
const near = (to: string, over: Partial<Game> = {}): Game => farGame({ rep: warm, place: { at: "sea", voyage: { from: to === "z1" ? "z2" : "z1", to, lengthMs: 1, sailedMs: 1, short: false, fight: null, events: [] } }, ...over });

describe("투자할 수 있나", () => {
  it("등급 3이면 단계와 다음 값과 주인과 친한지를 말한다", () => {
    expect(investAt(farGame(), "z1")).toEqual({ step: 0, price: I.price[0], warm: false });
    expect(investAt(farGame({ rep: { blue: 0, lamp: RULES.rep.at.warm, red: 0 }, invested: { z1: 1 } }), "z1")).toEqual({ step: 1, price: I.price[1], warm: true });
    expect(investAt(farGame({ rep: { blue: 90, lamp: 0, red: 0 }, invested: { p1: 3 } }), "p1")).toEqual({ step: 3, price: null, warm: true });
    expect(investAt(farGame({ grade: 2 }), "z1")).toBeNull(); expect(investAt(farGame(), "없는 곳")).toBeNull();
  });
  it("지도 밖의 항구는 투자를 받지 않는다", () => {
    const g = atOff("starnet", { rep: warm });
    expect(investAt(g, "starnet")).toBeNull(); expect(investAt(g, "dewfall")).toBeNull(); expect(invest(g, 1, seq(0))).toBe(g); expect(investAt(g, "z1")).not.toBeNull();
  });
  it("정박한 항구에만, 친할 때만, 돈이 될 때만, 세 번까지", () => {
    for (const g of [at("z1", { rep: { blue: 90, lamp: 19, red: 90 } }), at("z1", { money: I.price[0] - 1 }), at("z1", { invested: { z1: 3 } }), at("z1", { grade: 2 }), farSea("v1", {}, { rep: warm })]) expect(invest(g, 1, seq(0))).toBe(g);
  });
});

describe("첫 단계: 찾는 물건 하나 더", () => {
  it("투자 뒤에도 이번 정박의 실제 매입 단가로 되팔기를 제한한다", () => {
    const g = at("p1", { money: 50000, goods: { glass: 1 } });
    const one = trade(g, "buy", "glass", 1), two = trade(one, "buy", "glass", 1);
    expect(two.goods.glass).toBe(3);
    const raised = gameSchema.parse(invest(two, 7, seq(0)));
    expect(port(raised, "p1").wants).toContain("glass");
    const cap = (cost: number) => Math.floor(cost * RULES.sellCap);
    const last = cap(one.money - two.money), first = cap(g.money - one.money);
    expect(sellPrice(raised, "p1", "glass")).toBe(last);
    expect(sellTotals(raised, "glass", 2)).toEqual([last, last + first]);
    const partial = gameSchema.parse(trade(raised, "sell", "glass", 1));
    expect(sellPrice(partial, "p1", "glass")).toBe(first);
    const left = trade(partial, "sell", "glass", 1);
    expect(left.money - raised.money).toBe(last + first);
    expect(sellPrice(left, "p1", "glass")).toBeGreaterThan(last);
    expect(trade(raised, "sell", "glass", 2)).toEqual(left);
  });
  it("특산도 찾는 물건도 아닌 것 하나를 찾는다. 값과 시세가 생긴다", () => {
    const pools: Record<string, readonly GoodId[]> = { p1: [...NEAR_GOODS, ...FOG_GOODS], q1: [...FOG_GOODS, ...FAR_GOODS], z1: [...FOG_GOODS, ...FAR_GOODS] };
    for (const id of Object.keys(pools)) {
      const seen = new Set<GoodId>(), g = at(id), old = port(g, id), pool = pools[id].filter((x) => !old.specials.includes(x) && !old.wants.includes(x));
      for (let s = 0; s < 200; s += 1) {
        const n = invest(g, 7, rng(s)), p = port(n, id), good = p.wants.at(-1)!;
        expect([n.money, n.invested, n.log.at(-1)]).toEqual([g.money - I.price[0], { [id]: 1 }, { k: "invest", port: id, step: 1, n: g.arrivals, at: 7 }]);
        expect(p.wants).toEqual([...old.wants, good]); expect(pool).toContain(good);
        expect(p.deals).toEqual(old.deals.includes(good) ? old.deals : [...old.deals, good]); expect(n.market[id][good]).toEqual({ flow: 1, steps: 0 });
        expect({ ...p, wants: old.wants, deals: old.deals }).toEqual(old); expect(n.sea.ports.filter((x) => x.id !== id)).toEqual(g.sea.ports.filter((x) => x.id !== id));
        if (s < 10) expect(gameSchema.parse(n)).toEqual(n);
        seen.add(good);
      }
      expect([...seen].sort(), id).toEqual([...pool].sort());
    }
  });
  it("새로 찾는 물건을 그 자리에서 팔 수 있다", () => {
    const n = invest(at("p1"), 7, seq(0.99)), good = port(n, "p1").wants.at(-1)!, loaded = { ...n, goods: { [good]: 1 } };
    expect(trade(loaded, "sell", good, 1).money).toBeGreaterThan(loaded.money);
  });
  it("이미 있던 시세는 그대로 둔다", () => {
    const g = at("z1"); g.market.z1 = Object.fromEntries(Object.keys(g.market.z1).map((k) => [k, { flow: 1.1, steps: 3 }]));
    expect(invest(g, 7, seq(0)).market).toEqual(g.market);
  });
});

describe("둘째 단계: 부품 하나와 소문 하나 더", () => {
  it("그 조선소에 없던 상점 부품이 하나 는다. 안 가진 것이 먼저다", () => {
    const g = at("z1", { invested: { z1: 1 } }), old = port(g, "z1").yard, shop = (Object.keys(PARTS) as PartId[]).filter((id) => PARTS[id].shop), seen = new Set<PartId>();
    for (let s = 0; s < 200; s += 1) { const n = invest(g, 7, rng(s)), yard = port(n, "z1").yard; expect(yard.slice(0, 3)).toEqual(old); expect(yard).toHaveLength(4); expect([n.money, n.invested.z1]).toEqual([g.money - I.price[1], 2]); seen.add(yard[3]); }
    expect([...seen].sort()).toEqual(shop.filter((id) => !old.includes(id)).sort());
    const left = "gun-chain", all = at("z1", { invested: { z1: 1 }, parts: { ...g.parts, owned: [...g.parts.owned, ...shop.filter((id) => id !== left)] } });
    for (let s = 0; s < 20; s += 1) expect(port(invest(all, 7, rng(s)), "z1").yard[3]).toBe(left);
    expect(gameSchema.parse(invest(g, 7, rng(1))).sea).toEqual(invest(g, 7, rng(1)).sea);
  });
  it("들를 때마다 소문이 하나 더 는다", () => {
    const count = (step?: 1 | 2 | 3) => Array.from({ length: 60 }, (_, seed) => act(near("z1", { seed, invested: step ? { z1: step } : {} }), { type: "enter" }).rumors.length).reduce((a, b) => a + b, 0) / 60;
    expect([count(), count(1)]).toEqual([1, 1]); expect(count(2)).toBeGreaterThan(1.9); expect(count(3)).toBeGreaterThan(1.9);
  });
});

describe("셋째 단계: 들를 때마다 몫", () => {
  it("해역마다 정해진 돈을 받고, 이번 정박에 받은 것으로 적힌다", () => {
    for (const [id, pay] of [["p1", I.share.near], ["q1", I.share.fog], ["z1", I.share.far]] as const) {
      const g = at(id, { invested: { [id]: 3 }, money: 10 }), n = takeShare(g);
      expect(n).toEqual({ ...g, money: 10 + pay, place: { ...g.place, share: pay } });
      const cold = at(id, { invested: { [id]: 2, z4: 3 } }); expect(takeShare(cold)).toBe(cold);
    }
    const sea = farSea("v1", {}, { invested: { z2: 3 } }); expect(takeShare(sea)).toBe(sea);
  });
  it("값을 다 치르면 단계가 셋이고, 다음 입항부터 받는다", () => {
    const g = invest(at("z1", { invested: { z1: 2 } }), 7, seq(0)); expect([g.money, g.invested.z1]).toEqual([20_000 - I.price[2], 3]); expect(g.place).not.toHaveProperty("share");
    const n = act(near("z1", { invested: { z1: 3 }, money: 0 }), { type: "enter" }); expect(n.money).toBe(I.share.far); expect(n.place).toMatchObject({ at: "port", share: I.share.far });
    expect(act(near("z1", { invested: { z2: 3 }, money: 0 }), { type: "enter" }).money).toBe(0);
    expect(act(near("z1", { invested: { z1: 3 }, money: 0, rep: { blue: 0, lamp: -90, red: 0 } }), { type: "enter" }).money).toBe(I.share.far); // 사이가 틀어져도 몫은 준다
  });
  it("행동으로 이어져 있다", () => { const g = at("z1"), n = act(g, { type: "invest" }); expect([n.revision, n.invested.z1]).toEqual([g.revision + 1, 1]); const no = fogGame(); expect(act(no, { type: "invest" })).toBe(no); });
});
