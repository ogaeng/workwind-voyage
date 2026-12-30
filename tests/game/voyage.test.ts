import { describe, expect, it } from "vitest";
import { addWork, arrived, lengthen, msToNext, startVoyage } from "../../shared/game/voyage";
import { RULES } from "../../shared/game/rules";
import type { Game, Slice, Voyage } from "../../shared/schema";
import { MIN, atSea, event, game } from "../helpers/game";

const work = (minutes: number, ...agents: string[]): Slice[] => [{ ms: minutes * MIN, agents: agents.length > 0 ? agents : ["A"] }];
const half = [{ id: "h1", share: 0.5 }];
const v = (g: Game): Voyage => { if (g.place.at !== "sea") throw new Error("바다가 아니다"); return g.place.voyage; };

describe("떠나기", () => {
  it("보급을 하나 쓰고 바다로 나간다", () => {
    const g = startVoyage(game({ helpers: ["옛것"] }), "p2", half);
    expect(g).toMatchObject({ supply: 1, helpers: [], tailwindMs: 0 });
    expect(v(g)).toEqual({ from: "p1", to: "p2", lengthMs: 10 * MIN, sailedMs: 0, short: false, fight: null, events: [event({ atMs: 5 * MIN })] });
  });
  it("이웃이 아니거나 바다에 있으면 그대로다", () => {
    for (const g of [game(), atSea()]) expect(startVoyage(g, "p3", half)).toBe(g);
    const g = game();
    expect(startVoyage(g, "p1", half)).toBe(g);
  });
  it("보급이 없으면 느리다", () => {
    const g = startVoyage(game({ supply: 0 }), "p2", half);
    expect(g.supply).toBe(0);
    expect(v(g)).toMatchObject({ short: true, lengthMs: Math.round(600_000 / 0.7) });
  });
  it("순풍은 80%까지 앞당기고 남은 것은 둔다", () => {
    const g = startVoyage(game({ tailwindMs: 20 * MIN }), "p2", half);
    expect(g.tailwindMs).toBe(12 * MIN);
    expect(v(g).sailedMs).toBe(8 * MIN);
    expect(v(g).events[0].state).toBe("open");
    const s = startVoyage(game({ tailwindMs: 3 * MIN }), "p2", half);
    expect(s.tailwindMs).toBe(0);
    expect(v(s)).toMatchObject({ sailedMs: 3 * MIN, events: [{ state: "ahead" }] });
  });
});

describe("일한 시간", () => {
  it("사건의 자리에 닿으면 열린다", () => {
    const a = addWork(startVoyage(game(), "p2", half), work(4));
    expect(v(a)).toMatchObject({ sailedMs: 4 * MIN, events: [{ state: "ahead" }] });
    const b = addWork(a, work(1));
    expect(v(b)).toMatchObject({ sailedMs: 5 * MIN, events: [{ state: "open" }] });
  });
  it("도착하고 남은 시간은 순풍이 된다", () => {
    const g = addWork(atSea({ sailedMs: 9 * MIN }), work(5));
    expect(arrived(g)).toBe(true);
    expect(v(g).sailedMs).toBe(10 * MIN);
    expect(g.tailwindMs).toBe(4 * MIN);
  });
  it("세 시간이 한꺼번에 와도 항해 하나와 순풍 20분이다", () => {
    const g = addWork(atSea({ sailedMs: 9 * MIN }), work(180));
    expect(arrived(g)).toBe(true);
    expect(g.tailwindMs).toBe(20 * MIN);
  });
  it("정박 중에는 20분까지만 모인다", () => {
    const a = addWork(game(), work(19));
    expect(a.tailwindMs).toBe(19 * MIN);
    const b = addWork(a, work(5));
    expect(b.tailwindMs).toBe(20 * MIN);
    expect(addWork(b, work(5))).toBe(b);
    expect(b.helpers).toEqual([]);
  });
  it("바다에서 함께 민 에이전트를 겹치지 않게 적는다", () => {
    const g = addWork(atSea(), [...work(1, "A", "B"), ...work(1, "B", "C")]);
    expect(g.helpers).toEqual(["A", "B", "C"]);
    expect(v(g).sailedMs).toBe(2 * MIN);
  });
  it("도착한 뒤에 일한 에이전트는 적지 않는다", () => {
    expect(addWork(atSea({ sailedMs: 10 * MIN }), work(1, "Z")).helpers).toEqual([]);
  });
  it("이미 고르거나 지나친 사건은 다시 열리지 않는다", () => {
    const g = addWork(atSea({ events: [event({ state: "done", choice: 0, outcome: 0 })] }), work(9));
    expect(v(g).events[0].state).toBe("done");
  });
  it("조각이 없으면 그대로고, 인자를 고치지 않는다", () => {
    const g = atSea();
    expect(addWork(g, [])).toBe(g);
    addWork(g, work(9));
    expect(g).toEqual(atSea());
  });
});

describe("길어지기", () => {
  it("가는 중이면 길이만 는다. 순풍은 쓰지 않는다", () => {
    const g = lengthen(atSea({ sailedMs: 6 * MIN }, { tailwindMs: 9 * MIN }), 5 * MIN);
    expect(v(g)).toMatchObject({ lengthMs: 15 * MIN, sailedMs: 6 * MIN });
    expect(g.tailwindMs).toBe(9 * MIN);
  });
  it("항구 앞이면 다시 나가고 순풍을 먼저 쓴다", () => {
    const a = lengthen(atSea({ sailedMs: 10 * MIN }, { tailwindMs: 3 * MIN }), 5 * MIN);
    expect(v(a)).toMatchObject({ lengthMs: 15 * MIN, sailedMs: 13 * MIN });
    expect([a.tailwindMs, arrived(a)]).toEqual([0, false]);
    const b = lengthen(atSea({ sailedMs: 10 * MIN }, { tailwindMs: 9 * MIN }), 5 * MIN);
    expect([b.tailwindMs, arrived(b)]).toEqual([4 * MIN, true]);
  });
  it("정박 중이거나 0이면 그대로다", () => {
    const g = game();
    expect(lengthen(g, MIN)).toBe(g);
    const s = atSea();
    expect(lengthen(s, 0)).toBe(s);
  });
});

it("다음 일까지 남은 시간", () => {
  expect(msToNext(game())).toBeNull();
  expect(msToNext(atSea())).toBe(5 * MIN);
  expect(msToNext(atSea({ sailedMs: 4 * MIN }))).toBe(MIN);
  expect(msToNext(atSea({ sailedMs: 6 * MIN, events: [event({ state: "open" })] }))).toBe(4 * MIN);
  expect(msToNext(atSea({ sailedMs: 10 * MIN }))).toBeNull();
});

it("숫자가 설계와 같다", () => {
  expect([RULES.region.near.ms, RULES.tailwindMaxMs, RULES.tailwindShare]).toEqual([10 * MIN, 20 * MIN, 0.8]);
});
