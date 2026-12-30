import { beforeAll, describe, expect, it } from "vitest";
import { copyLayout } from "../../frame/generated/copy-shape";
import { MAX_BUNDLE_BYTES, readBundle } from "../../shared/copy/bundle";
import { LOCALES } from "../../shared/copy/locale";
import { patternFor } from "../../shared/copy/patterns";
import { locales } from "../../server/generated/locales";

type Fixture = {
  version: number; locale: string; layout: string;
  entries: [string, unknown][]; short: [string, string][]; places: [string, number, string][];
};
const parse = (json: string) => JSON.parse(json) as Fixture;
const indexOf = (entries: Fixture["entries"], key: string) => {
  const index = entries.findIndex(([k]) => k === key);
  if (index < 0) throw new Error(`Missing fixture key: ${key}`);
  return index;
};

it.each(LOCALES)("%s 본문은 UTF-8 한도 안에서 원래 순서대로 읽힌다", (locale) => {
  const json = locales[locale];
  expect(Buffer.byteLength(json)).toBeLessThanOrEqual(MAX_BUNDLE_BYTES);
  const bundle = readBundle(json, locale);
  expect(bundle).toEqual(parse(json));
  expect(bundle.layout).toBe(copyLayout);
  expect(bundle.locale).toBe(locale);
});

it.each(LOCALES)("%s 묶음에서 키를 빼거나 추가하거나 순서를 바꾸면 읽지 않는다", (locale) => {
  const json = locales[locale];
  const attempts: ((bundle: Fixture) => void)[] = [
    ({ entries }) => { entries.splice(0, 1); },
    ({ entries }) => { entries.push(["unknown", "글"]); },
    ({ entries }) => { entries[1][0] = entries[0][0]; },
    ({ entries }) => { [entries[0], entries[1]] = [entries[1], entries[0]]; },
    ({ entries }) => { entries[0][0] = "__proto__"; },
    ({ entries }) => { entries[0][1] = "  \n"; },
  ];
  for (const corrupt of attempts) {
    const bundle = parse(json);
    corrupt(bundle);
    expect(() => readBundle(JSON.stringify(bundle), locale)).toThrow();
  }
});

it("판, 코드, 필드, 손상 JSON을 확인하고 1MiB는 코드 단위가 아닌 UTF-8로 잰다", () => {
  const good = locales.ko;
  const bundle = parse(good);
  expect(() => readBundle(good, "en")).toThrow();
  expect(() => readBundle("{", "ko")).toThrow();
  expect(() => readBundle(JSON.stringify({ ...bundle, version: 0 }), "ko")).toThrow();
  expect(() => readBundle(JSON.stringify({ ...bundle, layout: "previous" }), "ko")).toThrow();
  expect(() => readBundle(JSON.stringify({ ...bundle, locale: "ko-KR" }), "ko")).toThrow();
  expect(() => readBundle(JSON.stringify({ ...bundle, extra: [] }), "ko")).toThrow();
  expect(() => readBundle(good.replace('"version":1', '"version":1,"version":1'), "ko")).toThrow();
  expect(() => readBundle(good.padEnd(good.length + MAX_BUNDLE_BYTES - Buffer.byteLength(good)), "ko")).not.toThrow();
  const index = indexOf(bundle.entries, "ports/salt/name");
  bundle.entries[index][1] = "값".repeat(MAX_BUNDLE_BYTES / 3);
  const bad = JSON.stringify(bundle);
  expect(bad.length).toBeLessThan(MAX_BUNDLE_BYTES);
  expect(Buffer.byteLength(bad)).toBeGreaterThan(MAX_BUNDLE_BYTES);
  expect(() => readBundle(bad, "ko")).toThrow(/1 MiB/);
});

describe("치환 자리와 수량형", () => {
  const key = "ui/port/need/short";
  const forms = ["① {n}/{have}/{missing}", "② {n}/{have}/{missing}", "③ {n}/{have}/{missing}", "④ {n}/{have}/{missing}"];
  let en: Fixture;
  beforeAll(() => { en = parse(locales.en); });

  it("영어 수량 자리를 선언 순서로 읽고 0부터 3번 문장을 고른다", () => {
    const bundle = structuredClone(en);
    const index = indexOf(bundle.entries, key);
    bundle.entries[index][1] = [["n", "have"], forms];
    const value = readBundle(JSON.stringify(bundle), "en").entries[index][1];
    expect([[1, 1], [1, 2], [0, 1], [1001, 2]].map(([n, have]) => patternFor(value, { n, have }))).toEqual(forms);
  });

  it.each([
    "{n}", "{n}/{have}/{other}", "{n}/{have}/{missing}/{missing}", "{n}/{have}/{{missing}}",
    [["have", "n"], forms], [["n", "n"], forms], [["unknown"], forms.slice(0, 2)],
    [["n", "have"], forms.slice(1)], [["n", "have"], [forms[0], ...forms.slice(0, 3)]],
  ].map((value) => ({ value })))("잘못된 자리나 수량형을 거부한다: $value", ({ value }) => {
    const bundle = structuredClone(en);
    bundle.entries[indexOf(bundle.entries, key)][1] = value;
    expect(() => readBundle(JSON.stringify(bundle), "en")).toThrow();
  });

  it("영어 이외의 묶음에서는 수량형을 사용할 수 없다", () => {
    const bundle = parse(locales.ko);
    bundle.entries[indexOf(bundle.entries, key)][1] = [["n", "have"], forms];
    expect(() => readBundle(JSON.stringify(bundle), "ko")).toThrow();
  });
});

it("약칭 위치·중복·치환 자리와 지명 예외의 번호·정규형·완성 이름을 검사한다", () => {
  const ko = parse(locales.ko);
  const invalidShorts = [
    [["ports/salt/text", "본문" ]], [["ui/port/owned", "수량"]], [["ports/salt/name", "{name}"]],
    [["ports/salt/name", "이름"], ["ports/salt/name", "이름"]],
  ];
  for (const short of invalidShorts) expect(() => readBundle(JSON.stringify({ ...ko, short }), "ko")).toThrow();
  const good: Fixture["places"] = [["rapids", -1, "물"], ["rapids", 0, "샛별"], ["rapids", 1, "별빛"]];
  expect(readBundle(JSON.stringify({ ...ko, places: good }), "ko").places).toEqual(good);
  const invalidPlaces = [
    [["unknown", 0, "물"]], [["rapids", 40, "물"]], [["last/2", 12, "물"]], [["rapids", -2, "물"]],
    [["rapids", 0, "{n}"]], [["rapids", -1, "가나다라마"]], [["rapids", 0, "가나다라마바사아자"]],
    [["rapids", 0, "가".normalize("NFD")]], [["rapids", 0, "별빛"], ["rapids", 1, "별빛"]],
    [["rapids", 0, "별빛"], ["rapids", 0, "샛별"]], [["rapids", 1, "별빛"], ["rapids", 0, "샛별"]],
  ];
  for (const places of invalidPlaces) expect(() => readBundle(JSON.stringify({ ...ko, places }), "ko")).toThrow();
});
