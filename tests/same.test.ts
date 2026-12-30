import { expect, it } from "vitest";
import old from "./helpers/same-v4.json";
import { MAX, RUNS, trail } from "./helpers/same";

// same-v4.json은 지도 밖을 넣기 전의 코드(e7ce217)로 만들었다. 고쳐서 맞추지 않는다.
it("4등급 배를 사기 전까지는 지도 밖이 없던 때와 똑같다: 돈, 짐, 사건, 시세, 의뢰, 소문, 발견", () => {
  let whole = 0;
  for (const { dream, seed } of RUNS) {
    const key = `${dream ?? "none"}-${seed}`, was = (old as Record<string, string>)[key], now = trail(seed, dream, MAX);
    expect(was.startsWith(now), `${key}: ${[...Array(now.length / 6).keys()].find((i) => was.slice(i * 6, i * 6 + 6) !== now.slice(i * 6, i * 6 + 6))}번째 항해부터 다르다`).toBe(true);
    if (now.length === was.length) whole++; else expect(now.length, key).toBeGreaterThan(6 * 30); // 짧게 끊겼으면 4등급을 산 것이다
  }
  expect(whole).toBeGreaterThanOrEqual(45); // 꿈이 있는 선장 마흔다섯은 끝까지 견준다
}, 60_000);
