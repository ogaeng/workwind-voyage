import { expect, it } from "vitest";
import { bad, doneAt, hours, measure, share, trips, unseen } from "./helpers/measure";

it("새 이름 적기, 보통 선장: 가운데값이 100번째 항해와 30시간 안이고 열에 아홉은 이룬다", () => {
  const xs = measure("chart", "steady");
  expect(bad(xs)).toEqual([]); expect(unseen(xs)).toBeLessThanOrEqual(3);
  expect(doneAt(xs)).toBeLessThanOrEqual(100); expect(hours(xs)).toBeLessThanOrEqual(30); expect(share(xs)).toBeGreaterThanOrEqual(0.9); expect(trips(xs)).toBeLessThanOrEqual(5);
}, 120_000);
