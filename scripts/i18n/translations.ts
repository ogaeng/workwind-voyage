import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isLocale, type Locale } from "../../shared/copy/locale";
import { checkValue, isShortText, type Value } from "../../shared/copy/patterns";
import type { BriefRow } from "./brief";
import { placeNames, type PlaceException } from "./place-names";

export type Target = Exclude<Locale, "ko">;
export type Scope = "pilot" | "all";
export type TranslationSet = {
  values: Map<string, Value>;
  short: Map<string, string>;
  places: PlaceException[];
  glossary: Map<string, [string, string | null, string]>;
};

const batches = ["world", "events", "people", "goods", "guide", "legacy", "ui"] as const;
type LocaleFile = typeof batches[number] | "short" | "places" | "glossary" | "review";
const hasText = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;

export function isTarget(value: unknown): value is Target {
  return isLocale(value) && value !== "ko";
}

export function requestedRows(locale: Target, rows: readonly BriefRow[], scope: Scope): readonly BriefRow[] {
  if (!isTarget(locale)) throw new Error(`${locale}: 지원하지 않는 번역 언어입니다`);
  if (scope !== "all" && scope !== "pilot") throw new Error(`${locale}: 지원하지 않는 검증 범위 ${scope}`);
  return scope === "all" ? rows : rows.filter(({ pilot }) => pilot);
}

export function fileError(locale: Target, file: string, key: string, detail: string): never {
  throw new Error(`${locale} ${file} ${key}: ${detail}`);
}

function jsonRows(locale: Target, path: string): unknown[] {
  let contents: string;
  try { contents = readFileSync(join(process.cwd(), path), "utf8"); }
  catch (error) { return fileError(locale, path, "파일", `읽을 수 없습니다 (${(error as NodeJS.ErrnoException).code ?? "읽기 오류"})`); }
  let data: unknown;
  try { data = JSON.parse(contents); }
  catch { return fileError(locale, path, "파일", "손상된 JSON입니다"); }
  if (!Array.isArray(data)) fileError(locale, path, "파일", "JSON 배열이 필요합니다");
  return data;
}

export const localeFile = (locale: Target, file: LocaleFile): string => `locales/${locale}/${file}.json`;

export function readLocaleFile(locale: Target, file: LocaleFile): unknown[] {
  return jsonRows(locale, localeFile(locale, file));
}

export function keyedRows(locale: Target, file: LocaleFile, keys: ReadonlySet<string> | ReadonlyMap<string, unknown>): Map<string, unknown[]> {
  const raw = readLocaleFile(locale, file), path = localeFile(locale, file);
  const out = new Map<string, unknown[]>();
  for (const [i, entry] of raw.entries()) {
    if (!Array.isArray(entry) || !hasText(entry[0])) fileError(locale, path, `행 ${i + 1}`, "키가 있는 배열이 필요합니다");
    const key = entry[0];
    if (!keys.has(key)) fileError(locale, path, key, "없는 키입니다");
    if (out.has(key)) fileError(locale, path, key, "중복 키입니다");
    out.set(key, entry);
  }
  return out;
}

function translatedValue(locale: Target, { key, batch, slots }: BriefRow, raw: unknown): Value {
  const names = Object.keys(slots);
  const shape = names.length ? [names, names.filter((name) => slots[name].kind === "count")] as const : undefined;
  return checkValue(raw, locale === "en", shape, (detail) => fileError(locale, `locales/${locale}/${batch}.json`, key, detail));
}

function translationRows(locale: Target, rows: readonly BriefRow[], selected: readonly BriefRow[]) {
  const source = new Map(rows.map((row) => [row.key, row]));
  const input = new Map<string, unknown[]>();
  for (const batch of batches) {
    for (const [key, entry] of keyedRows(locale, batch, source)) {
      const owner = source.get(key)!.batch;
      if (owner !== batch) fileError(locale, localeFile(locale, batch), key, `${owner}.json에 속한 키입니다`);
      input.set(key, entry);
    }
  }
  const values = new Map<string, Value>();
  for (const row of selected) {
    const path = `locales/${locale}/${row.batch}.json`, entry = input.get(row.key);
    if (!entry) fileError(locale, path, row.key, "번역이 누락되었습니다");
    if (entry.length !== 2) fileError(locale, path, row.key, "[키, 번역]이 필요합니다");
    values.set(row.key, translatedValue(locale, row, entry[1]));
  }
  return { values, source };
}

