import { createHash } from "node:crypto";
import { CATALOG } from "../../shared/content";
import { NAMES } from "../../shared/content/captain";
import { GUIDE } from "../../shared/content/lines";
import type { RuntimeBundle } from "../../shared/copy/bundle";
import { languageKo } from "../../shared/copy/language-ko";
import { LOCALES, type Locale } from "../../shared/copy/locale";
import { checkValue, type PatternShape, type Value } from "../../shared/copy/patterns";
import { BUNDLE_VERSION, catalogKeys, groupedKeys, MAX_BUNDLE_BYTES, type CopyShape, type KeyGroup } from "../../shared/copy/shape";
import { storyKo } from "../../shared/copy/story-ko";
import { briefRows, type BriefRow } from "./brief";
import { catalogShapeOf } from "./catalog";
import { exportLocale, type LocaleExport } from "./export";
import { placeNames } from "./place-names";
import { rulesOf } from "./rules";
import { shortAllowed } from "./translations";

const generated = "// scripts/build-content.mjs가 만든다. 손으로 고치지 않는다.\n";
const languagePrefix = "ui/language/";
const hostOnly = /^ui\/(?:openVoyage(?:Tab)?|buttons\/reopen|label\/(?:docked|arrived|sailing|fighting))$/;
const summaryKey = /^ui\/(?:(?:appName|openVoyage(?:Tab)?|untitled|buttons\/reopen)$|(?:label|notice|problem)\/)/;

function inFrame(key: string): boolean {
  return !key.startsWith(languagePrefix) && !hostOnly.test(key);
}

function keyGroups(rows: readonly BriefRow[]): KeyGroup[] {
  const groups: [string, string[]][] = [];
  for (const { key } of rows) {
    const split = key.lastIndexOf("/"), parent = key.slice(0, split), leaf = key.slice(split + 1);
    const group = groups.at(-1);
    if (group?.[0] === parent) group[1].push(leaf);
    else groups.push([parent, [leaf]]);
  }
  return groups.map(([parent, leaves]) => [parent, leaves.every((leaf, i) => leaf === String(i)) ? leaves.length : leaves]);
}

function shapeOf(rows: readonly BriefRow[]): CopyShape {
  const catalog = catalogShapeOf(CATALOG);
  const catalogOrder = [...catalogKeys(catalog)];
  const groups = keyGroups(rows.slice(catalogOrder.length));
  const entries = catalogOrder.concat([...groupedKeys(groups)]);
  if (entries.length !== rows.length) throw new Error("Unexpected frame copy key count");
  const patterns: Record<string, PatternShape> = {};
  const shortIndices: number[] = [];
  for (const [i, row] of rows.entries()) {
    if (entries[i] !== row.key) throw new Error(`Unexpected frame copy key at ${i}: ${row.key}`);
    const slots = Object.keys(row.slots);
    if (slots.length) patterns[row.key] = [slots, slots.filter((name) => row.slots[name].kind === "count")];
    if (shortAllowed(row)) shortIndices.push(i);
  }
  return {
    catalog,
    guide: GUIDE.map(({ id, grade }) => ({ id, grade })),
    names: NAMES.length,
    storyLines: storyKo.lines.map((lines) => lines.map(({ ko: _ko, ...format }) => format)),
    keyGroups: groups,
    patterns,
    shortIndices,
  };
}

function staticText(values: ReadonlyMap<string, Value>, key: string): string {
  const value = values.get(key);
  if (typeof value !== "string" || !value.trim()) throw new Error(`Missing static copy: ${key}`);
  return value;
}

function summariesOf(data: LocaleExport, values: ReadonlyMap<string, Value>) {
  const short = new Map(data.short);
  const ports = CATALOG.ports.map(({ id }) => {
    const name = `ports/${id}/name`, dim = `ports/${id}/dim`;
    return { id, name: staticText(values, name), dim: staticText(values, dim), shortName: short.get(name), shortDim: short.get(dim) };
  });
  const events = CATALOG.events.map(({ id }) => {
    const key = `events/${id}/pill`;
    return { id, pill: staticText(values, key), shortPill: short.get(key) };
  });
  const text = Object.fromEntries(data.entries.filter(([key]) => summaryKey.test(key)).map(([key, value]) => [key.slice(3), value]));
  return { ports, events, text };
}

