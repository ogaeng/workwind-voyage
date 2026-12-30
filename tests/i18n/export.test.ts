import { spawnSync, type SpawnSyncReturns } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, URL } from "node:url";
import { expect, it } from "vitest";
import { summaryFor } from "../../shared/copy/summary";
import { LOCALES } from "../../shared/copy/locale";
import { language } from "../../shared/generated/language";
import { briefRows } from "../../scripts/i18n/brief";
import { catalogRows, withCatalogText } from "../../scripts/i18n/catalog";
import type { LocaleExport } from "../../scripts/i18n/export";
import { readTranslations } from "../../scripts/i18n/translations";
import type { Value } from "../../shared/copy/patterns";
import { CATALOG } from "../../shared/content";
import { localeRpc } from "../../shared/contracts";
import { languageSettings } from "../../shared/prefs";
import { requestSchema } from "../../orca/protocol";
import outcomes from "../helpers/outcomes.json";

const script = fileURLToPath(new URL("../../scripts/build-content.mjs", import.meta.url));
const root = fileURLToPath(new URL("../../", import.meta.url));
const run = (cwd: string, ...args: string[]) => spawnSync(process.execPath, [script, ...args], { cwd, encoding: "utf8", maxBuffer: 8 * 1024 ** 2 });
const rows = briefRows();
const summaryKey = /^(ports\/[^/]+\/(name|dim)|events\/[^/]+\/pill)$/;
type Review = [string, string, string, "accepted" | "revise"];

function output(result: SpawnSyncReturns<string>): string {
  expect(result.status, result.stderr).toBe(0);
  expect(result.stderr).toBe("");
  return result.stdout;
}

