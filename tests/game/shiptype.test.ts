import { describe, expect, it } from "vitest";
import { applyAction } from "../../shared/game/act";
import { RULES, SHIPS } from "../../shared/game/rules";
import { buyShip, capacity, hurt, kitSum, speed, swapCost } from "../../shared/game/ship";
import type { Game, ShipId } from "../../shared/schema";
import { testCatalog as cat } from "../helpers/catalog";
import { atSea, fogGame, game } from "../helpers/game";

const ids = Object.keys(SHIPS) as ShipId[];
const at = (port: string, over: Partial<Game> = {}): Game => fogGame({ place: { at: "port", port, bought: {}, errandTaken: false }, ...over });

describe("배의 종류", () => {
  it("재주는 부품 넷의 합에 배의 것을 더한다", () => {
    for (const ship of ids) for (const key of ["speed", "cells", "guard", "iron", "chain", "grape", "far"] as const) {
      expect(kitSum(game({ ship }), key), `${ship} ${key}`).toBeCloseTo(SHIPS[ship][key]);
      expect(kitSum({ ship, parts: { ...game().parts, plate: "plate-iron", gun: "gun-chain" } }, key)).toBeCloseTo(SHIPS[ship][key] + { speed: -0.08, cells: 0, guard: 2, iron: 0, chain: 1, grape: 0, far: 0 }[key]);
    }
  });
  it("창고와 빠르기와 다치는 정도가 배를 따른다", () => {
    for (const ship of ids) {
      expect(capacity(game({ ship }))).toBe(RULES.baseCells + SHIPS[ship].cells);
      expect(speed(game({ ship }), false)).toBeCloseTo(1 + SHIPS[ship].speed);
    }
    expect(hurt(game({ ship: "plain" }), "l").hull).toBe(6);
    expect(hurt(game({ ship: "war" }), "l").hull).toBe(7);
  });
  it("빠르기는 큰 돛을 단 쾌속선에서도 speedMax를 넘지 않는다", () => {
    const fast = game({ ship: "swift", parts: { ...game().parts, sail: "sail-big" } });
    expect(speed(fast, false)).toBeCloseTo(Math.min(RULES.speedMax, 1 + 0.35 + SHIPS.swift.speed));
  });
});

describe("배 바꾸기", () => {
  it("쓰던 배를 반값에 넘긴 나머지를 낸다", () => {
    for (const from of ids) for (const to of ids) {
      if (from === to) continue;
      expect(swapCost(fogGame({ ship: from }), to), `${from}→${to}`).toBe(Math.max(0, SHIPS[to].price - Math.floor(SHIPS[from].price / 2)));
    }
  });
  it("돈을 내고 바꾸며 부품과 짐은 그대로다", () => {
    const g = at("q1", { money: 9_000, goods: { wax: 2 } });
    const n = buyShip(g, "trade");
    expect(n).toEqual({ ...g, ship: "trade", money: 9_000 - swapCost(g, "trade") });
    expect(g.ship).toBe("plain");
  });
  it("값이 딱 맞으면 되고 하나 모자라면 안 된다", () => {
    const cost = swapCost(fogGame(), "swift");
    expect(buyShip(at("q1", { money: cost }), "swift")).toMatchObject({ ship: "swift", money: 0 });
    const poor = at("q1", { money: cost - 1 });
    expect(buyShip(poor, "swift")).toBe(poor);
  });
  it("파는 항구가 아니거나, 지금 배거나, 등급 1이거나, 바다면 받은 그대로다", () => {
    const cases: [Game, ShipId][] = [
      [at("q1", { money: 9_000 }), "war"], [at("q3", { money: 9_000 }), "plain"], [at("p1", { money: 9_000 }), "trade"],
      [at("q1", { money: 9_000, grade: 1 }), "trade"], [atSea({}, { money: 9_000, grade: 2 }), "trade"],
    ];
    for (const [g, ship] of cases) expect(buyShip(g, ship)).toBe(g);
  });
  it("바꾼 뒤 짐이 넘치면 안 된다", () => {
    const g = at("q1", { money: 9_000, supply: 0, goods: { wax: RULES.baseCells } });
    expect(buyShip(g, "swift")).toBe(g);
    const fits = at("q1", { money: 9_000, supply: 0, goods: { wax: RULES.baseCells + SHIPS.swift.cells } });
    expect(buyShip(fits, "swift").ship).toBe("swift");
  });
  it("행동으로 바꾸면 일지에 남는다", () => {
    const g = at("q1", { money: 9_000, arrivals: 12 });
    const n = applyAction(g, { type: "buyShip", ship: "trade" }, g.revision, { cat, now: 5 });
    expect(n).toMatchObject({ ship: "trade", revision: g.revision + 1 });
    expect(n.log.at(-1)).toEqual({ k: "ship", ship: "trade", n: 12, at: 5 });
  });
});
