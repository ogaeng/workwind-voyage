import { copyKeys, copyLayout, copyShape } from "../../frame/generated/copy-shape";
import { cleanPlaceName, placeNameIssue } from "../game/names";
import { okName } from "../game/name";
import { isLocale, type Locale } from "./locale";
import { checkValue, isShortText, type PatternShape, type Value } from "./patterns";
import { groupPlaces, joinPlaceName } from "./place";
import { BUNDLE_VERSION, MAX_BUNDLE_BYTES } from "./shape";

export { MAX_BUNDLE_BYTES } from "./shape";
export type RuntimeBundle = {
  version: typeof BUNDLE_VERSION;
  locale: Locale;
  layout: string;
  entries: readonly (readonly [string, Value])[];
  short: readonly (readonly [string, string])[];
  places: readonly (readonly [string, number, string])[];
};

const fields = ["version", "locale", "layout", "entries", "short", "places"] as const;
const patterns: Readonly<Record<string, PatternShape | undefined>> = copyShape.patterns;
let keys: string[] | undefined;
const noNames = new Set<string>();

// Count bytes and bound nesting before parsing, without making a second full-size buffer.
// The only object is the root. Counting its members also rejects duplicate JSON properties.
function preflight(json: string): void {
  let bytes = json.length, depth = 0, quoted = false, escaped = false, members = 0;
  if (bytes > MAX_BUNDLE_BYTES) throw new Error("Copy bundle exceeds 1 MiB");
  for (let i = 0; i < json.length; i++) {
    const unit = json.charCodeAt(i);
    if (unit > 0x7f) {
      bytes += unit < 0x800 ? 1 : 2;
      if (unit >= 0xd800 && unit <= 0xdbff && (json.charCodeAt(i + 1) & 0xfc00) === 0xdc00) i++;
      if (bytes > MAX_BUNDLE_BYTES) throw new Error("Copy bundle exceeds 1 MiB");
    }
    if (quoted) {
      if (escaped) escaped = false;
      else if (unit === 0x5c) escaped = true;
      else if (unit === 0x22) quoted = false;
    } else if (unit === 0x22) quoted = true;
    else if (unit === 0x7b) {
      if (depth++ !== 0) throw new Error("Unexpected copy object");
    } else if (unit === 0x5b) {
      if (++depth > 5) throw new Error("Too many nested arrays in copy bundle");
    } else if (unit === 0x5d || unit === 0x7d) depth--;
    else if (unit === 0x3a) members++;
  }
  if (members !== fields.length) throw new Error("Unexpected copy bundle fields");
}

function validatePlaces(locale: Locale, places: readonly unknown[], names: ReadonlyMap<string, string>): void {
  const overrides = new Map<string, string>();
  let lastId = "", lastIndex = -2;
  for (const entry of places) {
    if (!Array.isArray(entry) || entry.length !== 3) throw new Error("Invalid place exception");
    const [id, index, name]: unknown[] = entry;
    const shape = copyShape.places.find((p) => p.id === id);
    if (shape === undefined || typeof id !== "string" || typeof index !== "number" || !Number.isInteger(index)
      || index < -1 || index >= shape.headKeys.length || !isShortText(name) || name !== cleanPlaceName(name)
      || !okName(name) || id < lastId || (id === lastId && index <= lastIndex)) throw new Error("Invalid place exception");
    lastId = id;
    lastIndex = index;
    overrides.set(`${id}/${index}`, name);
  }

  const seen = new Set<string>();
  for (let i = 0; i < copyShape.names; i++) {
    const raw = names.get(`names/${i}`);
    if (raw === undefined) throw new Error(`Missing captain name ${i}`);
    const name = cleanPlaceName(raw);
    if (placeNameIssue(name, seen) !== null) throw new Error(`Invalid captain name ${i}`);
    seen.add(name);
  }
  for (const { id, candidates, suffix } of groupPlaces(locale, copyShape.places, (key) => names.get(key), overrides)) {
    seen.clear();
    for (const { index, name } of candidates) {
      if (placeNameIssue(name, seen) !== null) throw new Error(`Invalid place candidate ${id}/${index}`);
      seen.add(name);
    }
    if (placeNameIssue(suffix, noNames) !== null || !okName(joinPlaceName(locale, suffix, "100"))) {
      throw new Error(`Invalid numbered place suffix ${id}`);
    }
  }
}

export function readBundle(json: string, expected: Locale): RuntimeBundle {
  preflight(json);
  const raw: unknown = JSON.parse(json);
  if (raw === null || typeof raw !== "object" || Array.isArray(raw)
    || Object.keys(raw).length !== fields.length || !fields.every((field) => Object.hasOwn(raw, field))) {
    throw new Error("Invalid copy bundle fields");
  }
  const bundle = raw as Record<typeof fields[number], unknown>;
  const { version, locale, layout, entries, short, places } = bundle;
  if (version !== BUNDLE_VERSION || layout !== copyLayout || !isLocale(locale) || locale !== expected) throw new Error("Incompatible copy bundle");
  const ordered = keys ??= [...copyKeys()];
  if (!Array.isArray(entries) || entries.length !== ordered.length || !Array.isArray(short) || !Array.isArray(places)) {
    throw new Error("Invalid copy bundle lists");
  }
  let nextShort = 0, eligible = 0;
  const names = new Map<string, string>();
  for (const [i, key] of ordered.entries()) {
    const entry: unknown = entries[i];
    if (!Array.isArray(entry) || entry.length !== 2 || entry[0] !== key) throw new Error(`Expected copy key ${key}`);
    const value = checkValue(entry[1], locale === "en", patterns[key], (issue) => { throw new Error(`${key}: ${issue}`); });
    if (typeof value === "string" && (key.startsWith("names/") || key.startsWith("naming/") || key.endsWith("/tail"))) names.set(key, value);
    if (i !== copyShape.shortIndices[eligible]) continue;
    eligible++;
    const alias: unknown = short[nextShort];
    if (Array.isArray(alias) && alias[0] === key) {
      if (alias.length !== 2 || !isShortText(alias[1])) throw new Error(`Invalid short copy ${key}`);
      nextShort++;
    }
  }
  if (nextShort !== short.length) throw new Error("Unexpected short copy key");
  validatePlaces(locale, places, names);
  return raw as RuntimeBundle;
}
