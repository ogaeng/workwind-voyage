import { describe, expect, it } from "vitest";
import { savedStateSchema, type DreamId } from "../shared/schema";
import { dreamSteps } from "../shared/game/captain";
import { RULES } from "../shared/game/rules";
import { chase, dreamer, saga } from "./helpers/dreamer";
import { captain, play } from "./helpers/players";

/** 씨앗 스물네 개, 140번 항해의 넉넉한 울타리. 세밀한 기준은 씨앗 120개로 따로 쟀다. */
const seeds = Array.from({ length: 24 }, (_, i) => i + 1);
const mid = (xs: (number | null)[]): number => xs.map((x) => x ?? Infinity).sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const run = (dream: DreamId, brave = true) => seeds.map((s) => chase(s, dreamer(dream, { brave }), 140));

describe("큰 꿈의 균형", () => {
  const all = { trade: run("trade"), promise: run("promise"), fleet: run("fleet") };
  it.each(Object.entries(all))("%s: 140항해 안에 스무 판 넘게 이룬다. 막히거나 거절되는 행동이 없다", (_, xs) => {
    expect(xs.filter((x) => x.done !== null).length).toBeGreaterThanOrEqual(20);
    expect(mid(xs.map((x) => x.done))).toBeGreaterThanOrEqual(45); expect(mid(xs.map((x) => x.done))).toBeLessThanOrEqual(95);
    for (const x of xs) expect([x.stuckAt, x.refused]).toEqual([null, 0]);
  });
  it.each(["trade", "promise"] as const)("%s: 싸우지 않는 선장도 이룬다", (dream) => {
    expect(run(dream, false).filter((x) => x.done !== null).length).toBeGreaterThanOrEqual(20);
  });
  it("고르지 않은 선장은 둘째 걸음을 좀처럼 채우지 못한다", () => {
    const met = { trade: 0, promise: 0, fleet: 0 };
    for (const s of seeds) {
      const seen = new Set<keyof typeof met>();
      play(s, captain({}), 140, undefined, (g) => { for (const d of ["trade", "promise", "fleet"] as const) { const two = dreamSteps(g, d)[1]; if (two.n >= two.max) seen.add(d); } });
      for (const d of seen) met[d]++;
    }
    expect(met.trade).toBeLessThanOrEqual(6); expect(met.promise).toBeLessThanOrEqual(6); expect(met.fleet).toBe(0);
  });
  it("세 선장을 이어서 돌려도 막히거나 거절되지 않고, 저장은 형식에 맞다", () => {
    let whole = 0;
    for (const dreams of [["trade", "promise", "fleet"], ["promise", "promise", "trade"]] as DreamId[][]) for (const s of seeds.slice(0, 6)) {
      const { runs, saved } = saga(s, dreams, 140);
      for (const x of runs) expect([x.stuckAt, x.refused], `씨앗 ${s}`).toEqual([null, 0]);
      expect(savedStateSchema.parse(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
      expect(saved.captains.map((p) => p.dream)).toEqual(dreams.slice(0, saved.captains.length));
      if (saved.captains.length === 3) whole++;
    }
    expect(whole).toBeGreaterThanOrEqual(8);
  });
  it("잔치 비용은 첫 걸음에서 쥐어 본 돈보다 적다", () => expect(RULES.dream.feast).toBeLessThan(RULES.dream.money));
});
