import { describe, expect, it } from "vitest";
import { addRumor, buyPrice, buyTotals, moveMarket, sellPrice, sellTotals, trade } from "../../shared/game/market";
import { rng } from "../../shared/game/rng";
import { NEAR_GOODS, RULES } from "../../shared/game/rules";
import type { Game, GoodId, Rumor } from "../../shared/schema";
import { testCatalog as cat } from "../helpers/catalog";
import { atSea, game, seq } from "../helpers/game";

const goods: readonly GoodId[] = NEAR_GOODS;
const withSteps = (steps: number): Game => {
  const g = game();
  for (const p of Object.keys(g.market)) for (const x of goods) g.market[p][x] = { flow: 1, steps };
  return g;
};
const rumor = (over: Partial<Rumor> = {}): Rumor =>
  ({ id: "r", from: "p1", port: "p2", good: "rope", dir: "up", real: true, left: 5, teller: "t1", heard: false, ...over });

describe("값", () => {
  it("보통, 특산, 찾는 물건", () => {
    const g = game();
    expect([buyPrice(g, "p1", "glass"), sellPrice(g, "p1", "glass")]).toEqual([52, 48]);
    expect([buyPrice(g, "p2", "glass"), sellPrice(g, "p2", "glass")]).toEqual([34, 31]);
    expect([buyPrice(g, "p3", "glass"), sellPrice(g, "p3", "glass")]).toEqual([75, 70]);
  });
  it("흐름을 곱한다", () => {
    const g = game();
    g.market.p1.glass = { flow: 1.1, steps: 0 };
    expect([buyPrice(g, "p1", "glass"), sellPrice(g, "p1", "glass")]).toEqual([57, 53]);
  });
  it("참인 소문만 값을 움직인다. 들었는지는 상관없다", () => {
    const at = (r: Partial<Rumor>) => buyPrice(game({ rumors: [rumor(r)] }), "p2", "rope");
    expect(at({ real: false })).toBe(37);
    expect(at({ dir: "up" })).toBe(50);
    expect(at({ dir: "down" })).toBe(28);
    expect(at({ port: "p3" })).toBe(37);
  });
});

