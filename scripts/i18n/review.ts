import { createHash } from "node:crypto";
import type { BriefRow } from "./brief";
import { placeGroups, placeOverrides, type PlaceGroup } from "./place-names";
import { fileError, keyedRows, localeFile, requestedRows, type Scope, type Target, type TranslationSet } from "./translations";

type ReviewRow = [string, string, string];
const digest = /^[a-f0-9]{64}$/;

type PlaceDigest = [string, [number, string][], string | null];
function placesByComponent(groups: readonly PlaceGroup[], pilotKeys?: ReadonlySet<string>): Map<string, PlaceDigest[]> {
  const byComponent = new Map<string, PlaceDigest[]>();
  for (const { id, candidates, suffix, tailKey } of groups) {
    if (pilotKeys && !pilotKeys.has(tailKey)) continue;
    const eligible = pilotKeys ? candidates.filter(({ key }) => pilotKeys.has(key)) : candidates;
    if (eligible.length === 0) continue;
    const complete: PlaceDigest = [id, eligible.map(({ index, name }) => [index, name]), suffix];
    const tails = byComponent.get(tailKey);
    if (tails) tails.push(complete);
    else byComponent.set(tailKey, [complete]);
    for (const { key, index, name } of eligible) {
      const link: PlaceDigest = [id, [[index, name]], null];
      const heads = byComponent.get(key);
      if (heads) heads.push(link);
      else byComponent.set(key, [link]);
    }
  }
  return byComponent;
}

export function reviewRows(locale: Target, rows: readonly BriefRow[], scope: Scope, data: TranslationSet): ReviewRow[] {
  const selected = requestedRows(locale, rows, scope);
  const groups = placeGroups(locale, data.values, placeOverrides(locale, data.places));
  // 시범 승인은 파일을 전체로 확장해도 시범 앞말과 꼬리말 조합만 따른다.
  const pilotGroups = placesByComponent(groups, new Set(rows.filter(({ pilot }) => pilot).map(({ key }) => key)));
  const allGroups = scope === "all" ? placesByComponent(groups) : pilotGroups;
  return selected.map((row) => {
    const value = data.values.get(row.key);
    if (value === undefined) fileError(locale, `locales/${locale}/${row.batch}.json`, row.key, "번역이 누락되었습니다");
    const terms = [...row.concepts].sort().map((id) => {
      const term = data.glossary.get(id);
      if (!term) fileError(locale, localeFile(locale, "glossary"), id, `개념 번역이 누락되었습니다 (${row.key})`);
      return [id, ...term];
    });
    const byComponent = row.pilot ? pilotGroups : allGroups;
    const places = [...new Set([row.key, ...row.related])].sort().flatMap((key) => byComponent.get(key) ?? []);
    const targetHash = createHash("sha256").update(JSON.stringify([locale, value, terms, data.short.get(row.key) ?? null, places]), "utf8").digest("hex");
    return [row.key, row.sourceHash, targetHash];
  });
}

export function checkReview(locale: Target, rows: readonly BriefRow[], scope: Scope, data: TranslationSet): void {
  const expected = reviewRows(locale, rows, scope, data);
  const path = localeFile(locale, "review");
  const recorded = keyedRows(locale, "review", new Set(rows.map(({ key }) => key)));
  for (const [key, expectedSource, expectedTarget] of expected) {
    const entries = recorded.get(key);
    if (!entries) fileError(locale, path, key, "검수 기록이 누락되었습니다");
    const [, source, target, verdict] = entries;
    if (entries.length !== 4 || (verdict !== "accepted" && verdict !== "revise")) fileError(locale, path, key, "판정은 accepted 또는 revise여야 합니다");
    if (typeof source !== "string" || !digest.test(source) || source !== expectedSource) fileError(locale, path, key, "원문 해시가 다릅니다");
    if (typeof target !== "string" || !digest.test(target) || target !== expectedTarget) fileError(locale, path, key, "번역 해시가 다릅니다");
    if (verdict !== "accepted") fileError(locale, path, key, "미승인 번역입니다");
  }
}
