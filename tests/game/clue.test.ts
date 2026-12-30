import { describe, expect, it } from "vitest";
import { applyAction } from "../../shared/game/act";
import { askClue, clueAt, clueGot, cluePrice, giveClue } from "../../shared/game/clue";
import { choose, drawEvent, giftGot, giveGift } from "../../shared/game/events";
import { rng } from "../../shared/game/rng";
import { RULES } from "../../shared/game/rules";
import type { Catalog } from "../../shared/content/types";
import type { Game } from "../../shared/schema";
import { atFar, farCatalog as cat, farGame, farSea } from "../helpers/far";
import { fogGame, seq } from "../helpers/game";

const ISLES = ["y1", "y2", "y3", "y4", "y5", "y6"];
const full = Object.fromEntries(ISLES.map((id) => [id, 3 as const]));
const rep = (lamp: number, blue = 0) => ({ blue, lamp, red: 0 });
const got = (g: Game, i = 0) => (g.place.at === "sea" ? g.place.voyage.events[i].got : undefined);

describe("섬 이야기를 얻기", () => {
  it("처음에는 못 들은 섬 가운데 하나의 첫 이야기다", () => {
    const g = farGame();
    expect(giveClue(g, seq(0))).toEqual({ ...g, clues: { y1: 1 } });
    expect(giveClue(g, seq(0.99)).clues).toEqual({ y6: 1 });
    expect(g.clues).toEqual({});
  });
  it("듣던 섬과 처음 듣는 섬이 다 있으면 듣던 쪽이 더 잘 나온다", () => {
    const g = farGame({ clues: { y3: 1, y5: 2 } });
    expect(giveClue(g, seq(RULES.clue.same - 0.01, 0)).clues).toEqual({ y3: 2, y5: 2 });
    expect(giveClue(g, seq(RULES.clue.same - 0.01, 0.99)).clues).toEqual({ y3: 1, y5: 3 });
    expect(giveClue(g, seq(RULES.clue.same, 0)).clues).toEqual({ y3: 1, y5: 2, y1: 1 });
    expect(giveClue(g, seq(RULES.clue.same, 0.99)).clues).toEqual({ y3: 1, y5: 2, y6: 1 });
  });
  it("찾은 섬과 셋을 다 들은 섬은 빼고 고른다", () => {
    const g = farGame({ found: ["y1", "y2", "y3", "y4"], clues: { y1: 1, y5: 3 } });
    for (const x of [0, 0.5, 0.99]) expect(giveClue(g, seq(x)).clues).toEqual({ y1: 1, y5: 3, y6: 1 });
    const heard = farGame({ found: ISLES.slice(0, 5), clues: { y6: 2 } });
    for (const x of [0, 0.99]) expect(giveClue(heard, seq(x)).clues).toEqual({ y6: 3 });
  });
  it("들을 것이 없으면 그대로다. 앞의 해역의 섬은 이야기가 없다", () => {
    for (const g of [farGame({ clues: full }), farGame({ found: ISLES }), farGame({ found: ["y1"], clues: { ...full, y1: 1 } }), fogGame()]) expect(giveClue(g, seq(0))).toBe(g);
  });
  it("오래 들으면 열여덟을 다 듣는다", () => {
    let g = farGame(); const r = rng(4);
    for (let i = 0; i < 18; i += 1) { const n = giveClue(g, r); expect(clueGot(g, n).clue).toBeDefined(); g = n; }
    expect(g.clues).toEqual(full); expect(giveClue(g, r)).toBe(g);
  });
  it("앞뒤를 견주어 어느 섬의 몇째 이야기인지 안다", () => {
    const g = farGame({ clues: { y3: 1 } });
    expect(clueGot(g, { ...g, clues: { y3: 2 } })).toEqual({ clue: { id: "y3", step: 2 } });
    expect(clueGot(g, { ...g, clues: { y3: 1, y4: 1 } })).toEqual({ clue: { id: "y4", step: 1 } });
    expect(clueGot(g, g)).toEqual({});
  });
});

