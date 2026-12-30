import { expect, it } from "vitest";
import { bad, measure, share, unseen } from "./helpers/measure";

it("새 이름 적기, 싸우지 않는 선장: 열에 아홉은 이룬다", () => {
  const xs = measure("chart", "calm");
  expect(bad(xs)).toEqual([]); expect(unseen(xs)).toBeLessThanOrEqual(3); expect(share(xs)).toBeGreaterThanOrEqual(0.9);
}, 120_000);
