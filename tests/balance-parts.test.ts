import { describe, expect, it } from "vitest";
import { buysOnly, buysUpTo, play } from "./helpers/players";

const seeds = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

describe("부품의 균형 (씨앗 200개)", () => {
  const all = seeds(200);
  const at = (xs: (number | null)[], share: number) => xs.map((x) => x ?? Infinity).sort((a, b) => a - b)[Math.floor(share * (xs.length - 1))];
  const [none, two] = [0, 2].map((n) => all.map((s) => play(s, buysUpTo(n), 60)));
  const [sail, hold] = (["sail-big", "hold-wide"] as const).map((id) => all.map((s) => play(s, buysOnly(id), 30)).map((x) => x.earned / x.earnedMs));

  it("부품을 둘까지 사는 선장은 안 사는 선장보다 안개 앞에 늦지 않게 닿는다", () => {
    expect(at(two.map((x) => x.fogMs), 0.5)).toBeLessThanOrEqual(at(none.map((x) => x.fogMs), 0.5));
    expect(at(two.map((x) => x.fogAt), 0.5)).toBeLessThanOrEqual(at(none.map((x) => x.fogAt), 0.5));
  });

  it("같은 시간에 큰 돛만 산 선장도 넓은 창고만 산 선장의 70% 넘게 번다", () => {
    expect(at(sail, 0.5)).toBeGreaterThan(at(hold, 0.5) * 0.7);
  });
});
