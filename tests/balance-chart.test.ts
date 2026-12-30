import { expect, it } from "vitest";
import { bad, doneAt, hours, measure, share, trips, unseen } from "./helpers/measure";

it("새 이름 적기, 잘하는 선장: 가운데값이 85번째 항해와 26시간, 붉은 돛의 1.5배 안이고 열에 아홉은 이룬다", () => {
  const xs = measure("chart", "good"), fleet = measure("fleet", "good");
  expect(bad(xs)).toEqual([]); expect(unseen(xs)).toBeLessThanOrEqual(3);
  expect(doneAt(xs)).toBeLessThanOrEqual(85); expect(hours(xs)).toBeLessThanOrEqual(26); expect(doneAt(xs)).toBeLessThanOrEqual(doneAt(fleet) * 1.5);
  expect(share(xs)).toBeGreaterThanOrEqual(0.9); expect(trips(xs)).toBeLessThanOrEqual(4);
}, 120_000);