function gameRulesFile(): string {
  const { naming, ...frameRules } = rulesOf(CATALOG);
  const fields = Object.keys(frameRules).join(", ");
  const rules = Object.entries(frameRules).map(([key, value]) =>
    `const ${key}: RuleCatalog[${JSON.stringify(key)}] = ${JSON.stringify(value, null, 2)};`
  ).join("\n");
  return `${generated}import type { RuleCatalog } from "../content/types";\n\n${rules}\n\n`
    + `export const frameRules: Omit<RuleCatalog, "naming"> = { ${fields} };\n`
    + `export const gameRules: RuleCatalog = { ${fields}, naming: ${JSON.stringify(naming, null, 2)} };\n`;
}

export function runtimeFiles(includeServer = true) {
  const rows = briefRows();
  const frameRows = rows.filter(({ key }) => inFrame(key));
  const shape = shapeOf(frameRows);
  const placeIds = CATALOG.discoveries.filter(({ region }) => region === "off").map(({ id }) => id);
  const layout = createHash("sha256").update(JSON.stringify([BUNDLE_VERSION, shape, placeIds, frameRows.map(({ key }) => key)])).digest("hex");
  const language: Partial<Record<Locale, Record<string, string>>> = {};
  const summaries: Partial<Record<Locale, ReturnType<typeof summariesOf>>> = {};
  const json = {} as Record<Locale, string>;
  for (const locale of LOCALES) {
    const data = exportLocale(locale, rows); // non-Korean data must pass the all-scope review gate
    const values = new Map(data.entries);
    if (locale === "ko") placeNames(locale, values, data.places);
    summaries[locale] = summariesOf(data, values);
    language[locale] = Object.fromEntries(Object.keys(languageKo).map((key) => [key, staticText(values, `${languagePrefix}${key}`)]));
    const entries = data.entries.filter(([key]) => inFrame(key));
    for (const [key, value] of entries) {
      checkValue(value, locale === "en", shape.patterns[key], (issue) => { throw new Error(`${locale} ${key}: ${issue}`); });
    }
    const bundle: RuntimeBundle = {
      version: BUNDLE_VERSION, locale, layout, entries,
      short: data.short.filter(([key]) => inFrame(key)), places: data.places,
    };
    const body = JSON.stringify(bundle);
    if (Buffer.byteLength(body) > MAX_BUNDLE_BYTES) throw new Error(`${locale} copy bundle exceeds 1 MiB`);
    json[locale] = body;
  }
  return {
    files: {
      "shared/generated/game-rules.ts": gameRulesFile(),
      "shared/generated/summary.ts": `${generated}import type { Locale } from "../copy/locale";\nimport type { SummarySource } from "../copy/summary";\n\nexport const summaries: Readonly<Record<Locale, SummarySource>> = ${JSON.stringify(summaries, null, 2)};\n`,
      "shared/generated/language.ts": `${generated}import type { Locale } from "../copy/locale";\nimport type { languageKo } from "../copy/language-ko";\n\nexport const language: Readonly<Record<Locale, { [K in keyof typeof languageKo]: string }>> = ${JSON.stringify(language, null, 2)};\n`,
      "frame/generated/copy-shape.ts": `${generated}import { catalogKeys, groupedKeys, placeShapes, type CopyShape } from "../../shared/copy/shape";\n\nconst shape = ${JSON.stringify(shape)} as const satisfies CopyShape;\n\nexport const copyShape = { ...shape, places: placeShapes(shape.catalog.naming, ${JSON.stringify(placeIds)}) };\nexport const copyLayout = ${JSON.stringify(layout)};\n\nexport function* copyKeys(): IterableIterator<string> {\n  yield* catalogKeys(shape.catalog);\n  yield* groupedKeys(shape.keyGroups);\n}\n`,
      ...(includeServer && {
        "server/generated/locales.ts": `${generated}import type { Locale } from "../../shared/copy/locale";\n\nexport const locales: Readonly<Record<Locale, string>> = ${JSON.stringify(json, null, 2)};\n`,
      }),
    },
    json,
  };
}
