import { describe, expect, it } from "vitest";
import { applyAction } from "../../shared/game/act";
import { feeOf, guestAt, hire, moodDown, moodUp, sailedTogether, swapFor, treat, treatCost, tripOf } from "../../shared/game/crew";
import { choose, countGoods } from "../../shared/game/events";
import { handIn, payOf, settle, settleHunt } from "../../shared/game/jobs";
import { buyPrice, sellPrice } from "../../shared/game/market";
import { RULES, TRIPS } from "../../shared/game/rules";
import { speed, supplyFor } from "../../shared/game/ship";
import { makeView } from "../../shared/game/view";
import { startVoyage } from "../../shared/game/voyage";
import type { Catalog } from "../../shared/content/types";
import type { Game, Job, Mate } from "../../shared/schema";
import { testCatalog as cat } from "../helpers/catalog";
import { MIN, atSea, event, fogGame, game, mate } from "../helpers/game";

const at = (port: string, over: Partial<Game> = {}): Game => fogGame({ place: { at: "port", port, bought: {}, errandTaken: false }, ...over });
const job = (over: Partial<Job> = {}): Job =>
  ({ id: "j", text: "c1", kind: "carry", foe: null, from: "p1", to: "p2", good: null, count: 0, cells: 3, pay: 100, gift: null, ...over });
const view = (g: Game) => makeView(g, { cat, blowing: false, codex: [], notices: [], problem: null });

describe("항해 재주의 값", () => {
  it("탄 사람의 것만, 사기가 있을 때만 센다", () => {
    expect(tripOf({ crew: [] }, "speed")).toBe(0);
    expect(tripOf({ crew: [mate("star")] }, "speed")).toBe(TRIPS.speed[1]);
    expect(tripOf({ crew: [mate("star", { mood: 1 })] }, "speed")).toBe(TRIPS.speed[1]);
    expect(tripOf({ crew: [mate("star", { mood: 0 })] }, "speed")).toBe(0);
    expect(tripOf({ crew: [mate("star", { aboard: false })] }, "speed")).toBe(0);
    expect(tripOf({ crew: [mate("gull")] }, "speed")).toBe(0);
    expect(tripOf({ crew: [mate("ledger")] }, "pay")).toBe(TRIPS.pay[1]);
    expect(tripOf({ crew: [] }, "pay")).toBe(1);
  });
  it("사연 넷을 다 들으면 셋째 값이다", () => {
    expect(tripOf({ crew: [mate("star", { tale: 3 })] }, "speed")).toBe(TRIPS.speed[1]);
    expect(tripOf({ crew: [mate("star", { tale: 4 })] }, "speed")).toBe(TRIPS.speed[2]);
  });
});

describe("선원 태우기", () => {
  it("손님은 등급 2부터, 타고 있지 않을 때만 있다", () => {
    expect(guestAt(at("p1"), "p1")).toBe("star");
    expect(guestAt(at("p1", { grade: 1 }), "p1")).toBeNull();
    expect(guestAt(at("p1", { crew: [mate("star")] }), "p1")).toBeNull();
    expect(guestAt(at("p1", { crew: [mate("star", { aboard: false })] }), "p1")).toBe("star");
    expect(guestAt(at("p1"), "없는 곳")).toBeNull();
  });
  it("처음 태울 때만 그 해역의 값을 낸다", () => {
    expect(feeOf(at("p1"), "p1", "star")).toBe(RULES.crew.fee.near);
    expect(feeOf(at("q1"), "q1", "gull")).toBe(RULES.crew.fee.fog);
    expect(feeOf(at("p1", { crew: [mate("star", { aboard: false })] }), "p1", "star")).toBe(0);
  });
  it("태우면 돈을 내고 맨 뒤에 붙는다", () => {
    const g = at("p2", { money: RULES.crew.fee.near, crew: [mate("star")] });
    const n = hire(g, "scope");
    expect(n).toEqual({ ...g, money: 0, crew: [mate("star"), mate("scope", { mood: RULES.crew.start })] });
    expect(hire({ ...g, money: RULES.crew.fee.near - 1 }, "scope")).toMatchObject({ crew: [mate("star")] });
  });
  it("같은 직책이면 자리를 바꾸고, 내린 사람의 기록은 남는다", () => {
    const g = at("q1", { crew: [mate("star", { mood: 1, sailed: 7, tale: 1 }), mate("scope")] });
    expect(swapFor(g, "gull")).toBe("star");
    expect(swapFor(g, "coin")).toBeNull();
    expect(swapFor({ crew: [mate("star", { aboard: false })] }, "gull")).toBeNull();
    const n = hire(g, "gull");
    expect(n.crew).toEqual([mate("star", { aboard: false, mood: 1, sailed: 7, tale: 1 }), mate("scope"), mate("gull")]);
    const back = hire({ ...n, place: { at: "port", port: "p1", bought: {}, errandTaken: false } }, "star");
    expect(back.crew).toEqual([mate("star", { mood: 1, sailed: 7, tale: 1 }), mate("scope"), mate("gull", { aboard: false })]);
    expect(back.money).toBe(n.money);
  });
  it("그 항구의 손님이 아니거나 바다면 받은 그대로다", () => {
    const g = at("p1"), sea = atSea({}, { grade: 2, money: 5_000 });
    expect(hire(g, "scope")).toBe(g);
    expect(hire(sea, "star")).toBe(sea);
  });
  it("행동으로 태우면 일지에 남는다", () => {
    const g = at("p1", { arrivals: 9 });
    const n = applyAction(g, { type: "hire", crew: "star" }, g.revision, { cat, now: 3 });
    expect(n.crew).toEqual([mate("star")]);
    expect(n.log.at(-1)).toEqual({ k: "crew", crew: "star", n: 9, at: 3 });
  });
  it("화면에 손님과 값과 내릴 사람이 간다", () => {
    expect(view(at("q1", { crew: [mate("star")] })).port).toMatchObject({ guest: { id: "gull", fee: RULES.crew.fee.fog, swap: "star" }, treat: RULES.crew.treat });
    expect(view(at("p1", { grade: 1 })).port).toMatchObject({ guest: null, treat: null });
  });
});