describe("주점에서 듣기", () => {
  it("등대지기회와 친하면 반값이다", () => {
    expect([rep(0), rep(RULES.rep.at.warm - 1, 90), rep(-80)].map((r) => cluePrice({ rep: r }))).toEqual([500, 500, 500]);
    expect([rep(RULES.rep.at.warm), rep(RULES.rep.at.kin)].map((r) => cluePrice({ rep: r }))).toEqual([250, 250]);
  });
  it("먼 바다의 항구에서 등급 3일 때만 있다", () => {
    expect(clueAt(atFar("z1"))).toEqual({ price: 500, state: "ask" });
    expect(clueAt(atFar("z4", { rep: rep(40) }))).toEqual({ price: 250, state: "ask" });
    for (const g of [atFar("q1"), atFar("p1"), atFar("z1", { grade: 2 }), farSea("u1")]) expect(clueAt(g)).toBeNull();
  });
  it("돈을 내고 하나를 듣는다. 정박마다 한 번이다", () => {
    const g = atFar("z2", { money: 1_200 }), n = askClue(g, seq(0));
    expect(n).toEqual({ ...g, money: 700, clues: { y1: 1 }, place: { ...g.place, asked: true } });
    expect(clueAt(n)).toEqual({ price: 500, state: "asked" });
    expect(askClue(n, seq(0))).toBe(n);
    const poor = atFar("z2", { money: 499 }); expect(askClue(poor, seq(0))).toBe(poor);
    expect(askClue(atFar("z2", { money: 250, rep: rep(20) }), seq(0)).money).toBe(0);
    for (const x of [atFar("q1"), atFar("z1", { grade: 2 }), farSea("u1")]) expect(askClue(x, seq(0))).toBe(x);
  });
  it("더 들을 것이 없으면 돈을 받지 않는다", () => {
    for (const g of [atFar("z1", { clues: full }), atFar("z1", { found: ISLES })]) { expect(clueAt(g)).toEqual({ price: 500, state: "done" }); expect(askClue(g, seq(0))).toBe(g); }
  });
  it("행동으로 이어져 있다", () => {
    const g = atFar("z1"), n = applyAction(g, { type: "askClue" }, g.revision, { cat, now: 5 });
    expect(n.revision).toBe(g.revision + 1); expect(Object.values(n.clues)).toEqual([1]);
  });
});

describe("사건과 선물의 이야기", () => {
  it("사건의 결과로 듣고, 무엇을 들었는지 사건에 적는다", () => {
    const n = choose(farSea("u1", {}, { clues: { y2: 1 } }), cat, 0, 0, 9, seq(0.1, 0, 0));
    expect(n.clues).toEqual({ y2: 2 }); expect(got(n)).toEqual({ clue: { id: "y2", step: 2 } });
  });
  it("들을 것이 없으면 돈으로 받는다", () => {
    const g = farSea("u1", {}, { clues: full, money: 10 }), n = choose(g, cat, 0, 0, 9, seq(0.1)), pay = RULES.event.money.m * RULES.region.far.rich;
    expect([n.money, got(n)]).toEqual([10 + pay, { money: pay }]);
    const gift = giveGift(g, { kind: "clue" });
    expect([gift.money, giftGot(g, gift, { kind: "clue" })]).toEqual([10 + pay, { money: pay }]);
  });
  it("선물로도 듣는다", () => {
    const g = farGame({ clues: { y4: 2 }, found: ISLES.filter((id) => id !== "y4") }), n = giveGift(g, { kind: "clue" });
    expect(n).toEqual({ ...g, clues: { y4: 3 } }); expect(giftGot(g, n, { kind: "clue" })).toEqual({ clue: { id: "y4", step: 3 } });
  });
  it("먼 바다의 섬은 보통 항해의 사건으로는 찾지 못한다", () => {
    const event: Catalog["events"][number] = { id: "lucky", region: "far", kind: "horizon", pill: "섬이다!", text: "섬이다.", choices: [{ label: "간다", cost: {}, outcomes: [{ chance: 1, text: "찾았다.", find: true }] }] };
    const g = farSea("lucky", {}, { money: 0 }), n = choose(g, { ...cat, events: [...cat.events, event] }, 0, 0, 9, seq(0, 0));
    expect(n.found).toEqual([]); expect(n.money).toBe(RULES.event.money.m * RULES.region.far.rich);
  });
  it("찍은 자리에 닿는 사건은 뽑히지 않는다", () => {
    const g = atFar("z1"), r = rng(3), ids = new Set<string>();
    for (let i = 0; i < 2_000; i += 1) ids.add(drawEvent(g, cat, r, { region: "far", slot: i % 2, taken: [] }).id);
    expect(ids.has("x-land")).toBe(false); expect(ids.size).toBe(10);
  });
});
