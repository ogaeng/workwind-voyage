import { expect, it } from "vitest";
import { createFormatter, parts, render } from "../../shared/copy/format";
import { numberForm } from "../../shared/copy/patterns";
import { checkMessage, type MessageRow } from "../../scripts/i18n/messages";

const row: MessageRow = {
  key: "ui/test/count", ko: "{port}까지 {minutes}분", source: "shared/text.ts", speaker: "화면", surface: "알약",
  context: "남은 항해 시간", limit: "한 줄",
  slots: {
    port: { kind: "text", example: "항구이", meaning: "도착할 항구 이름" },
    minutes: { kind: "count", example: 0, meaning: "남은 분 수" },
  },
};

it("어순과 반복을 허용하고 값 안의 기호는 다시 읽지 않는다", () => {
  expect(render(row.ko, { port: "{minutes}$&<b>", minutes: 2 })).toBe("{minutes}$&<b>까지 2분");
  expect(render(" {minutes}!\n{port} > {port} ", { port: "$&{minutes}", minutes: 2 })).toBe(" 2!\n$&{minutes} > $&{minutes} ");
  expect(render("  정적 문구\n ", {})).toBe("  정적 문구\n ");
  expect(render("{word}", { word: " \n " })).toBe(" \n ");
});

it("고정 문장을 나누고 인접한 자리와 끝 공백을 유지한다", () => {
  const pattern = "{a}{b}에서 ";
  const format = createFormatter();
  expect(format.parts(pattern)).toStrictEqual([{ slot: "a" }, { slot: "b" }, "에서 "]);
  expect(format.render(pattern, { a: "!", b: 0 })).toBe("!0에서 ");
  expect(format.render(pattern, { a: "?", b: 2 })).toBe("?2에서 ");
});

it.each(["{}", "{port", "port}", "{{port}}", "{x.y}", "{x y}", "{Port}"])("잘못된 자리 표기 %s를 거부한다", (pattern) => {
  expect(() => parts(pattern)).toThrow();
  expect(() => checkMessage(row, pattern)).toThrow(row.key);
});

it("현재 문장에 없는 자리나 빠진 자리를 키와 함께 알린다", () => {
  checkMessage(row, "{minutes} {port}{port}");
  expect(() => checkMessage(row, "{port} {minutes} {good}")).toThrow(`${row.key}: Unknown slot {good}`);
  expect(() => checkMessage(row, "{port}")).toThrow(`${row.key}: Missing slot {minutes}`);
  expect(() => render("{port}", {})).toThrow("Missing value for {port}");
  expect(() => render("{constructor}", {})).toThrow("Missing value for {constructor}");
});

it("원문·출처·제약·자리 정보가 비었거나 예시가 종류에 맞지 않으면 거부한다", () => {
  for (const bad of [{ ko: "  " }, { source: "" }, { limit: "\n" }]) {
    expect(() => checkMessage({ ...row, ...bad }, row.ko)).toThrow(row.key);
  }
  for (const bad of [
    { meaning: " " }, { example: undefined }, { example: 1.5 }, { example: -1 }, { example: NaN }, { example: "1" },
  ]) {
    const invalid = { ...row, slots: { ...row.slots, minutes: { ...row.slots.minutes, ...bad } } } as MessageRow;
    expect(() => checkMessage(invalid, row.ko)).toThrow(`${row.key}:`);
  }
});

it("영어에서만 1을 별도 수량형으로 분류한다", () => {
  const examples = [0, 1, 2, 1001];
  expect(examples.map((n) => numberForm(n, "one-other"))).toEqual(["other", "one", "other", "other"]);
  expect(examples.map((n) => numberForm(n, "other"))).toEqual(["other", "other", "other", "other"]);
});
