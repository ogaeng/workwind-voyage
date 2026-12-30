import { expect, it } from "vitest";
import { addLog, bondOf, bondState } from "../../shared/game/bond";
import { CATALOG } from "../../shared/content/index";
import { RULES } from "../../shared/game/rules";
import { newGame } from "../../shared/game/sea";
import { gameSchema, type LogEntry } from "../../shared/schema";

const visit = (to: string, n: number): LogEntry => ({ k: "voyage", from: "x", to, events: [], n, at: 0 });
const job = (to: string, n: number): LogEntry => ({ k: "job", text: "c1", to, n, at: 0 });
const errand = (to: string, n: number): LogEntry => ({ k: "job", text: "errand", to, n, at: 0 });

it("들르고 의뢰를 마치면 단골이 된다", () => {
  const [two, three] = RULES.bond.steps;
  expect(bondOf({ log: [] }, "a")).toBe(1);
  const log = Array.from({ length: three }, (_, i) => visit("a", i + 1));
  expect(bondOf({ log: log.slice(0, two - 1) }, "a")).toBe(1); expect(bondOf({ log: log.slice(0, two) }, "a")).toBe(2);
  expect(bondOf({ log: log.slice(0, three - 1) }, "a")).toBe(2); expect(bondOf({ log }, "a")).toBe(3);
  expect(bondOf({ log }, "b")).toBe(1); // 다른 항구와는 상관없다
  expect(bondOf({ log: [visit("a", 1), visit("a", 2), job("a", 2), errand("a", 2)] }, "a")).toBe(2); // 의뢰와 심부름은 두 번 들른 것과 같다
});
it("이번 정박 앞의 사이를 따로 볼 수 있다", () => {
  const log = [1, 2, 3, 4, 5].map((n) => visit("a", n));
  expect([bondOf({ log }, "a", 5), bondOf({ log }, "a")]).toEqual([1, 2]);
});
it("처음 들른 항구는 의뢰를 여럿 마쳐도 아직 단골이 아니다", () => {
  expect(bondOf({ log: [visit("a", 1), job("a", 1), job("a", 1), job("a", 1)] }, "a")).toBe(1);
});
it("일지에서 첫 방문과 배달이 잘려도 두 번째 방문이 있어야 단골이다", () => {
  let g = newGame(1, CATALOG, []);
  for (const e of [visit("a", 1), job("a", 1), job("a", 1)]) g = addLog(g, e);
  for (let n = 0; n < RULES.logMax; n++) g = addLog(g, visit("c", n + 2));
  g = gameSchema.parse(g);
  expect(bondState(g, "a")).toMatchObject({ bond: 1, again: true });
  expect(bondOf(addLog(g, visit("a", 700)), "a")).toBe(2);
  expect(bondOf({ log: [], bonds: { a: 5 } }, "a")).toBe(2);
  const back = addLog(addLog(addLog(g, visit("x", 700)), job("x", 700)), job("x", 700));
  expect(bondOf(back, "x")).toBe(2);
});
it("입항보다 먼저 기록한 의뢰가 잘린 순간도 첫 방문이다", () => {
  let g = newGame(1, CATALOG, []);
  for (const e of [job("a", 1), job("a", 1), visit("a", 1)]) g = addLog(g, e);
  for (let n = 0; n < RULES.logMax - 2; n++) g = addLog(g, visit("c", n + 2));
  expect(bondState(gameSchema.parse(g), "a")).toMatchObject({ bond: 1, again: true });
});
it("일지가 넘쳐 옛 줄이 버려져도 단골은 그대로다", () => {
  let g = newGame(1, CATALOG, []);
  expect(g.bonds).toBeUndefined();
  for (let n = 1; n <= RULES.bond.steps[1]; n++) g = addLog(g, visit("a", n));
  g = addLog(g, job("b", 1));
  for (let n = 0; n < RULES.logMax; n++) g = addLog(g, visit("c", 20 + n));
  expect(g.log).toHaveLength(RULES.logMax);
  expect(g.log.some((e) => e.k === "voyage" && e.to === "a")).toBe(false);
  expect([bondOf(g, "a"), g.bonds]).toEqual([3, { a: RULES.bond.steps[1], b: RULES.bond.job }]);
  expect(gameSchema.parse(g).bonds).toEqual(g.bonds); // 저장했다 열어도 남는다
});
it("처음 떠난 항구는 의뢰를 마치며 돌아오면 바로 단골이 될 수 있다", () => {
  const first: LogEntry = { k: "voyage", from: "a", to: "b", events: [], n: 1, at: 0 };
  expect(bondOf({ log: [first, visit("a", 2), job("a", 2), job("a", 2)] }, "a")).toBe(2);
});

it("다음 단계까지 남은 점수. 점수는 찼는데 처음 들른 항구면 한 번 더 들러야 한다. 오랜 단골이면 남은 것이 없다", () => {
  const [two, three] = RULES.bond.steps;
  expect(bondState({ log: [] }, "a")).toEqual({ bond: 1, left: two, again: false });
  expect(bondState({ log: [visit("a", 1), job("a", 1)] }, "a")).toEqual({ bond: 1, left: two - RULES.bond.visit - RULES.bond.job, again: false });
  expect(bondState({ log: [visit("a", 1), job("a", 1), job("a", 1), job("a", 1)] }, "a")).toEqual({ bond: 1, left: 0, again: true });
  expect(bondState({ log: Array.from({ length: two }, (_, i) => visit("a", i + 1)) }, "a")).toEqual({ bond: 2, left: three - two, again: false });
  expect(bondState({ log: [], bonds: { a: three + 4 } }, "a")).toEqual({ bond: 3, left: 0, again: false });
  expect(bondState({ log: [visit("a", 9)], bonds: { a: two - 1 } }, "a")).toEqual({ bond: 2, left: three - two, again: false }); // 버려진 줄의 점수도 센다
});
