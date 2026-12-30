import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { BriefRow } from "../../scripts/i18n/brief";
import { checkReview, reviewRows } from "../../scripts/i18n/review";
import { loadTranslations, readTranslations, type Scope, type Target } from "../../scripts/i18n/translations";
import { patternFor } from "../../shared/copy/patterns";

const count = { kind: "count", example: 1, meaning: "수량" } as const;
const text = { kind: "text", example: "항구", meaning: "장소" } as const;
const row = (key: string, batch: string, pilot: boolean, ko: string, slots: BriefRow["slots"] = {}): BriefRow => ({
  key, batch, pilot, ko, slots, speaker: "화자", surface: "화면", context: "상황", source: "원문", limit: "제약", related: [], concepts: [], sourceHash: "해시",
});
const rows = [
  row("ui/port/owned", "ui", true, "{count}", { count }),
  row("ui/port/need/short", "ui", true, "{n}/{have}/{missing}", { n: count, have: count, missing: count }),
  row("ui/chart/exitLabel", "ui", true, "{from}{destination}", { from: text, destination: text }),
  row("ui/port/buy", "ui", true, "구매"),
  row("ports/salt/name", "world", false, "항구"),
  row("ports/salt/text", "world", false, "본문"),
];
let root: string;
const put = (file: string, value: unknown, locale: Target = "en") => writeFileSync(join(root, "locales", locale, `${file}.json`), JSON.stringify(value));
const entries = () => rows.filter((r) => r.batch === "ui").map((r) => [r.key, r.ko]);
const conceptIds = Array.from({ length: 34 }, (_, i) => `개념${i}`);
const glossary = () => conceptIds.map((id) => [id, "기본", null, "설명"]);

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "voyage-translations-"));
  vi.spyOn(process, "cwd").mockReturnValue(root);
  for (const locale of ["en", "zh-Hans", "zh-Hant", "ja"] as const) {
    mkdirSync(join(root, "locales", locale), { recursive: true });
    for (const file of ["world", "events", "people", "goods", "guide", "legacy", "ui", "short", "places"]) put(file, [], locale);
    put("ui", entries(), locale);
  }
  put("../brief.ko", conceptIds.map((id) => [id, "뜻", "구분", []]));
  put("glossary", glossary());
});
afterEach(() => {
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

it("전체 파일에서 시범을 다시 읽고 문장의 공백과 구분자를 유지한다", () => {
  put("world", [["ports/salt/text", "본문"], ["ports/salt/name", "항구"]]);
  put("ui", [...entries().slice(0, -1), ["ui/port/buy", "  구매 ·\n "]]);
  const pilot = readTranslations("en", rows, "pilot");
  const all = readTranslations("en", rows, "all");
  expect([...pilot.keys()]).toEqual(rows.filter((r) => r.pilot).map((r) => r.key));
  expect([...all.keys()]).toEqual(rows.map((r) => r.key));
  expect(all.get("ui/port/buy")).toBe("  구매 ·\n ");
});

it.each<[unknown, RegExp]>([
  [["없는/키", "글"], /en.*world\.json.*없는\/키/],
  [["ports/salt/name", "중복"], /en.*world\.json.*ports\/salt\/name.*중복/],
  [["ui/port/buy", "다른 묶음"], /en.*world\.json.*ui\/port\/buy.*ui\.json/],
])("시범에서도 파일 소속·키·중복을 확인한다: %j", (invalid, message) => {
  put("world", [["ports/salt/name", "항구"], invalid]);
  expect(() => readTranslations("en", rows, "pilot")).toThrow(message);
});

it("누락, 손상 JSON, 언어와 범위 오류를 고정 경로에서 구분한다", () => {
  expect(() => readTranslations("en", rows, "all")).toThrow(/en.*world\.json.*ports\/salt\/name.*누락/);
  writeFileSync(join(root, "locales", "en", "ui.json"), "[");
  expect(() => readTranslations("en", rows, "pilot")).toThrow(/en.*ui\.json.*JSON/);
  expect(() => readTranslations("../ko" as Target, rows, "pilot")).toThrow(/언어/);
  expect(() => readTranslations("en", rows, "../all" as Scope)).toThrow(/범위/);
});

it.each<[unknown, RegExp]>([
  [" \n ", /Blank pattern/],
  [9, /문자열/],
  [{ value: "{count}", cost: 1 }, /문자열/],
  ["{{count}}", /Invalid slot/],
  ["{other}", /Unknown slot/],
  ["수량", /Missing slot/],
  [[[], ["{count}"]], /수량 자리/],
  [[['count', 'count'], ["{count}", "{count}", "{count}", "{count}"]], /수량 자리/],
  [[['count'], ["{count}"]], /조합/],
  [[['count'], ["{count}", "수량"]], /Missing slot/],
  ["{count}{count}", /한 번/],
])("변형과 자리 계약을 검사한다: %j", (invalid, message) => {
  put("ui", [["ui/port/owned", invalid], ...entries().slice(1)]);
  expect(() => readTranslations("en", rows, "pilot")).toThrow(message);
});

it("해도 양쪽과 두 수량의 자리 순서를 검증하고 정수로 변형을 고른다", () => {
  const key = "ui/port/need/short";
  const forms = ["◇{n}/{have}/{missing}", "○{have}/{n}/{missing}", "△{n}/{missing}/{have}", "□{have}/{missing}/{n}"];
  put("ui", entries().map(([k, value]) => [k, k === key ? [["n", "have"], forms] : value]));
  const pattern = readTranslations("en", rows, "pilot").get(key)!;
  expect([[1, 1], [1, 2], [0, 1], [1001, 2]].map(([n, have]) => patternFor(pattern, { n, have }))).toEqual(forms);
  put("ui", entries().map(([k, value]) => [k, k === key ? [["have", "n"], forms] : value]));
  expect(() => readTranslations("en", rows, "pilot")).toThrow(/수량 자리/);
  put("ui", entries().map(([k, value]) => [k, k === key ? [["n", "have"], [...forms.slice(0, 3), "{have}/{missing}/{n}/{missing}"]] : value]));
  expect(() => readTranslations("en", rows, "pilot")).toThrow(/need\/short.*\{missing\}.*한 번/);
  put("ui", entries().map(([k, value]) => [k, k === "ui/chart/exitLabel" ? "{destination}{from}{destination}" : value]));
  expect(() => readTranslations("en", rows, "pilot")).toThrow(/destination.*한 번/);
});

it.each(["zh-Hans", "zh-Hant", "ja"] as const)("%s는 영어식 수량 변형을 받지 않는다", (locale) => {
  put("ui", [["ui/port/owned", [["count"], ["{count}", "{count}"]]], ...entries().slice(1)], locale);
  expect(() => readTranslations(locale, rows, "pilot")).toThrow(/수량 변형/);
});

it("ja 시범은 단일 수량 문구를 읽고 자료 누락과 잘못된 대상 코드를 구분한다", () => {
  put("glossary", glossary(), "ja");
  const { values } = loadTranslations("ja", rows, "pilot");
  expect([...values]).toEqual(entries());
  const quantity = values.get("ui/port/owned")!;
  expect([0, 1, 2, 1001].map((n) => patternFor(quantity, { count: n }))).toEqual(Array(4).fill("{count}"));

  rmSync(join(root, "locales", "ja", "world.json"));
  expect(() => loadTranslations("ja", rows, "pilot")).toThrow(/ja locales\/ja\/world\.json 파일:.*ENOENT/);
  for (const invalid of ["ja-JP", "../ja"]) {
    expect(() => loadTranslations(invalid as Target, rows, "pilot")).toThrow(/지원하지 않는 번역 언어/);
  }
});

it("시범에도 모든 용어를 요구하고 약칭에서 본문·동적 이름·중복을 거부한다", () => {
  put("glossary", glossary().slice(1));
  expect(() => loadTranslations("en", rows, "pilot")).toThrow(/glossary\.json.*개념0.*누락/);
  put("glossary", glossary());
  put("short", [["ports/salt/name", "짧음"], ["ui/port/buy", "삼"]]);
  expect([...loadTranslations("en", rows, "pilot").short]).toEqual([["ui/port/buy", "삼"]]);
  put("short", [["ports/salt/text", "본문 축약"]]);
  expect(() => loadTranslations("en", rows, "pilot")).toThrow(/short\.json.*ports\/salt\/text/);
  put("short", [["ui/port/owned", "수량 축약"]]);
  expect(() => loadTranslations("en", rows, "pilot")).toThrow(/short\.json.*ui\/port\/owned/);
  put("short", [["ports/salt/name", "짧음"], ["ports/salt/name", "중복"]]);
  expect(() => loadTranslations("en", rows, "pilot")).toThrow(/short\.json.*ports\/salt\/name.*중복/);
});

it("시범 예외는 시범 조합과 소진에 두고, 전체 승인 뒤에도 다시 시범을 검수한다", () => {
  const names = [
    row("naming/heads/0", "legacy", true, "해"),
    row("discoveries/rapids/tail", "world", true, "여울"),
    row("naming/heads/1", "legacy", false, "달"),
    row("discoveries/shadow/tail", "world", false, "섬"),
  ].map((r) => ({ ...r, sourceHash: "a".repeat(64) }));
  put("legacy", [["naming/heads/0", "해"]]);
  put("world", [["discoveries/rapids/tail", "여울"]]);
  put("ui", []);
  const approvedPlaces = [["rapids", -1, "여울"], ["rapids", 0, "별여울"]];
  put("places", approvedPlaces);
  const pilot = reviewRows("en", names, "pilot", loadTranslations("en", names, "pilot"));
  put("review", pilot.map((r) => [...r, "accepted"]));
  put("legacy", [["naming/heads/0", "해"], ["naming/heads/1", "달"]]);
  put("places", [...approvedPlaces, ["rapids", 1, "달빛"], ["shadow", -1, "섬"]]);
  checkReview("en", names, "pilot", loadTranslations("en", names, "pilot"));
  put("world", [["discoveries/rapids/tail", "여울"], ["discoveries/shadow/tail", "섬"]]);
  put("places", [...approvedPlaces, ["rapids", 1, "달빛"], ["shadow", 0, "빛섬"]]);
  const all = reviewRows("en", names, "all", loadTranslations("en", names, "all"));
  expect(all.slice(0, 2)).toEqual(pilot);
  const scoped = loadTranslations("en", names, "pilot");
  expect([...scoped.values.keys()]).toEqual(pilot.map(([key]) => key));
  put("review", all.map((r) => [...r, "accepted"]));
  checkReview("en", names, "pilot", scoped);
  put("places", [...approvedPlaces, ["rapids", 1, "해오름"], ["shadow", 0, "빛섬"]]);
  checkReview("en", names, "pilot", loadTranslations("en", names, "pilot"));
  expect(() => checkReview("en", names, "all", loadTranslations("en", names, "all"))).toThrow(/naming\/heads\/1.*번역/);
  put("places", [...approvedPlaces, ["rapids", 1, "달빛"], ["shadow", 0, "달섬"]]);
  checkReview("en", names, "pilot", loadTranslations("en", names, "pilot"));
  expect(() => checkReview("en", names, "all", loadTranslations("en", names, "all"))).toThrow(/discoveries\/shadow\/tail.*번역/);
  put("places", [["rapids", -1, "여울"], ["rapids", 0, "새여울"], ["shadow", 0, "빛섬"]]);
  expect(() => checkReview("en", names, "pilot", loadTranslations("en", names, "pilot"))).toThrow(/naming\/heads\/0.*번역/);
  put("places", [["rapids", -1, "물"], ["rapids", 0, "별여울"], ["shadow", 0, "빛섬"]]);
  expect(() => checkReview("en", names, "pilot", loadTranslations("en", names, "pilot"))).toThrow(/discoveries\/rapids\/tail.*번역/);
});
