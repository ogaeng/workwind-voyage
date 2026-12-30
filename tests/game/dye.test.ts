import { describe, expect, it } from "vitest";
import { CATALOG as cat } from "../../shared/content";
import { DYE_TEXT } from "../../shared/content/things";
import { applyAction, freshGame } from "../../shared/game/act";
import { buyDye, dyePrice, wearDye } from "../../shared/game/dye";
import { RULES } from "../../shared/game/rules";
import { capacity, speed } from "../../shared/game/ship";
import { makeView } from "../../shared/game/view";
import type { Game } from "../../shared/schema";

const at = (port: string, o: Partial<Game> = {}): Game => ({ ...freshGame(7, [], { cat, now: 0 }), grade: 2, money: 20_000, place: { at: "port", port, bought: {}, errandTaken: false }, ...o });

describe("돛 물감", () => {
  it("항구마다 하나씩 있고, 먼 해역일수록 비싸다. 큰 배를 사기 전에는 팔지 않는다", () => {
    const g = at("tea"), prices = (["near", "fog", "far"] as const).map((region) => g.sea.ports.filter((p) => p.region === region).map((p) => dyePrice(g, p.id)));
    expect(prices.map((x) => [x.length, new Set(x).size])).toEqual([[4, 1], [4, 1], [4, 1]]);
    expect(prices[0][0]).toBeLessThan(prices[1][0]!); expect(prices[1][0]).toBeLessThan(prices[2][0]!);
    expect(dyePrice(at("tea", { grade: 1 }), "tea")).toBeNull(); expect(dyePrice(g, "nowhere")).toBeNull();
  });
  it("사면 값을 내고 바로 칠한다. 빠르기도 창고도 그대로다", () => {
    const g = at("tea"), n = applyAction(g, { type: "buyDye" }, g.revision, { cat, now: 5 });
    expect(n).toMatchObject({ money: 20_000 - RULES.dye.near, dyes: { on: "tea", owned: ["tea"] } });
    expect([capacity(n), speed(n, false)]).toEqual([capacity(g), speed(g, false)]);
    expect(n.log.at(-1)).toEqual({ k: "dye", dye: "tea", n: g.arrivals, at: 5 });
    expect(dyePrice(n, "tea")).toBeNull(); expect(buyDye(n)).toBe(n);
  });
  it("돈이 모자라거나, 작은 배거나, 바다 위면 아무 일도 없다", () => {
    const poor = at("tea", { money: RULES.dye.near - 1 }), small = at("tea", { grade: 1 });
    for (const g of [poor, small]) expect(buyDye(g)).toBe(g);
    const sea = { ...at("tea"), place: { at: "sea" } } as unknown as Game;
    expect(buyDye(sea)).toBe(sea); expect(wearDye({ ...sea, dyes: { on: "tea", owned: ["tea"] } }, null).dyes.on).toBe("tea");
  });
  it("가진 물감은 어느 항구에서나 거저 다시 칠하고, 처음 돛으로도 돌아간다", () => {
    const g = at("lamp", { dyes: { on: "tea", owned: ["salt", "tea"] } });
    expect(wearDye(g, "salt")).toMatchObject({ money: g.money, dyes: { on: "salt", owned: ["salt", "tea"] } });
    expect(wearDye(g, null).dyes).toEqual({ on: null, owned: ["salt", "tea"] });
    expect(wearDye(g, "lamp")).toBe(g); expect(wearDye(g, "tea")).toBe(g);
  });
  it("화면에는 이 항구에서 살 수 있을 때만 값이 간다", () => {
    const see = (g: Game) => makeView(g, { cat, blowing: false, codex: [], notices: [], problem: null });
    expect(see(at("cloud")).port?.dye).toBe(RULES.dye.far);
    const v = see(at("cloud", { dyes: { on: null, owned: ["cloud"] } })); expect([v.port?.dye, v.dyes]).toEqual([null, { on: null, owned: ["cloud"] }]);
  });
  it("이름과 말이 항구마다 있고 이름은 겹치지 않는다", () => {
    const ids = cat.ports.map((p) => p.id); expect(Object.keys(DYE_TEXT).sort()).toEqual([...ids].sort());
    expect(new Set(Object.values(DYE_TEXT).map((d) => d.name)).size).toBe(ids.length);
    for (const d of Object.values(DYE_TEXT)) { expect(d.name.length, d.name).toBeLessThanOrEqual(7); expect(d.line.length, d.line).toBeLessThanOrEqual(40); }
  });
});