describe("사고팔기", () => {
  it("하나마다 값이 오르고 합이 맞는다", () => {
    const g = game({ money: 1000 });
    const totals = buyTotals(g, "glass", 3);
    // 50 → 52 → 54.08에 1.025를 곱해 올림
    expect(totals).toEqual([52, 106, 162]);
    const after = trade(g, "buy", "glass", 2);
    expect(after.money).toBe(1000 - totals[1]);
    expect(after.goods).toEqual({ glass: 2 });
    expect(after.market.p1.glass?.steps).toBe(2);
    expect(after.place).toMatchObject({ bought: { glass: 2 } });
    expect(g).toEqual(game({ money: 1000 }));
  });
  it("이번에 사서 오른 값에는 팔 수 없다", () => {
    const g = trade(game({ money: 1000 }), "buy", "glass", 5);
    expect(sellPrice(g, "p1", "glass")).toBe(48);
    expect(sellTotals(g, "glass", 2)).toEqual([48, 96]);
    const after = trade(g, "sell", "glass", 2);
    expect(after.money).toBe(g.money + 96);
    expect(after.market.p1.glass?.steps).toBe(3);
    expect(after.goods).toEqual({ glass: 3 });
  });
  it("돈이나 짐이 모자라거나 바다에 있으면 그대로다", () => {
    const g = game({ money: 105 });
    expect(trade(g, "buy", "glass", 2)).toBe(g);
    expect(trade(g, "sell", "glass", 1)).toBe(g);
    const s = atSea({}, { money: 1000, goods: { glass: 3 } });
    expect(trade(s, "buy", "glass", 1)).toBe(s);
    expect(trade(s, "sell", "glass", 1)).toBe(s);
    expect(buyTotals(s, "glass", 3)).toEqual([]);
  });
  it("다 팔면 0이다", () => {
    const g = trade(game({ goods: { rope: 2 } }), "sell", "rope", 2);
    expect(g.goods.rope ?? 0).toBe(0);
  });
  it("한 번 정박한 동안 사고팔아서는 이익이 없다", () => {
    for (let s = 0; s < 500; s++) {
      const r = rng(s);
      const start = game({ money: 5000, goods: { salt: 6, glass: 6, oil: 6 } });
      for (const x of goods) start.market.p1[x] = { flow: 0.85 + r() * 0.3, steps: Math.floor(r() * 20) - 10 };
      let g = start;
      for (let i = 0; i < 40; i++) {
        const good = goods[Math.floor(r() * goods.length)];
        g = trade(g, r() < 0.5 ? "buy" : "sell", good, 1 + Math.floor(r() * 8));
      }
      const diff = (x: GoodId): number => (g.goods[x] ?? 0) - (start.goods[x] ?? 0);
      // 돈이 모자라 되돌리지 못하는 일이 없게 남는 것을 먼저 판다.
      for (const x of goods) if (diff(x) > 0) g = trade(g, "sell", x, diff(x));
      for (const x of goods) if (diff(x) < 0) g = trade(g, "buy", x, -diff(x));
      for (const x of goods) expect(diff(x)).toBe(0);
      expect(g.money, `씨앗 ${s}`).toBeLessThanOrEqual(start.money);
    }
  });
  it("파는 값은 언제나 사는 값의 97%를 넘지 않는다", () => {
    for (let s = 0; s < 300; s++) {
      const r = rng(s);
      const g = game();
      for (const x of goods) g.market.p1[x] = { flow: 0.85 + r() * 0.3, steps: r() * 30 - 15 };
      for (const x of goods) expect(sellPrice(g, "p1", x)).toBeLessThanOrEqual(buyPrice(g, "p1", x) * RULES.sellCap);
    }
  });
});

describe("항구에 들어갈 때", () => {
  it("다른 항구에서 움직인 값만 4분의 1 돌아온다", () => {
    const g = moveMarket(withSteps(8), "p2", () => 0.5);
    expect(g.market.p1.salt?.steps).toBeCloseTo(6);
    expect(g.market.p3.oil?.steps).toBeCloseTo(6);
    expect(g.market.p2.salt?.steps).toBe(8);
    expect(moveMarket(withSteps(-4), "p2", () => 0.5).market.p1.salt?.steps).toBeCloseTo(-3);
  });
  it("흐름은 1로 끌리며 조금씩 움직이고 범위를 넘지 않는다", () => {
    const g = game();
    g.market.p1.salt = { flow: 1.1, steps: 0 };
    expect(moveMarket(g, "p2", () => 0.5).market.p1.salt?.flow).toBeCloseTo(1.08);
    expect(moveMarket(g, "p2", () => 0).market.p1.salt?.flow).toBeCloseTo(1.03);
    let up = g;
    for (let i = 0; i < 50; i++) up = moveMarket(up, "p2", () => 0.9999);
    for (const p of Object.keys(up.market)) for (const x of goods) {
      const f = up.market[p][x]?.flow ?? 0;
      expect(f).toBeGreaterThan(1);
      expect(f).toBeLessThanOrEqual(RULES.flow.max);
    }
  });
  it("소문은 다섯 번 들어가면 사라진다", () => {
    let g = game({ rumors: [rumor()] });
    for (let i = 4; i > 0; i--) {
      g = moveMarket(g, "p1", () => 0.5);
      expect(g.rumors[0].left).toBe(i);
    }
    expect(moveMarket(g, "p1", () => 0.5).rumors).toEqual([]);
  });
});

