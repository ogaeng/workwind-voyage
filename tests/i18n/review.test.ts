import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { BriefRow } from "../../scripts/i18n/brief";
import { checkReview, reviewRows } from "../../scripts/i18n/review";
import type { TranslationSet } from "../../scripts/i18n/translations";
import type { Value } from "../../shared/copy/patterns";

const row = (key: string, concepts: string[] = [], pilot = true): BriefRow => ({
  key, batch: "ui", pilot, ko: "원문", slots: {}, speaker: "화자", surface: "화면", context: "설명", source: "원본", limit: "제약", related: [], concepts, sourceHash: "0".repeat(64),
});
const rows = [row("ui/port/buy", ["trade"]), row("ui/port/owned", ["trade"]), row("ports/salt/name"), row("naming/heads/0"), row("discoveries/rapids/tail"), row("naming/heads/1", [], false), row("discoveries/shadow/tail", [], false)];
const values: [string, Value][] = [
  ["ui/port/buy", "거래"], ["ui/port/owned", [["count"], ["{count}개", "{count}그릇"]]], ["ports/salt/name", "항구"],
  ["naming/heads/0", "해"], ["discoveries/rapids/tail", "여울"], ["naming/heads/1", "달"], ["discoveries/shadow/tail", "섬"],
];
const fixture = (): TranslationSet => ({
  values: new Map(values), short: new Map([["ui/port/buy", "삼"]]), places: [["rapids", -1, "물"], ["shadow", 0, "낮섬"]],
  glossary: new Map([["trade", ["거래", null, "설명"]], ["weather", ["날씨", null, "설명"]]]),
});
let root: string;
const path = () => join(root, "locales", "en", "review.json");
const record = (approval: unknown) => writeFileSync(path(), JSON.stringify(approval));
const accepted = (data: TranslationSet) => reviewRows("en", rows, "all", data).map((r) => [...r, "accepted"]);

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "voyage-review-"));
  mkdirSync(join(root, "locales", "en"), { recursive: true });
  mkdirSync(join(root, "locales", "ja"), { recursive: true });
  vi.spyOn(process, "cwd").mockReturnValue(root);
});
afterEach(() => {
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

it("검증 출력을 승인으로 인정하지 않고 기록을 만들거나 고치지 않는다", () => {
  const data = fixture(), proposal = reviewRows("en", rows, "all", data);
  expect(proposal.find(([key]) => key === "ui/port/buy")).toEqual(["ui/port/buy", "0".repeat(64), expect.stringMatching(/^[\da-f]{64}$/)]);
  expect(() => checkReview("en", rows, "pilot", data)).toThrow(/en.*review\.json/);
  record(proposal);
  expect(() => checkReview("en", rows, "pilot", data)).toThrow(/review\.json.*ui\/port\/buy.*판정/);
  expect(JSON.parse(readFileSync(path(), "utf8"))).toEqual(proposal);
});

it("전체 승인 기록에서도 시범을 읽고, 초안 변경 및 원문 설명 변경을 거부한다", () => {
  const data = fixture(), approval = accepted(data);
  record(approval.slice().reverse());
  checkReview("en", rows, "all", data);
  checkReview("en", rows, "pilot", data);
  const editedRows = rows.map((r) => r.key === "ui/port/buy" ? { ...r, context: "바뀐 설명", sourceHash: "1".repeat(64) } : r);
  expect(() => checkReview("en", editedRows, "pilot", data)).toThrow(/ui\/port\/buy.*원문/);
  data.values.set("ui/port/owned", [["count"], ["{count}개", "{count}묶음"]]);
  expect(() => checkReview("en", rows, "pilot", data)).toThrow(/ui\/port\/owned.*번역/);
});

it.each<[string, (r: unknown[][]) => unknown[][]]>([
  ["중복", (r) => r.concat([r[0]])],
  ["누락", (r: unknown[][]) => r.slice(1)],
  ["미승인", (r: unknown[][]) => [[...r[0].slice(0, 3), "revise"], ...r.slice(1)]],
  ["판정", (r: unknown[][]) => [[...r[0].slice(0, 3), "임의"], ...r.slice(1)]],
  ["없는 키", (r: unknown[][]) => [["없는/키", ...r[0].slice(1)], ...r.slice(1)]],
])("%s 검수 기록을 거부한다", (reason, change) => {
  const data = fixture();
  record(change(accepted(data)));
  expect(() => checkReview("en", rows, "pilot", data)).toThrow(new RegExp(`review\\.json.*${reason}`));
});

it("새 언어 안내는 전체에서만 승인이 필요하며 낡은 문구는 거부한다", () => {
  const key = "ui/language/offline";
  const all = [...rows, row(key, [], false)];
  const data = fixture();
  data.values.set(key, "원문");
  record(accepted(data));
  checkReview("en", all, "pilot", data);
  expect(() => checkReview("en", all, "all", data)).toThrow(/ui\/language\/offline/);
  record(reviewRows("en", all, "all", data).map((entry) => [...entry, "accepted"]));
  checkReview("en", all, "all", data);
  data.values.set(key, "수정");
  expect(() => checkReview("en", all, "all", data)).toThrow(/ui\/language\/offline.*번역/);
});

it("ja 시범은 미승인 자료와 완성 지명이 달라진 검수 기록을 거부한다", () => {
  const data = fixture();
  data.values.set("ui/port/owned", "{count}");
  const path = join(root, "locales", "ja", "review.json");
  const proposal = reviewRows("ja", rows, "pilot", data);
  writeFileSync(path, JSON.stringify(proposal));
  expect(() => checkReview("ja", rows, "pilot", data)).toThrow(/ja.*review\.json.*판정/);
  writeFileSync(path, JSON.stringify(proposal.map((r) => [...r, "accepted"])));
  checkReview("ja", rows, "pilot", data);
  data.places.push(["rapids", 0, "별여울"]);
  expect(() => checkReview("ja", rows, "pilot", data)).toThrow(/ja.*naming\/heads\/0.*번역 해시/);
});

it("연결된 용어·약칭·완성 지명과 소진 꼬리말만 승인 해시를 바꾼다", () => {
  const data = fixture();
  const baseline = reviewRows("en", rows, "all", data);
  record(baseline.map((r) => [...r, "accepted"]));
  const changed = () => reviewRows("en", rows, "all", data).filter((r, i) => r[2] !== baseline[i][2]).map(([key]) => key);
  data.glossary.set("weather", ["바람", "풍", "설명"]);
  expect(changed()).toEqual([]);
  data.glossary.set("trade", ["거래", null, "검수 참고 수정"]);
  expect(changed()).toEqual(["ui/port/buy", "ui/port/owned"]);
  expect(() => checkReview("en", rows, "pilot", data)).toThrow(/ui\/port\/buy.*번역/);
  data.glossary.set("trade", ["거래", "장사", "설명"]);
  expect(changed()).toEqual(["ui/port/buy", "ui/port/owned"]);
  data.glossary.set("trade", ["거래", null, "설명"]);
  data.short.delete("ui/port/buy");
  expect(changed()).toEqual(["ui/port/buy"]);
  data.short.set("ui/port/buy", "삼");
  data.places.push(["rapids", 0, "달여울"]);
  expect(changed()).toEqual(["naming/heads/0", "discoveries/rapids/tail"]);
  data.places.pop();
  data.places[0][2] = "빛";
  expect(changed()).toEqual(["discoveries/rapids/tail"]);
  expect(reviewRows("zh-Hans", rows, "all", fixture())[0][2]).not.toBe(baseline[0][2]);
});