describe("사기", () => {
  it("한턱내면 탄 사람만 오르고, 한 정박에 한 번이다", () => {
    const g = at("p1", { money: 500, crew: [mate("star", { mood: 1 }), mate("scope", { mood: 4 }), mate("gull", { aboard: false, mood: 0 })] });
    expect(treatCost(g)).toBe(2 * RULES.crew.treat);
    const n = treat(g);
    expect(n.crew.map((m) => m.mood)).toEqual([1 + RULES.crew.cheer, RULES.crew.mood, 0]);
    expect(n.money).toBe(500 - 2 * RULES.crew.treat);
    expect(n.place).toMatchObject({ treated: true });
    expect(treatCost(n)).toBeNull();
    expect(treat(n)).toBe(n);
  });
  it("모두 신났거나, 탄 사람이 없거나, 바다거나, 돈이 모자라면 못 낸다", () => {
    const happy = at("p1", { crew: [mate("star", { mood: RULES.crew.mood })] });
    expect(treatCost(happy)).toBeNull();
    expect(treatCost(at("p1"))).toBeNull();
    expect(treatCost(atSea({}, { crew: [mate("star", { mood: 1 })] }))).toBeNull();
    const poor = at("p1", { money: RULES.crew.treat - 1, crew: [mate("star")] });
    expect(treatCost(poor)).toBe(RULES.crew.treat);
    expect(treat(poor)).toBe(poor);
  });
  it("내려가면 모두, 오르면 가장 처진 한 사람이다", () => {
    const crew: Mate[] = [mate("star", { mood: 2 }), mate("scope", { mood: 1 }), mate("coin", { mood: 1 }), mate("gull", { aboard: false, mood: 0 })];
    expect(moodDown(game({ crew }), 2).crew.map((m) => m.mood)).toEqual([0, 0, 0, 0]);
    expect(moodDown(game({ crew }), 1).crew.map((m) => m.mood)).toEqual([1, 0, 0, 0]);
    expect(moodUp(game({ crew })).crew.map((m) => m.mood)).toEqual([2, 2, 1, 0]);
    const full = game({ crew: [mate("star", { mood: RULES.crew.mood })] }), none = game();
    expect(moodUp(full)).toBe(full);
    expect(moodUp(none)).toBe(none);
    expect(moodDown(none, 1)).toBe(none);
  });
  it("cheer가 있으면 그만큼 덜 내려간다", () => {
    const g = game({ crew: [mate("ladle"), mate("star")] });
    expect(moodDown(g, 1)).toBe(g);
    expect(moodDown(g, 3).crew.map((m) => m.mood)).toEqual([1, 1]);
  });
  it("보급이 모자란 채 떠나면 모자란 만큼 내려간다", () => {
    const g = at("q1", { supply: 0, crew: [mate("star")] });
    expect(startVoyage(g, "q2", []).crew[0].mood).toBe(3 - RULES.region.fog.supply);
    expect(startVoyage({ ...g, supply: 1 }, "q2", []).crew[0].mood).toBe(3 - (RULES.region.fog.supply - 1));
    expect(startVoyage({ ...g, supply: 2 }, "q2", []).crew[0].mood).toBe(3);
  });
  it("의뢰를 마치면 오르고 심부름으로는 오르지 않는다", () => {
    const crew = [mate("star", { mood: 1 })];
    expect(settle(game({ crew, jobs: [job()] }), "p2", 1).crew[0].mood).toBe(2);
    expect(settle(game({ crew, errand: job({ kind: "errand", text: "errand" }) }), "p2", 1).crew[0].mood).toBe(1);
    expect(handIn(game({ crew, goods: { tea: 2 }, jobs: [job({ kind: "fetch", to: "p1", good: "tea", count: 2, cells: 0 })] }), "j", 1).crew[0].mood).toBe(2);
  });
});

