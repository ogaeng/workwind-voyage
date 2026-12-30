import { describe, expect, it } from "vitest";
import { PARTS } from "../shared/game/rules";
import { peaceful, play, randomPlayer, routePlayer, thinker } from "./helpers/players";

const seeds = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

describe("균형 (씨앗 200개)", () => {
  const all = seeds(200);
  const at = (xs: (number | null)[], share: number) => xs.map((x) => x ?? Infinity).sort((a, b) => a - b)[Math.floor(share * (xs.length - 1))];
  const smart = all.map((s) => play(s, thinker, 60));
  const route = all.map((s) => play(s, routePlayer, 30));
  const any = all.map((s) => play(s, randomPlayer, 30));

  const calm = all.map((s) => play(s, peaceful, 60));

  // 안개 해역은 큰 배만 있으면 열린다. 발견 넷까지 모으는 "안개 앞" 장면은 선장이 바로 안개로 떠나면 늦어지므로 큰 배를 산 때로 본다.
  it("안개가 열리기까지 스무 번에서 서른다섯 번쯤 걸리고, 열에 아홉은 마흔다섯 번 안에 닿는다", () => {
    const big = smart.map((x) => x.upgradedAt);
    expect(at(big, 0.5)).toBeGreaterThanOrEqual(20);
    expect(at(big, 0.5)).toBeLessThanOrEqual(35);
    expect(at(big, 0.9)).toBeLessThanOrEqual(45);
  });

  it("한 길만 오가면 섞어 싣는 선장보다 훨씬 덜 번다", () => {
    expect(at(route.map((x) => x.earned), 0.5)).toBeLessThan(at(smart.map((x) => x.earned), 0.5) * 0.6);
  });

  it("아무도 막히지 않는다", () => {
    expect([...smart, ...route, ...any].filter((x) => x.stuckAt !== null)).toEqual([]);
  });

  it("안개에 들어가 붉은 돛을 처음 이기기까지 다섯 번에서 스무 번쯤 걸린다", () => {
    const red = at(smart.map((x) => (x.redAt === null || x.fogIn === null ? null : x.redAt - x.fogIn)), 0.5);
    expect(red).toBeGreaterThanOrEqual(5); // 선원의 재주를 쓰면 일곱 번쯤이다
    expect(red).toBeLessThanOrEqual(20);
  });

  it("싸우지 않아도 싸우는 선장의 60% 넘게 번다", () => {
    expect(calm.filter((x) => x.stuckAt !== null)).toEqual([]);
    expect(at(calm.map((x) => x.end), 0.5)).toBeGreaterThanOrEqual(at(smart.map((x) => x.end), 0.5) * 0.6);
    // 안개 전의 벌이가 섞이지 않게, 안개에 들어갈 즈음부터만 따로도 본다.
    expect(at(calm.map((x) => x.late), 0.5)).toBeGreaterThanOrEqual(at(smart.map((x) => x.late), 0.5) * 0.6);
  });

  // 값이 살 만한지만 본다. 판과 포가 싸움에서 정말 도움이 되는지는 tests/game/fight.test.ts가 이긴 비율로 잰다.
  it("파는 부품마다 고르는 판이 있다", () => {
    const bought = new Set(smart.flatMap((x) => x.bought));
    for (const [id, p] of Object.entries(PARTS)) if (p.shop) expect(bought, id).toContain(id);
  });
});
