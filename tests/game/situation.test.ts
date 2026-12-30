import { it, expect } from "vitest";
import { seaView } from "../helpers/view";
import { situation } from "../../shared/game/situation";
it("일한 시간만 달라진 선택은 유지하고 도착은 구분한다", () => {
  const v = seaView(),
    s = v.sea!;
  expect(situation({ ...v, sea: { ...s, sailedMs: 10 } })).toBe(situation(v));
  expect(situation({ ...v, sea: { ...s, arrived: true } })).not.toBe(situation(v));
});