it("한국어 출력은 원문을 정확히 보존하고 다른 언어 자료를 읽지 않는다", () => {
  const dir = mkdtempSync(join(tmpdir(), "voyage-export-ko-"));
  try {
    mkdirSync(join(dir, "locales"));
    copyFileSync(join(root, "locales/brief.ko.json"), join(dir, "locales/brief.ko.json"));
    const exported: LocaleExport = JSON.parse(output(run(dir, "--export", "ko")));
    expect(exported).toStrictEqual({ version: 1, locale: "ko", entries: rows.map(({ key, ko }) => [key, ko]), short: [], places: [] });
    const values = new Map(exported.entries);
    expect(values.get("ui/language/saved")).toBe("저장된 언어: {language}");
    const { ports, events } = summaryFor("ko");
    const expectedSummary = [
      ...ports.flatMap(({ id, name, dim }) => [[`ports/${id}/name`, name], [`ports/${id}/dim`, dim]]),
      ...events.map(({ id, pill }) => [`events/${id}/pill`, pill]),
    ];
    expect(exported.entries.filter(([key]) => summaryKey.test(key))).toStrictEqual(expectedSummary);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

it("전체 승인만 출력하고 입력 파일 순서는 결과를 바꾸지 않는다", () => {
  const dir = mkdtempSync(join(tmpdir(), "voyage-export-"));
  try {
    mkdirSync(join(dir, "locales", "en"), { recursive: true });
    const conceptsFile = join(root, "locales/brief.ko.json");
    copyFileSync(conceptsFile, join(dir, "locales/brief.ko.json"));
    const concepts = JSON.parse(readFileSync(conceptsFile, "utf8")) as [string, string, string, string[]][];
    const glossary = concepts.map(([id]) => [id, "뜻", null, "설명"]);
    const short = [["ports/salt/name", "소금"], ["events/h-smoke/pill", "연기"]];
    const places = [["last/0", 0, "새샛별"], ["rapids", -1, "물"], ["rapids", 0, "새여울"]] as const;
    const values = new Map<string, Value>(rows.map(({ key, ko }, i) => [key, summaryKey.test(key) ? `표시 ${i}` : key === "ui/appName" ? " $&<b>!\n" : ko]));
    const owned = rows.find(({ key }) => key === "ui/port/owned")!;
    values.set(owned.key, [["count"], [owned.ko, `${owned.ko}！`]]);
    const batches = [...new Set(rows.map(({ batch }) => batch))];
    function put(file: string, data: unknown): void {
      writeFileSync(join(dir, "locales", "en", `${file}.json`), JSON.stringify(data));
    }
    function layOut(pilot: boolean, reverse = false): void {
      for (const batch of batches) {
        const entries = rows.filter((row) => row.batch === batch && (!pilot || row.pilot)).map(({ key }) => [key, values.get(key)]);
        put(batch, reverse ? entries.reverse() : entries);
      }
      put("glossary", reverse ? [...glossary].reverse() : glossary);
      put("short", reverse ? [...short].reverse() : short);
      put("places", reverse ? [...places].reverse().map(([id, index, name]) => [id, index, ` \n${name.normalize("NFD")} \n`]) : places);
    }
    function exportEn() { return run(dir, "--export", "en"); }
    function refused(result: SpawnSyncReturns<string>) {
      expect(result.status, result.stderr).not.toBe(0);
      expect(result.stdout).toBe("");
      expect(result.stderr).toMatch(/en/);
    }

    layOut(true);
    const pilot = output(run(dir, "--validate", "en", "pilot"));
    const pilotRows = JSON.parse(pilot) as [string, string, string][];
    expect(pilotRows.map(([key]) => key)).toEqual(rows.filter((row) => row.pilot).map(({ key }) => key));
    put("review", pilotRows.map(([key, source, target]) => [key, source, target, "accepted"]));
    expect(output(run(dir, "--review", "en", "pilot"))).toBe(pilot);
    refused(exportEn());
    layOut(false);
    const review: Review[] = (JSON.parse(output(run(dir, "--validate", "en", "all"))) as Review[]).map(([key, source, target]) => [key, source, target, "accepted"]);
    const languageRow = review.findIndex(([key]) => key === "ui/language/self");
    expect(languageRow).toBeGreaterThanOrEqual(0);
    const first = review[languageRow];
    const rest = review.filter((_, i) => i !== languageRow);
    put("review", rest);
    refused(exportEn());
    put("review", [[first[0], "0".repeat(64), first[2], "accepted"], ...rest]);
    refused(exportEn());
    put("review", [[first[0], first[1], "0".repeat(64), "accepted"], ...rest]);
    refused(exportEn());
    put("review", [[first[0], first[1], first[2], "revise"], ...rest]);
    refused(exportEn());

    put("review", review);
    const bytes = output(exportEn());
    const exported: LocaleExport = JSON.parse(bytes);
    expect(exported).toStrictEqual({ version: 1, locale: "en", entries: [...values], short, places });

    layOut(false, true);
    put("review", [...review].reverse());
    expect(output(exportEn())).toBe(bytes);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}, 15_000);

it("ja 시범 승인은 전체 내보내기에 쓰지 못하고 CLI는 지역 코드와 경로를 거절한다", () => {
  const dir = mkdtempSync(join(tmpdir(), "voyage-tools-ja-"));
  try {
    mkdirSync(join(dir, "locales", "ja"), { recursive: true });
    copyFileSync(join(root, "locales/brief.ko.json"), join(dir, "locales/brief.ko.json"));
    const concepts = JSON.parse(readFileSync(join(dir, "locales/brief.ko.json"), "utf8")) as [string][];
    const put = (file: string, data: unknown) => writeFileSync(join(dir, "locales", "ja", `${file}.json`), JSON.stringify(data));
    const refused = (args: string[], message: RegExp) => {
      const result = run(dir, ...args);
      expect(result.status).toBe(1);
      expect(result.stdout).toBe("");
      expect(result.stderr).toMatch(message);
    };

    refused(["--validate", "ja", "pilot"], /^ja locales\/ja\/world\.json 파일:.*ENOENT/);
    const pilot = rows.filter((row) => row.pilot);
    for (const batch of new Set(rows.map((row) => row.batch))) {
      put(batch, pilot.filter((row) => row.batch === batch).map(({ key, ko }) => [key, ko]));
    }
    put("glossary", concepts.map(([id]) => [id, "◇", null, "◇"]));
    put("short", []);
    put("places", []);
    const validated = output(run(dir, "--validate", "ja", "pilot"));
    const review = JSON.parse(validated) as [string, string, string][];
    expect(review.map(([key]) => key)).toEqual(pilot.map(({ key }) => key));
    put("review", review.map((row) => [...row, "accepted"]));
    expect(output(run(dir, "--review", "ja", "pilot"))).toBe(validated);
    for (const [path, type] of [["frame", "dir"], ["package.json", "file"], ["node_modules", "dir"]] as const) {
      symlinkSync(join(root, path), join(dir, path), type);
    }
    const html = output(run(dir, "--preview", "ja", "pilot"));
    expect(html).toContain('<html lang="ja">');
    expect(html).toContain(`"aria-label":${JSON.stringify(language.ja.title)}`);

    refused(["--export", "ja"], /^ja locales\/ja\/.*번역이 누락되었습니다/);
    for (const invalid of ["ja-JP", "ja_JP", "../ja"]) {
      for (const option of ["--validate", "--review", "--preview"]) {
        refused([option, invalid, "pilot"], /^사용법:/);
      }
      refused(["--export", invalid], /^사용법:/);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

it.each([["ja", true], ["ja-JP", false], ["ja_JP", false], ["../ja", false]])(
  "제품 언어 설정, 본문 RPC, Orca 요청에서 %s 수용 여부는 %s다", (locale, allowed) => {
    expect(languageSettings.schema.safeParse({ locale }).success).toBe(allowed);
    expect(localeRpc.input.safeParse({ locale }).success).toBe(allowed);
    const epoch = "12345678-1234-4234-8234-123456789012";
    const request = { type: "language", stamp: { epoch, seq: 1 }, clientId: epoch, requestId: 1, revision: "r1" };
    expect(requestSchema.safeParse({ ...request, locale }).success).toBe(allowed);
  },
);

it.each(LOCALES.filter((locale) => locale !== "ko"))("%s 전체 번역을 적용해도 옛 일지 번호와 게임 규칙은 그대로다", (locale) => {
  const original = structuredClone(CATALOG);
  const originalRows = catalogRows(CATALOG);
  const values = readTranslations(locale, rows, "all");
  expect(values.size).toBe(rows.length);

  const korean = new Map<string, string>();
  const translatedCopy = new Map<string, string>();
  for (const { key, ko } of originalRows) {
    const value = values.get(key);
    if (typeof value !== "string") throw new Error(`${locale}: ${key}: 정적 번역 문자열이 필요합니다.`);
    korean.set(key, ko);
    translatedCopy.set(key, value);
  }

  const translated = withCatalogText(CATALOG, translatedCopy);
  const translatedRows = catalogRows(translated);
  expect(translatedRows.map(({ key, ko }) => [key, ko])).toStrictEqual([...translatedCopy]);
  expect(withCatalogText(translated, korean)).toStrictEqual(original);
  expect(CATALOG).toStrictEqual(original);

  const originalEvents = new Map(original.events.map((event) => [event.id, event]));
  const translatedEvents = new Map(translated.events.map((event) => [event.id, event]));
  const oldResults = Object.entries(outcomes);
  expect(oldResults).toHaveLength(438);
  for (const [location, ko] of oldResults) {
    const [id, choice, outcome] = location.split("/");
    const key = `events/${id}/choices/${choice}/outcomes/${outcome}/text`;
    expect(originalEvents.get(id)?.choices[Number(choice)]?.outcomes[Number(outcome)]?.text, key).toBe(ko);
    expect(translatedEvents.get(id)?.choices[Number(choice)]?.outcomes[Number(outcome)]?.text, key).toBe(translatedCopy.get(key));
  }
  for (const { id, choices } of original.events) {
    for (const [index, choice] of choices.entries()) {
      if (choice.fight !== undefined) expect(translatedEvents.get(id)?.choices[index]?.outcomes, `${id}/${index}`).toStrictEqual([]);
    }
  }

  const summary = summaryFor(locale);
  expect(summary.ports).toHaveLength(21);
  expect(summary.events).toHaveLength(90);
  expect(summary.ports.map(({ id, name, dim }) => ({ id, name, dim }))).toStrictEqual(
    translated.ports.map(({ id, name, dim }) => ({ id, name, dim })),
  );
  expect(summary.events.map(({ id, pill }) => ({ id, pill }))).toStrictEqual(
    translated.events.map(({ id, pill }) => ({ id, pill })),
  );
});
