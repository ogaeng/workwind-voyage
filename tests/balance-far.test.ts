import { describe, expect, it } from "vitest";
import { CATALOG } from "../shared/content";
import { fits } from "../shared/game/clue";
import { RULES } from "../shared/game/rules";
import { newGame } from "../shared/game/sea";
import { captain, play } from "./helpers/players";

const seeds = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
/** 작은 것부터 세어 share째. null은 끝내 못 한 것이라 맨 뒤다. */
const at = (xs: (number | null)[], share: number) => xs.map((x) => x ?? Infinity).sort((a, b) => a - b)[Math.floor(share * (xs.length - 1))];
const mid = (xs: number[]) => at(xs, 0.5);

describe("먼 바다까지의 균형 (씨앗 80개, 120번 항해)", () => {
  const all = seeds(80);
  const long = (over: Parameters<typeof captain>[0]) => all.map((s) => play(s, captain(over), 120));
  const smart = long({}), calm = long({ brave: false }), alone = long({ crew: false });

  it("아무도 막히지 않고, 고른 행동은 늘 받아들여진다", () => {
    for (const x of [...smart, ...calm, ...alone]) expect([x.stuckAt, x.refused]).toEqual([null, 0]);
  });
  it("등급 3까지 걸리는 항해가 등급 2까지의 1.5~3배다", () => {
    const two = at(smart.map((x) => x.upgradedAt), 0.5), three = at(smart.map((x) => x.grade3At), 0.5);
    expect(three / two).toBeGreaterThanOrEqual(1.5); expect(three / two).toBeLessThanOrEqual(3);
    expect(at(smart.map((x) => x.grade3At), 0.9)).toBeLessThanOrEqual(100);
  });
  it("먼 바다에 들어선 뒤 세 번에서 여덟 번 만에 첫 섬을 찾고, 백스무 번 안에 넷 넘게 찾는다", () => {
    const first = at(smart.filter((x) => x.farIn !== null && x.farIn <= 90).map((x) => (x.isleAt === null ? null : x.isleAt - x.farIn!)), 0.5);
    expect(first).toBeGreaterThanOrEqual(3); expect(first).toBeLessThanOrEqual(8);
    expect(mid(smart.map((x) => x.isles))).toBeGreaterThan(4);
  });
  it("이야기 둘로 짐작하면 다섯에 하나쯤 맞고, 셋이면 거의 맞는다", () => {
    const chance = (steps: 2 | 3) => {
      let sum = 0, n = 0;
      for (const seed of all) {
        const { sea } = newGame(seed, CATALOG, []), far = sea.ports.filter((p) => p.region === "far");
        for (const d of sea.discoveries) {
          if (d.region !== "far" || d.hint === undefined) continue;
          const hint = steps === 2 ? { dir: d.hint.dir, dist: d.hint.dist } : d.hint;
          let fit = 0;
          for (let y = 0; y < 6; y++) for (let x = 0; x < 8; x++) if (!far.some((p) => p.cell[0] === x && p.cell[1] === y) && fits(hint, far, sea.marks, [x, y])) fit++;
          sum += 1 / fit; n++;
        }
      }
      return sum / n;
    };
    expect(chance(2)).toBeGreaterThan(0.12); expect(chance(2)).toBeLessThan(0.3);
    expect(chance(3)).toBeGreaterThan(0.5);
  });
  it("배를 바꾸는 때가 안개에 들어가 서른 항해 안이다", () => {
    expect(mid(smart.map((x) => (x.shipAt === null || x.fogIn === null ? Infinity : x.shipAt - x.fogIn)))).toBeLessThanOrEqual(30);
  });
  it("투자 세 단계는 열다섯에서 스물다섯 번 들르면 본전이다", () => {
    const cost = RULES.invest.price.reduce((a, b) => a + b, 0);
    for (const region of ["near", "fog", "far"] as const) { const n = cost / RULES.invest.share[region]; expect(n, region).toBeGreaterThanOrEqual(15); expect(n, region).toBeLessThanOrEqual(25); }
  });
});
