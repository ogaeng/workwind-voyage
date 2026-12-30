import { describe, expect, it } from "vitest";
import { CATALOG } from "../../shared/content/index";
import { applyAction, freshGame } from "../../shared/game/act";
import { buyPrice, sellPrice } from "../../shared/game/market";
import { makeView } from "../../shared/game/view";
import { viewSchema, type Game } from "../../shared/schema";
import { testCatalog } from "../helpers/catalog";
import { atSea, game } from "../helpers/game";

const view = (g: Game, cat = testCatalog) => makeView(g, { cat, blowing: false, codex: [], notices: [], problem: null });

// 시험용 바다: p1의 특산은 소금과 생선, 이웃은 p2(소금이 특산, 생선은 비싸게 팔림)와 p4(소금이 비싸게 팔림, 생선이 특산).
describe("첫 항해의 길잡이(lead)", () => {
  it("이웃에 가져가 가장 많이 남는 특산과 그 항구를 짚는다", () => {
    const g = game(), lead = view(g).lead!;
    const gain = (good: "salt" | "fish", to: string) => sellPrice(g, to, good) - buyPrice(g, "p1", good);
    expect(gain("salt", "p2")).toBeLessThanOrEqual(0); // 옆 항구도 특산이면 손해다
    expect(gain(lead.good as "salt" | "fish", lead.to)).toBe(Math.max(gain("salt", "p2"), gain("salt", "p4"), gain("fish", "p2"), gain("fish", "p4")));
    expect(gain(lead.good as "salt" | "fish", lead.to)).toBeGreaterThan(0);
    expect(viewSchema.parse(view(g)).lead).toEqual(lead);
  });
  it("뱃길로 이어지지 않은 항구는 짚지 않는다", () => {
    const g = game({ sea: { ...game().sea, routes: [["p1", "p2"], ["p2", "p3"], ["p3", "p4"]] } });
    expect(view(g).lead).toEqual({ good: "fish", to: "p2" });
  });
  it("남는 것이 없으면 없다", () => {
    const base = game(), sea = { ...base.sea, ports: base.sea.ports.map((p) => (p.id === "p1" ? p : { ...p, specials: ["salt", "fish"] as typeof p.specials, wants: ["tea", "oil", "rope"] as typeof p.wants })) };
    expect(view(game({ sea })).lead).toBeNull();
  });
  it("하나 살 돈이나 빈 칸이 없으면 없다", () => {
    expect(view(game({ money: 0 })).lead).toBeNull();
    expect(view(game({ supply: 12 })).lead).toBeNull();
  });
  it("권한 것을 사고 나면 실은 물건과 팔 항구가 그대로 남는다. 창고가 차거나 돈이 없어도 그렇다", () => {
    const before = view(game()).lead!;
    expect(view(game({ goods: { [before.good]: 10 }, money: 0 })).lead).toEqual(before);
    for (let seed = 1; seed <= 200; seed++) {
      const ctx = { cat: CATALOG, now: 0 }, g = freshGame(seed, [], ctx), lead = view(g, CATALOG).lead!;
      expect(view(applyAction(g, { type: "buy", good: lead.good, count: 1 }, g.revision, ctx), CATALOG).lead, `씨앗 ${seed}`).toEqual(lead);
    }
  });
  it("구해 오기 의뢰에 쓸 것은 팔 짐으로 세지 않는다", () => {
    const need = { id: "j", text: "g1", kind: "fetch", from: "p1", to: "p1", foe: null, good: "salt", count: 2, cells: 0, pay: 90, gift: null } as const;
    expect(view(game({ goods: { salt: 2, fish: 1 }, jobs: [need] })).lead).toEqual({ good: "fish", to: "p2" });
  });
  it("산 값보다 비싸게 팔 이웃이 없으면, 여기서 되파는 것보다 나아도 짚지 않는다", () => {
    let thin = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const ctx = { cat: CATALOG, now: 0 }, g = freshGame(seed, [], ctx), port = view(g, CATALOG).port!;
      for (const { good, buy } of port.goods.filter((x) => x.buyTotals.length > 0)) {
        const h = applyAction(g, { type: "buy", good, count: 1 }, g.revision, ctx), lead = view(h, CATALOG).lead;
        const best = Math.max(...view(h, CATALOG).port!.departs.map((d) => sellPrice(h, d.to, good)));
        expect(lead !== null, `씨앗 ${seed} ${good}`).toBe(best > buy);
        if (best <= buy && best > sellPrice(h, port.id, good)) thin++;
      }
    }
    expect(thin).toBeGreaterThan(0); // 그런 경우가 정말 있다
  });
  it("실은 것을 여기보다 비싸게 팔 이웃이 없으면 없다", () => {
    const base = game(), sea = { ...base.sea, ports: base.sea.ports.map((p) => (p.id === "p1" ? { ...p, specials: ["rope", "oil"] as typeof p.specials, wants: ["salt", "fish", "tea"] as typeof p.wants } : p)) };
    expect(view(game({ sea, goods: { salt: 1 } })).lead).toBeNull();
  });
  it("짐·손님 의뢰나 심부름을 맡았으면, 그 항구에서도 남을 때 그쪽을 짚는다", () => {
    const free = view(game()).lead!;
    const other = free.to === "p2" ? "p4" : "p2";
    const ride = { id: "j", text: "g1", kind: "ride", from: "p1", to: other, foe: null, good: null, count: 0, cells: 1, pay: 80, gift: null } as const;
    const g = game({ jobs: [ride] }), lead = view(g).lead!;
    expect(lead.to).toBe(other);
    expect(sellPrice(g, other, lead.good) - buyPrice(g, "p1", lead.good)).toBeGreaterThan(0);
    expect(view(game({ errand: { ...ride, kind: "errand", text: "errand", pay: 45 } })).lead!.to).toBe(other); // 심부름도 갈 곳이 정해진다
    let moved = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const ctx = { cat: CATALOG, now: 0 }, g0 = freshGame(seed, [], ctx);
      if (g0.place.at !== "port") continue;
      for (const job of (g0.offers[g0.place.port] ?? []).filter((j) => j.kind === "carry" || j.kind === "ride")) {
        const g1 = applyAction(g0, { type: "accept", job: job.id }, g0.revision, ctx), l = view(g1, CATALOG).lead;
        if (l === null) continue;
        const at = g0.place.port;
        const gainAt = (to: string) => Math.max(...g1.sea.ports.find((p) => p.id === at)!.specials.map((x) => sellPrice(g1, to, x) - buyPrice(g1, at, x)));
        const near = view(g1, CATALOG).port!.departs.map((d) => d.to);
        if (!near.includes(job.to) || gainAt(job.to) <= 0) continue;
        expect(l.to, `씨앗 ${seed} ${job.id}`).toBe(job.to);
        if (view(g0, CATALOG).lead!.to !== job.to) moved++;
      }
    }
    expect(moved).toBeGreaterThan(0); // 의뢰 때문에 짚는 곳이 정말 바뀐다
  });
  it("첫 정박이 지나면 없다", () => {
    expect(view(game({ arrivals: 1 })).lead).toBeNull();
    expect(view(atSea()).lead).toBeNull();
  });
  it("진짜 바다 200개에서도 짚은 대로 하면 늘 남는다", () => {
    for (let seed = 1; seed <= 200; seed++) {
      const g = freshGame(seed, [], { cat: CATALOG, now: 0 }), lead = view(g, CATALOG).lead;
      if (g.place.at !== "port") throw new Error("정박 중이어야 한다");
      expect(lead, `씨앗 ${seed}`).not.toBeNull();
      expect(sellPrice(g, lead!.to, lead!.good) - buyPrice(g, g.place.port, lead!.good), `씨앗 ${seed}`).toBeGreaterThan(0);
    }
  });
});