describe("소문 만들기", () => {
  it("다른 항구의 물건을 가리키고 아직 듣지 않은 것이다", () => {
    for (let s = 0; s < 300; s++) {
      const g = addRumor(game(), "p1", cat, rng(s));
      expect(g.rumors).toHaveLength(1);
      const x = g.rumors[0];
      expect(x).toMatchObject({ from: "p1", left: 5, heard: false });
      expect(["p2", "p3", "p4"]).toContain(x.port);
    }
  });
  it("거짓일 확률은 전한 사람을 따른다", () => {
    const n: Record<string, [number, number]> = { t1: [0, 0], t2: [0, 0], t3: [0, 0] };
    for (let s = 0; s < 6000; s++) {
      const x = addRumor(game(), "p1", cat, rng(s)).rumors[0];
      n[x.teller][0] += 1;
      if (!x.real) n[x.teller][1] += 1;
    }
    expect(n.t1[1]).toBe(0);
    expect(n.t2[1] / n.t2[0]).toBeCloseTo(0.2, 1);
    expect(n.t3[1] / n.t3[0]).toBeCloseTo(0.4, 1);
  });
  it("ID가 겹치지 않고, 같은 물건에 참인 소문이 겹치지 않는다", () => {
    for (let s = 0; s < 100; s++) {
      const r = rng(s);
      let g = game();
      for (let i = 0; i < 6; i++) g = addRumor({ ...g, arrivals: i }, "p1", cat, r);
      expect(new Set(g.rumors.map((x) => x.id)).size).toBe(g.rumors.length);
      const real = g.rumors.filter((x) => x.real).map((x) => x.port + x.good);
      expect(new Set(real).size).toBe(real.length);
    }
  });
  it("인자를 고치지 않는다", () => {
    const g = game();
    addRumor(g, "p1", cat, seq(0.3));
    moveMarket(g, "p2", seq(0.3));
    expect(g).toEqual(game());
  });
});

describe("샀다가 되팔기", () => {
  it("단가 없는 옛 물량에 새 매입가를 적용하지 않는다", () => {
    const old = game({ money: 5000, goods: { glass: 2 },
      place: { at: "port", port: "p1", bought: { glass: 2 }, errandTaken: false } });
    const bought = trade(old, "buy", "glass", 1);
    const sold = trade(bought, "sell", "glass", 1);
    expect(sellTotals(sold, "glass", 2)).toEqual(sellTotals(old, "glass", 2));
    expect(sold.place).toEqual(old.place);
  });
  const go = (g: Game, kind: "buy" | "sell", good: GoodId, n: number) => trade(g, kind, good, n);
  it("되팔고 나면 실어 온 짐의 값은 그대로다", () => {
    const g = game({ money: 5_000, goods: { tea: 5 } });
    const back = go(go(g, "buy", "tea", 5), "sell", "tea", 5);
    expect(back.money).toBeLessThan(g.money);
    expect(sellTotals(back, "tea", 5)).toEqual(sellTotals(g, "tea", 5));
    expect({ ...back, money: 0 }).toEqual({ ...g, money: 0 });
  });
  it("한 번에 팔 때와 나눠 팔 때가 같다", () => {
    const g = go(game({ money: 5_000, goods: { tea: 3 } }), "buy", "tea", 4);
    let one = g;
    for (let i = 0; i < 7; i++) one = go(one, "sell", "tea", 1);
    expect(one).toEqual(go(g, "sell", "tea", 7));
    expect(one.money - g.money).toBe(sellTotals(g, "tea", 7)[6]);
  });
  it("한 항구에서 아무리 사고팔아도 공짜로 벌지 못한다", () => {
    for (let seed = 1; seed <= 200; seed++) {
      const r = rng(seed);
      const start = game({ money: 3_000, goods: { tea: 4, salt: 4 } });
      let g = start;
      for (let i = 0; i < 60; i++) {
        g = go(g, r() < 0.5 ? "buy" : "sell", r() < 0.5 ? "tea" : "salt", 1 + Math.floor(r() * 4));
        if (g.goods.tea === 4 && g.goods.salt === 4) expect(g.money, `씨앗 ${seed}`).toBeLessThanOrEqual(start.money);
      }
    }
  });
});
