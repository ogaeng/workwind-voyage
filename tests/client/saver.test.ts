import { expect, it } from "vitest";
import { nextSave } from "../../client/saver";

const on = { saver: true }, off = { saver: false };
const tried = { want: on, revision: "1" };

it("켜는 중에 끄면 첫 저장을 기다렸다가 새 번호로 끈다", () => {
  expect(nextSave(off, tried, false, "1", true)).toBe("wait");
  expect(nextSave(off, tried, true, "2", false)).toBe("save");
});

it("켜고 끄고 다시 켰으면 먼저 끝난 저장으로 충분하다", () => {
  const last = { saver: true };
  expect(nextSave(last, tried, false, "1", true)).toBe("wait");
  expect(nextSave(last, tried, true, "2", false)).toBe("clear");
});

it("실패한 같은 요청을 반복하지 않지만 새 선택이나 설정 변경은 반영한다", () => {
  expect(nextSave(on, null, false, null, false)).toBe("wait");
  expect(nextSave(on, tried, false, "1", false)).toBe("wait");
  expect(nextSave({ ...on }, tried, false, "1", false)).toBe("save");
  expect(nextSave(on, tried, false, "2", false)).toBe("save");
});