describe("항해 재주", () => {
  it("speed: 배가 빨라진다", () => {
    expect(speed(game({ crew: [mate("star")] }), false)).toBeCloseTo(1 + TRIPS.speed[1]);
  });
  it("supply: 먼 항해의 보급이 줄지만 하나는 든다", () => {
    const g = at("q1", { crew: [mate("gull")] });
    expect([supplyFor(g, "near"), supplyFor(g, "fog")]).toEqual([1, 1]);
    expect(supplyFor(at("q1"), "fog")).toBe(2);
    expect(startVoyage({ ...g, supply: 1 }, "q2", [])).toMatchObject({ supply: 0, place: { voyage: { short: false } }, crew: [{ mood: 3 }] });
    expect(view(g).port?.departs.find((d) => d.to === "q2")?.supply).toBe(1);
  });
  it("pay와 bounty: 삯이 늘고 화면에도 늘어난 삯이 보인다", () => {
    const g = game({ crew: [mate("ledger"), mate("scope")], jobs: [job({ pay: 105 })] });
    expect(payOf(g, job({ pay: 105 }))).toBe(Math.round(105 * TRIPS.pay[1]));
    expect(payOf(g, job({ kind: "errand", pay: 45 }))).toBe(45);
    expect(payOf(g, job({ kind: "hunt", foe: "red", pay: 520 }))).toBe(Math.round(520 * TRIPS.bounty[1]));
    expect(settle(g, "p2", 1).money).toBe(120 + payOf(g, job({ pay: 105 })));
    expect(settle(g, "p2", 1).log.at(-1)).toMatchObject({ k: "job", pay: payOf(g, job({ pay: 105 })) });
    expect(view(g).jobs[0].pay).toBe(payOf(g, job({ pay: 105 })));
    const hunting = game({ crew: [mate("scope")], jobs: [job({ kind: "hunt", foe: "red", pay: 520 })] });
    expect(settleHunt(hunting, "red", 1).money).toBe(120 + Math.round(520 * TRIPS.bounty[1]));
  });
  it("price: 찾는 물건만 비싸게 판다", () => {
    const g = at("p1"), h = at("p1", { crew: [mate("coin")] });
    for (const good of ["tea", "oil", "rope", "wax"] as const) expect(sellPrice(h, "p1", good), good).toBeGreaterThan(sellPrice(g, "p1", good));
    for (const good of ["salt", "fish", "glass"] as const) expect([sellPrice(h, "p1", good), buyPrice(h, "p1", good)], good).toEqual([sellPrice(g, "p1", good), buyPrice(g, "p1", good)]);
    for (const good of ["tea", "oil", "rope", "wax", "salt"] as const) expect(sellPrice(h, "p1", good)).toBeLessThanOrEqual(buyPrice(h, "p1", good) * RULES.sellCap);
  });
  it("scare: 사건에서 잃는 짐이 절반이다(올림)", () => {
    const losing: Catalog = { ...cat, events: [{ id: "x", kind: "drift", pill: "시험", text: "시험.", choices: [{ label: "한다", cost: {}, outcomes: [{ chance: 1, text: "잃었다.", lose: "m" }] }] }] };
    const g = atSea({ sailedMs: 5 * MIN, events: [event({ id: "x", state: "open" })] }, { goods: { salt: 9 } });
    const lost = (h: Game): number => 9 - countGoods(choose(h, losing, 0, 0, 1, () => 0.5));
    expect(lost(g)).toBe(3);
    expect(lost({ ...g, crew: [mate("boom")] })).toBe(2);
  });
  it("mend: 입항하면 선체가 고쳐지고 함께한 항해가 는다", () => {
    const g = atSea({ sailedMs: 10 * MIN, events: [] }, { hull: 6, crew: [mate("needle", { sailed: 4 }), mate("star", { aboard: false })] });
    const n = applyAction(g, { type: "enter" }, g.revision, { cat, now: 1 });
    expect(n.hull).toBe(7);
    expect(n.crew.map((m) => m.sailed)).toEqual([5, 0]);
    expect(sailedTogether(game({ crew: [mate("needle")] })).hull).toBe(10);
    const none = game();
    expect(sailedTogether(none)).toBe(none);
  });
});
