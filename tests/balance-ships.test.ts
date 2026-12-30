import { describe, expect, it } from "vitest";
import { captain, play } from "./helpers/players";

const seeds = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
/** 작은 것부터 세어 share째. null은 끝내 못 한 것이라 맨 뒤다. */
const at = (xs: (number | null)[], share: number) => xs.map((x) => x ?? Infinity).sort((a, b) => a - b)[Math.floor(share * (xs.length - 1))];
const mid = (xs: number[]) => at(xs, 0.5), mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

describe("배 네 종류의 균형 (씨앗 120개, 80번 항해)", () => {
  const all = seeds(120), ids = ["plain", "trade", "swift", "war"] as const;
  type Ship = (typeof ids)[number];
  const by = new Map(ids.map((ship) => [ship, all.map((s) => play(s, captain({ ship: ship === "plain" ? null : ship }), 80))]));
  const runs = (k: Ship) => by.get(k) ?? [];
  // 벌이는 판마다 크게 흔들려 평균으로 잰다. 480판으로 재면 싸움배가 처음 배의 0.88(±0.02)로 가장 낮다.
  const perHour = (k: Ship) => mean(runs(k).map((x) => x.end / x.worked)), legs = (k: Ship) => mid(runs(k).map((x) => x.arrivals / x.worked));
  const won = (k: Ship) => runs(k).reduce((n, x) => n + x.fights.win, 0) / runs(k).reduce((n, x) => n + x.fights.win + x.fights.lose + x.fights.part, 0);

  it("쾌속선은 같은 시간에 더 많이 오가고, 싸움배는 더 잘 이긴다", () => {
    expect(legs("swift")).toBeGreaterThan(legs("plain")); expect(won("war")).toBeGreaterThan(won("plain"));
  });
  it.each(["trade", "swift", "war"] as const)("같은 시간에 버는 것이 처음 배와 크게 다르지 않다: %s", (k) => {
    expect(perHour(k)).toBeGreaterThan(perHour("plain") * 0.8); expect(perHour(k)).toBeLessThan(perHour("plain") * 1.35);
  });
});
