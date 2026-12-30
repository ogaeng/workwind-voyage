import { buildSync } from "esbuild";
import { expect, it } from "vitest";
import { copyKeys, copyShape } from "../../frame/generated/copy-shape";
import { locales } from "../../server/generated/locales";
import { CATALOG } from "../../shared/content";
import { GUIDE } from "../../shared/content/lines";
import { readBundle } from "../../shared/copy/bundle";
import { LOCALES } from "../../shared/copy/locale";
import { storyKo } from "../../shared/copy/story-ko";
import { frameRules, gameRules } from "../../shared/generated/game-rules";
import { summaryFor } from "../../shared/copy/summary";
import { language } from "../../shared/generated/language";
import { briefRows } from "../../scripts/i18n/brief";
import { exportLocale } from "../../scripts/i18n/export";
import { runtimeFiles } from "../../scripts/i18n/runtime";
import { rulesOf } from "../../scripts/i18n/rules";
import jaUi from "../../locales/ja/ui.json";
import outcomes from "../helpers/outcomes.json";

const rows = briefRows();
const hostOnly = new Set([
  "ui/openVoyage", "ui/openVoyageTab", "ui/buttons/reopen",
  "ui/label/docked", "ui/label/arrived", "ui/label/sailing", "ui/label/fighting",
]);

it.each(LOCALES)("%s 본문과 선택·요약 글을 같은 승인 자료에서 분리한다", (locale) => {
  const exported = exportLocale(locale, rows);
  const raw = locales[locale];
  expect(Buffer.byteLength(raw)).toBeLessThanOrEqual(1024 ** 2);
  const built = readBundle(raw, locale);
  const values = new Map(exported.entries);
  const frameOnly = ([key]: readonly [string, unknown]) => !hostOnly.has(key) && !key.startsWith("ui/language/");
  expect(built.entries).toEqual(exported.entries.filter(frameOnly));
  expect(built.short).toEqual(exported.short.filter(frameOnly));
  expect(built.places).toEqual(exported.places);
  expect([...copyKeys()]).toEqual(built.entries.map(([key]) => key));
  expect(Object.entries(language[locale]).map(([key, value]) => [`ui/language/${key}`, value])).toEqual(
    exported.entries.filter(([key]) => key.startsWith("ui/language/")),
  );

  const summary = summaryFor(locale);
  const short = new Map(exported.short);
  expect(summary.ports).toHaveLength(21);
  expect(summary.events).toHaveLength(90);
  for (const { id, name, dim, shortName, shortDim } of summary.ports) {
    const key = `ports/${id}`;
    expect([name, dim, shortName, shortDim]).toEqual([values.get(`${key}/name`), values.get(`${key}/dim`), short.get(`${key}/name`), short.get(`${key}/dim`)]);
  }
  for (const { id, pill, shortPill } of summary.events) {
    const key = `events/${id}/pill`;
    expect([pill, shortPill]).toEqual([values.get(key), short.get(key)]);
  }
});

it("일본어 이름과 약칭이 승인 자료 그대로 배포된다", () => {
  const ui = new Map(jaUi.map(([key, value]) => [key, value]));
  expect(language.ja.self).toBe(ui.get("ui/language/self"));
  expect(summaryFor("ja").T.appName).toBe(ui.get("ui/appName"));
  expect(exportLocale("ja", rows).short).toHaveLength(36);
});

it("화면 구조가 항구 대사·별칭·선택 결과 번호·길잡이·지난 이야기의 원본 규격을 유지한다", () => {
  expect(copyShape.catalog.ports).toEqual(CATALOG.ports.map(({ id, again }) => ({ id, again: again.length })));
  expect(copyShape.catalog.discoveries).toEqual(CATALOG.discoveries.map(({ id, tale, tail }) => ({ id, tale: tale !== undefined, tail: tail !== undefined })));
  expect(copyShape.catalog.events).toEqual(CATALOG.events.map(({ id, choices }) => ({ id, outcomes: choices.map(({ outcomes }) => outcomes.length) })));
  expect(copyShape.catalog.foes).toEqual(CATALOG.foes.map(({ id }) => id));
  expect(copyShape.guide).toEqual(GUIDE.map(({ id, grade }) => grade === undefined ? { id } : { id, grade }));
  expect(copyShape.storyLines).toEqual(storyKo.lines.map((lines) => lines.map(({ ko: _ko, ...format }) => format)));
  const ko = new Map(readBundle(locales.ko, "ko").entries);
  for (const [loc, text] of Object.entries(outcomes)) {
    const [id, choice, result] = loc.split("/");
    expect(ko.get(`events/${id}/choices/${choice}/outcomes/${result}/text`), loc).toBe(text);
  }
});

it("생성 판은 문구가 아니라 연결 규격을 따르고 원문을 프레임 구조에 싣지 않는다", () => {
  const { files, json } = runtimeFiles();
  expect(json).toEqual(locales);
  const shape = files["frame/generated/copy-shape.ts"];
  const world = rows.find(({ key }) => key === "ports/salt/text")!;
  const story = rows.find(({ key }) => key === "story/0/0")!;
  for (const { ko, sourceHash } of [world, story]) {
    expect(shape).not.toContain(ko);
    expect(shape).not.toContain(sourceHash);
  }
});

it("프레임 규칙에서 구형 입항 후보는 번들에 남지 않는다", () => {
  const { naming, ...rest } = gameRules;
  expect(naming.last).toEqual(CATALOG.naming.last);
  expect(frameRules).toEqual(rest);
  expect(gameRules).toEqual(rulesOf(CATALOG));
  const { outputFiles } = buildSync({
    stdin: { contents: 'export { frameRules } from "./shared/generated/game-rules";', resolveDir: process.cwd() },
    bundle: true, format: "esm", write: false, minify: true, charset: "utf8",
  });
  expect(outputFiles[0].text).not.toContain(naming.last[0][0]);
});