export function readTranslations(locale: Target, rows: readonly BriefRow[], scope: Scope): Map<string, Value> {
  return translationRows(locale, rows, requestedRows(locale, rows, scope)).values;
}

const staticButtonGroups = /^ui\/(?:(?:port|ship|log)\/tabs|fight\/move|chart\/(?:region|exit))\/[^/]+$/;
const staticButtons = {
  buttons: "chart log hold reopen saver goto",
  notice: "confirm",
  port: "buy sell all repair accept abandon abandonSure hear change fit newShip unfold fold crew/swap crew/hire crew/treat tale/hear clue/map drop/go drop/yes drop/no dye/buy dye/wear dye/bare invest/go",
  fight: "go mate",
  chart: "ways isles back depart",
  offmap: "find go",
  isles: "go",
  dream: "pick later swap again write",
  captain: "choose change retire",
  last: "go sure enter next back",
  retire: "next prev quit close go",
  naming: "again write pickOne put later keep fresh fix stop open",
  sea: "enter fogGo farGo offGo",
  log: "more guide",
  jobs: "give",
};
const staticButtonKeys = new Set(Object.entries(staticButtons).flatMap(([group, keys]) => keys.split(" ").map((key) => `ui/${group}/${key}`)));

export function shortAllowed({ key, slots }: BriefRow): boolean {
  return Object.keys(slots).length === 0
    && (/^(?:ports\/[^/]+\/(?:name|dim)|events\/[^/]+\/pill)$/.test(key) || staticButtonGroups.test(key) || staticButtonKeys.has(key));
}

function readShort(locale: Target, source: ReadonlyMap<string, BriefRow>, values: ReadonlyMap<string, Value>): TranslationSet["short"] {
  const path = localeFile(locale, "short"), short = new Map<string, string>();
  for (const [key, entry] of keyedRows(locale, "short", source)) {
    const row = source.get(key)!;
    if (!shortAllowed(row)) {
      fileError(locale, path, key, "약칭을 둘 수 있는 이름 또는 정적 단추가 아닙니다");
    }
    if (!values.has(key)) continue;
    if (entry.length !== 2 || !isShortText(entry[1])) fileError(locale, path, key, "자리가 없는 약칭 문자열이 필요합니다");
    short.set(key, entry[1]);
  }
  return short;
}

function readGlossary(locale: Target): TranslationSet["glossary"] {
  const ids = new Set<string>(), glossary: TranslationSet["glossary"] = new Map();
  const conceptsPath = "locales/brief.ko.json", path = localeFile(locale, "glossary");
  for (const [i, entry] of jsonRows(locale, conceptsPath).entries()) {
    if (!Array.isArray(entry) || !hasText(entry[0])) fileError(locale, conceptsPath, `행 ${i + 1}`, "개념 ID가 필요합니다");
    if (ids.has(entry[0])) fileError(locale, conceptsPath, entry[0], "중복 개념입니다");
    ids.add(entry[0]);
  }
  for (const [id, entry] of keyedRows(locale, "glossary", ids)) {
    const [, base, short, usage] = entry;
    if (entry.length !== 4 || !hasText(base) || (short !== null && !hasText(short)) || !hasText(usage)) fileError(locale, path, id, "기본 표현·약칭 또는 null·설명이 필요합니다");
    glossary.set(id, [base, short, usage]);
  }
  for (const id of ids) if (!glossary.has(id)) fileError(locale, path, id, "개념 번역이 누락되었습니다");
  return glossary;
}

export function loadTranslations(locale: Target, rows: readonly BriefRow[], scope: Scope): TranslationSet {
  const selected = requestedRows(locale, rows, scope);
  const { values, source } = translationRows(locale, rows, selected);
  const short = readShort(locale, source, values);
  const glossary = readGlossary(locale);
  const places = readLocaleFile(locale, "places") as PlaceException[];
  placeNames(locale, values, places);
  return { values, short, places, glossary };
}
