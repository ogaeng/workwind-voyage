import { expect, it } from "vitest";
import { fitChart } from "../../frame/draw/chart";
import { CATALOG } from "../../shared/content/index";
import { newGame } from "../../shared/game/sea";

type Cell = [number, number];
const W = 318, H = 237; // 화면에 놓이는 해도의 크기(360px 너비일 때)
const place = (cells: Cell[]) => { const at = fitChart(cells); return cells.map((c) => { const [x, y] = at(c); return [x * W, y * H] as const; }); };
/** 항구 단추(84×58, 두 줄일 때)끼리 겹친 짝의 수. */
const clash = (p: (readonly [number, number])[]) => p.flatMap((a, i) => p.slice(i + 1).filter((b) => Math.abs(a[0] - b[0]) < 83.5 && Math.abs(a[1] - b[1]) < 57.5)).length;

it("한쪽에 몰린 항구도 해도를 넓게 쓴다", () => {
  const p = place([[0, 0], [2, 1], [0, 1], [0, 2]]);
  const span = (i: 0 | 1) => Math.max(...p.map((q) => q[i])) - Math.min(...p.map((q) => q[i]));
  expect(span(0)).toBeGreaterThan(W * 0.6); expect(span(1)).toBeGreaterThan(H * 0.55);
  expect(p[0][0]).toBeLessThan(p[1][0]); expect(p[0][1]).toBeLessThan(p[3][1]); // 동서남북은 그대로다
});
it("한 줄이나 한 점이어도 해도 안의 자리다", () => {
  for (const cells of [[[3, 2]], [[1, 4], [2, 4]], [[5, 0], [5, 5]]] as Cell[][]) for (const [x, y] of place(cells)) {
    expect(x).toBeGreaterThanOrEqual(42); expect(x).toBeLessThanOrEqual(276); expect(y).toBeGreaterThanOrEqual(24); expect(y).toBeLessThanOrEqual(193);
  }
  expect(fitChart([[3, 2]])([3, 2])).toEqual([0.5, 0.44]);
  expect(fitChart([])([3, 2]).every(Number.isFinite)).toBe(true);
});
it("붙은 두 항구 사이도 해도의 절반을 넘게 벌어지지 않는다", () => {
  const [a, b] = place([[3, 2], [4, 2]]); expect(b[0] - a[0]).toBeCloseTo(W * 0.45, 0);
});
it("진짜 바다 300개에서 항구 단추가 겹치지 않고 가장자리에 잘리지 않는다", () => {
  const bad: number[] = [];
  // 해도는 해역마다 한 장이다
  for (let seed = 1; seed <= 300; seed++) for (const region of ["near", "fog"] as const) {
    const ports = newGame(seed, CATALOG, []).sea.ports.filter((q) => q.region === region), p = place(ports.map((q) => q.cell));
    expect(ports).toHaveLength(4);
    if (clash(p) > 0 || p.some(([x, y]) => x < 42 || x > 276 || y < 24 || y > 193)) bad.push(seed);
  }
  expect(bad).toEqual([]);
});
it("같은 바다는 늘 같은 자리다", () => {
  const cells = newGame(157, CATALOG, []).sea.ports.filter((q) => q.region === "near").map((q) => q.cell); // 한 줄로 늘어선 바다
  expect(place(cells)).toEqual(place(cells));
});
