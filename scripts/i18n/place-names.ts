import { NAMES } from "../../shared/content/captain";
import { NAMING, OFF_DISCOVERIES } from "../../shared/content/off";
import type { Locale } from "../../shared/copy/locale";
import { groupPlaces, joinPlaceName, numberedPlaceName, type PlaceGroup, type PlaceShape } from "../../shared/copy/place";
import { okName } from "../../shared/game/name";
import { cleanPlaceName, placeNameIssue } from "../../shared/game/names";
import type { Value } from "../../shared/copy/patterns";
import { placeShapes } from "../../shared/copy/shape";

export type PlaceException = [string, number, string];
export type { PlaceGroup } from "../../shared/copy/place";
const places = placeShapes(
  { heads: NAMING.heads.length, last: NAMING.last.map((group) => group.length) },
  OFF_DISCOVERIES.map(({ id }) => id),
);

function fail(locale: Locale, key: string, detail: string, file = "places"): never {
  throw new Error(`${locale} locales/${locale}/${file}.json ${key}: ${detail}`);
}

export function placeOverrides(locale: Locale, exceptions: readonly unknown[], shapes: readonly PlaceShape[] = places): Map<string, string> {
  const overrides = new Map<string, string>();
  for (const [offset, entry] of exceptions.entries()) {
    const label = `행 ${offset + 1}`;
    if (!Array.isArray(entry) || entry.length !== 3 || typeof entry[0] !== "string") fail(locale, label, "[장소 ID, 앞말 번호, 이름]이 필요합니다");
    const [id, index, value] = entry;
    const place = shapes.find((p) => p.id === id);
    if (!place) fail(locale, id, "없는 장소입니다");
    const key = `${id}/${index}`;
    if (!Number.isInteger(index) || index < -1 || index >= place.headKeys.length) fail(locale, key, "범위를 벗어난 앞말 번호입니다");
    if (overrides.has(key)) fail(locale, key, "중복 교체입니다");
    if (typeof value !== "string" || /[{}]/.test(value)) fail(locale, key, "문장 자리가 없는 이름 문자열이 필요합니다");
    overrides.set(key, cleanPlaceName(value));
  }
  return overrides;
}

function component(values: ReadonlyMap<string, Value>, key: string): string | undefined {
  const value = values.get(key);
  return typeof value === "string" ? cleanPlaceName(value) : undefined;
}

export function placeGroups(locale: Locale, values: ReadonlyMap<string, Value>, overrides: ReadonlyMap<string, string>, shapes: readonly PlaceShape[] = places): PlaceGroup[] {
  return groupPlaces(locale, shapes, (key) => component(values, key), overrides);
}

export function exhaustedName(locale: Locale, values: ReadonlyMap<string, Value>, exceptions: readonly PlaceException[], id: string, taken: ReadonlySet<string>): string {
  const place = places.find((p) => p.id === id);
  if (!place) fail(locale, id, "없는 장소입니다");
  const suffix = placeOverrides(locale, exceptions).get(`${id}/-1`) ?? component(values, place.tailKey);
  if (suffix === undefined) fail(locale, `${id}/-1`, "소진용 꼬리말이 없습니다");
  const used = new Set<string>();
  for (const name of taken) used.add(cleanPlaceName(name));
  const name = numberedPlaceName(locale, suffix, used);
  if (name === undefined) fail(locale, `${id}/-1`, "소진 이름 길이 또는 글자가 유효하지 않습니다");
  return name;
}

export function placeNames(locale: Locale, values: ReadonlyMap<string, Value>, exceptions: readonly PlaceException[]): Map<string, string[]> {
  const captured = new Set<string>();
  for (const [i] of NAMES.entries()) {
    const key = `names/${i}`, name = component(values, key);
    if (name === undefined) continue;
    const issue = placeNameIssue(name, captured);
    if (issue === "invalid") fail(locale, key, "선장 이름이 유효하지 않습니다", "legacy");
    if (issue === "duplicate") fail(locale, key, "선장 이름이 중복됩니다", "legacy");
    captured.add(name);
  }

  const out = new Map<string, string[]>();
  const groups = placeGroups(locale, values, placeOverrides(locale, exceptions));
  for (const { id, candidates, suffix } of groups) {
    const seen = new Set<string>();
    const names = [];
    for (const { index, name } of candidates) {
      const key = `${id}/${index}`;
      const issue = placeNameIssue(name, seen);
      if (issue === "invalid") fail(locale, key, "완성한 이름이 유효하지 않습니다");
      if (issue === "duplicate") fail(locale, key, "완성한 이름이 중복됩니다");
      seen.add(name);
      names.push(name);
    }
    // 한 자리와 두 자리 번호를 다 썼어도 세 자리 번호를 붙일 수 있어야 한다.
    if (!okName(suffix) || !okName(joinPlaceName(locale, suffix, "100"))) fail(locale, `${id}/-1`, "소진 이름 길이 또는 글자가 유효하지 않습니다");
    out.set(id, names);
  }
  return out;
}
