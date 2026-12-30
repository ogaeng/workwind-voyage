import type { Catalog, Naming } from "../content/types";
import { okName } from "../game/name";
import { candidateOrder, cleanPlaceName, LAST_ISLE, placeNameIssue, takenNames } from "../game/names";
import type { Game, Past, View } from "../schema";
import type { Locale } from "./locale";

export type PlaceCopy = {
  locale: Locale;
  placeGroups: readonly { id: string; candidates: readonly { index: number; name: string }[]; suffix: string }[];
};
export type PlaceShape = { id: string; tailKey: string; headKeys: readonly string[] };
export type PlaceGroup = {
  id: string;
  tailKey: string;
  candidates: { index: number; key: string; name: string }[];
  suffix: string;
};

const separator = (locale: Locale): string => locale === "ko" || locale === "en" ? " " : "";
export const joinPlaceName = (locale: Locale, head: string, tail: string): string =>
  cleanPlaceName(`${cleanPlaceName(head)}${separator(locale)}${cleanPlaceName(tail)}`);

export function groupPlaces(locale: Locale, shapes: readonly PlaceShape[], read: (key: string) => string | undefined, overrides: ReadonlyMap<string, string>): PlaceGroup[] {
  const groups: PlaceGroup[] = [];
  for (const { id, tailKey, headKeys } of shapes) {
    const tail = read(tailKey);
    if (tail === undefined) continue;
    const candidates: PlaceGroup["candidates"] = [];
    for (const [index, key] of headKeys.entries()) {
      const head = read(key);
      if (head === undefined) continue;
      candidates.push({ index, key, name: overrides.get(`${id}/${index}`) ?? joinPlaceName(locale, head, tail) });
    }
    if (candidates.length > 0) groups.push({ id, tailKey, candidates, suffix: overrides.get(`${id}/-1`) ?? cleanPlaceName(tail) });
  }
  return groups;
}

/** used에는 이미 정규화한 이름만 들어 있다. */
export function numberedPlaceName(locale: Locale, suffix: string, used: ReadonlySet<string>): string | undefined {
  const tail = cleanPlaceName(suffix);
  if (!okName(tail)) return undefined;
  let prefix = tail + separator(locale);
  for (let n = 2, next = 2; ; n++) {
    if (n === next) {
      next = n === 2 ? 10 : n * 10;
      if (!okName(prefix + n)) {
        // 공백부터 없애고, 꼬리말도 들어가지 않으면 번역을 자르지 않고 번호만 쓴다.
        prefix = okName(tail + n) ? tail : "";
        if (prefix === "" && !okName(String(n))) return undefined;
      }
    }
    const name = prefix + n;
    if (!used.has(name)) return name;
  }
}

/** 서버의 후보 번호를 현재 자료에서 풀고, 이미 쓰였거나 쓸 수 없는 이름은 뺀다. */
export function namesFor(view: View, entry: View["naming"][number], copy: PlaceCopy): string[] {
  const id = entry.choice === null ? entry.at : `${entry.at}/${entry.choice}`;
  const group = copy.placeGroups.find((g) => g.id === id);
  if (group === undefined) return [];
  const byIndex: string[] = [];
  for (const { index, name } of group.candidates) byIndex[index] = name;
  const used = takenNames(view, view.captain.past, entry.at);
  const names: string[] = [];
  for (const index of entry.order) {
    const raw = byIndex[index];
    if (raw === undefined) continue;
    const name = cleanPlaceName(raw);
    if (placeNameIssue(name, used) !== null) continue;
    names.push(name);
    used.add(name);
  }
  if (names.length > 0) return names;
  const numbered = numberedPlaceName(copy.locale, group.suffix, used);
  return numbered === undefined ? [] : [numbered];
}

/** 이름을 보낼 수 없던 이전 프레임의 입항은 한국어 첫 후보로 이어 간다. */
export function legacyLastName(g: Game, past: readonly Past[], naming: Pick<Naming, "last" | "lastTail">): string | undefined {
  const { choice, order } = candidateOrder(g, LAST_ISLE, { heads: { length: 0 }, last: naming.last });
  const heads = naming.last[choice ?? 0];
  const used = takenNames(g, past, LAST_ISLE);
  for (const index of order) {
    const name = joinPlaceName("ko", heads[index], naming.lastTail);
    if (placeNameIssue(name, used) === null) return name;
  }
  return numberedPlaceName("ko", naming.lastTail, used);
}

/** 한국어 원문의 후보 자료. */
export function koreanPlaceCopy(cat: Pick<Catalog, "naming" | "discoveries">): PlaceCopy {
  const { heads, last, lastTail } = cat.naming;
  const group = (id: string, heads: readonly string[], suffix: string) => ({
    id, suffix, candidates: heads.map((head, index) => ({ index, name: joinPlaceName("ko", head, suffix) })),
  });
  return {
    locale: "ko",
    placeGroups: [
      ...cat.discoveries.filter((d) => d.region === "off").map((d) => group(d.id, heads, d.tail ?? d.name)),
      ...last.map((heads, choice) => group(`${LAST_ISLE}/${choice}`, heads, lastTail)),
    ],
  };
}
