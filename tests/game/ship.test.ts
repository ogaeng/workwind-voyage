import { RULES } from "../../shared/game/rules";
import { describe, expect, it } from "vitest";
import { buyPart, buySupply, capacity, fitPart, hurt, repair, repairCost, speed, upgrade, usedCells } from "../../shared/game/ship";
import type { Game, Job, PartId } from "../../shared/schema";
import { atSea, game } from "../helpers/game";

const parts = (sail: PartId, hold: PartId = "hold-plain", ...more: PartId[]): Game["parts"] =>
  ({ sail, hold, plate: "plate-plain", gun: "gun-plain", owned: [...new Set<PartId>(["sail-plain", "hold-plain", sail, hold, ...more])] });
const job = (over: Partial<Job> = {}): Job =>
  ({ id: "j", text: "c1", kind: "carry", foe: null, from: "p1", to: "p2", good: null, count: 0, cells: 3, pay: 85, gift: null, ...over });

describe("창고", () => {
  it("부품에 따라 칸이 달라진다", () => {
    expect(capacity(game())).toBe(12);
    expect(capacity(game({ parts: parts("sail-big") }))).toBe(10);
    expect(capacity(game({ parts: parts("sail-plain", "hold-wide") }))).toBe(21);
    expect(capacity(game({ parts: parts("sail-big", "hold-wide") }))).toBe(19);
  });
  it("짐, 보급, 맡은 일을 함께 센다", () => {
    expect(usedCells(game({ goods: { salt: 3, oil: 1 }, supply: 2, jobs: [job()], errand: job({ kind: "errand", cells: 4 }) }))).toBe(13);
  });
});

describe("빠르기", () => {
  it("부품, 선체, 보급", () => {
    expect(speed(game(), false)).toBeCloseTo(1);
    expect(speed(game({ parts: parts("sail-big") }), false)).toBeCloseTo(1.35);
    expect(speed(game({ parts: parts("sail-big") }), true)).toBeCloseTo(0.945);
    expect(speed(game({ parts: parts("sail-big"), hull: 4 }), true)).toBeCloseTo(0.80325);
    expect(speed(game({ hull: 5 }), false)).toBeCloseTo(1);
    expect(speed(game({ parts: parts("sail-plain", "hold-wide") }), false)).toBeCloseTo(0.88);
  });
});

describe("보급", () => {
  it("한 칸에 5원", () => expect(buySupply(game(), 3)).toMatchObject({ supply: 5, money: 105 }));
  it("칸이나 돈이 모자라거나 바다면 그대로다", () => {
    const full = game({ goods: { salt: 9 } });
    expect(buySupply(full, 2)).toBe(full);
    expect(buySupply(full, 1).supply).toBe(3);
    const poor = game({ money: 9 });
    expect(buySupply(poor, 2)).toBe(poor);
    const s = atSea();
    expect(buySupply(s, 1)).toBe(s);
  });
});

describe("선체", () => {
  it("돈이 되는 만큼 고치고, 그래도 절반 아래면 절반까지 거저", () => {
    expect(repair(game({ hull: 2, money: 8 }))).toMatchObject({ hull: 5, money: 0 });
    expect(repair(game({ hull: 9, money: 100 }))).toMatchObject({ hull: 10, money: 92 });
    expect(repair(game({ hull: 3, money: 1000 }))).toMatchObject({ hull: 10, money: 944 });
    expect(repair(game({ hull: 6, money: 20 }))).toMatchObject({ hull: 8, money: 4 });
    expect(repair(game({ hull: 1, money: 3 }))).toMatchObject({ hull: 5, money: 3 });
  });
  it("다 고친 값과, 고칠 것이 없거나 돈이 없을 때", () => {
    expect([repairCost(game({ hull: 7 })), repairCost(game())]).toEqual([24, 0]);
    const whole = game();
    expect(repair(whole)).toBe(whole);
    const poor = game({ hull: 6, money: 5 });
    expect(repair(poor)).toBe(poor);
    const s = atSea({}, { hull: 3 });
    expect(repair(s)).toBe(s);
  });
  it("다쳐도 1은 남고, 튼튼한 부품은 덜 다친다", () => {
    expect(hurt(game(), "m").hull).toBe(8);
    expect(hurt(atSea(), "l").hull).toBe(6);
    expect(hurt(game({ hull: 1 }), "l").hull).toBe(1);
    expect(hurt(game({ parts: parts("sail-storm") }), "m").hull).toBe(9);
    expect(hurt(game({ parts: parts("sail-storm", "hold-tough") }), "s").hull).toBe(9);
    expect(hurt(game({ parts: parts("sail-storm", "hold-tough") }), "l").hull).toBe(8);
    const last = game({ hull: 1 }); expect(hurt(last, "l")).toBe(last);
  });
});

describe("부품", () => {
  it("사면 바로 단다. 앞의 것은 계속 갖는다", () => {
    const g = buyPart(game({ money: 300 }), "sail-patch");
    expect(g.money).toBe(190);
    expect(g.parts).toEqual({ sail: "sail-patch", hold: "hold-plain", plate: "plate-plain", gun: "gun-plain", owned: ["sail-plain", "hold-plain", "plate-plain", "gun-plain", "sail-patch"] });
    expect(fitPart(g, "sail-plain").parts).toEqual({ ...g.parts, sail: "sail-plain" });
  });
  it("팔지 않는 것, 가진 것, 돈이 모자란 것, 없는 것은 그대로다", () => {
    const g = game({ money: 9999 });
    expect(buyPart(g, "hold-wide")).toBe(g);
    expect(buyPart(g, "sail-moon")).toBe(g);
    const poor = game({ money: 109 });
    expect(buyPart(poor, "sail-patch")).toBe(poor);
    const has = buyPart(g, "sail-patch");
    expect(buyPart(has, "sail-patch")).toBe(has);
    expect(fitPart(g, "sail-patch")).toBe(g);
    expect(fitPart(g, "sail-plain")).toBe(g);
    const s = atSea({}, { money: 9999, parts: parts("sail-plain", "hold-plain", "sail-patch") });
    expect(fitPart(s, "sail-patch")).toBe(s);
    expect(buyPart(s, "sail-big")).toBe(s);
  });
  it("칸이 모자라게 되면 사지도 달지도 못한다", () => {
    const g = game({ money: 9999, goods: { salt: 9 }, supply: 2 });
    expect(buyPart(g, "sail-big")).toBe(g);
    expect(buyPart({ ...g, supply: 1 }, "sail-big").parts.sail).toBe("sail-big");
    const wide = game({ goods: { salt: 15 }, supply: 0, parts: parts("sail-plain", "hold-wide") });
    expect(fitPart(wide, "hold-plain")).toBe(wide);
  });
});

it("등급은 2까지 올린다", () => {
  const g = upgrade(game({ money: RULES.grade2Price + 100 }));
  expect(g).toMatchObject({ grade: 2, money: 100 });
  expect(upgrade({ ...g, money: 9999 })).toMatchObject({ grade: 2, money: 9999 });
  const poor = game({ money: RULES.grade2Price - 1 });
  expect(upgrade(poor)).toBe(poor);
  const s = atSea({}, { money: 9999 });
  expect(upgrade(s)).toBe(s);
});
