import type { DREAM_TEXT, NAMES } from "../shared/content/captain";
import type { CREW_TEXT, FACTION_TEXT, ROLE_TEXT, SKILL_TEXT, STANDING_TEXT, TRIP_TEXT } from "../shared/content/crew";
import type { GUIDE, LINES, TIPS } from "../shared/content/lines";
import type { DYE_TEXT, GOOD_TEXT, PART_TEXT, SHIP_TEXT } from "../shared/content/things";
import type { Catalog, RuleCatalog } from "../shared/content/types";
import type { RuntimeBundle } from "../shared/copy/bundle";
import { createFormatter, type Part, type ReadText, type Values } from "../shared/copy/format";
import { patternFor, type Value } from "../shared/copy/patterns";
import { groupPlaces, type PlaceCopy } from "../shared/copy/place";
import type { KeyGroup } from "../shared/copy/shape";
import { createStoryText, type StoryCopy } from "../shared/copy/story";
import { createText, type Text } from "../shared/copy/text";
import { createTripText } from "../shared/copy/trip";
import { frameRules } from "../shared/generated/game-rules";
import { CREW, DREAMS, FACTIONS, FOE_MOVES, GOODS, PARTS, ROLES, RULES, SHIPS, SKILLS } from "../shared/game/rules";
import type { CrewId, Standing } from "../shared/schema";
import { copyShape } from "./generated/copy-shape";

type Strings<T> = T extends string ? string : { [K in keyof T]: Strings<T[K]> };

export type Copy = PlaceCopy & Pick<StoryCopy, "story"> & {
  T: Text;
  cat: Catalog;
  LINES: Strings<typeof LINES>;
  GUIDE: typeof GUIDE;
  TIPS: typeof TIPS;
  NAMES: typeof NAMES;
  CREW_TEXT: typeof CREW_TEXT;
  FACTION_TEXT: typeof FACTION_TEXT;
  ROLE_TEXT: typeof ROLE_TEXT;
  SKILL_TEXT: typeof SKILL_TEXT;
  STANDING_TEXT: typeof STANDING_TEXT;
  TRIP_TEXT: typeof TRIP_TEXT;
  DREAM_TEXT: typeof DREAM_TEXT;
  DYE_TEXT: typeof DYE_TEXT;
  GOOD_TEXT: typeof GOOD_TEXT;
  PART_TEXT: typeof PART_TEXT;
  SHIP_TEXT: typeof SHIP_TEXT;
  TALES: Readonly<Record<CrewId, readonly { title: string; said: readonly string[] }[]>>;
  uiKo: { port: { owned: Value }; chart: { exitLabel: Value } };
  short: ReadonlyMap<string, string>;
  parts(value: Value, values?: Values): readonly Part[];
};

function keyed<K extends string, V>(ids: readonly K[], make: (id: K) => V): Record<K, V> {
  return Object.fromEntries(ids.map((id) => [id, make(id)])) as Record<K, V>;
}
const keys = <K extends string>(items: Record<K, unknown>): K[] => Object.keys(items) as K[];
const numbered = <T>(count: number, make: (i: number) => T): T[] => Array.from({ length: count }, (_, i) => make(i));

const keyGroups: readonly KeyGroup[] = copyShape.keyGroups;
const groups = new Map(keyGroups);

function groupSize(key: string): number {
  const group = groups.get(key);
  if (typeof group !== "number") throw new Error(`Missing numbered copy group: ${key}`);
  return group;
}

function groupIds(key: string): readonly string[] {
  const group = groups.get(key);
  if (group === undefined || typeof group === "number") throw new Error(`Missing named copy group: ${key}`);
  return group;
}

function linesOf(read: ReadText): Copy["LINES"] {
  const lines: Record<string, unknown> = {};
  // Only generated keys describe the tree. The bundle supplies the leaves, not paths.
  for (const [path, leaves] of keyGroups) {
    if (path === "lines" && typeof leaves !== "number") {
      for (const id of leaves) lines[id] = read(`lines/${id}`);
      continue;
    }
    if (!path.startsWith("lines/")) continue;
    const ids = path.split("/").slice(1);
    let branch = lines;
    for (const id of ids.slice(0, -1)) {
      branch = (branch[id] ??= {}) as Record<string, unknown>;
    }
    branch[ids[ids.length - 1]] = typeof leaves === "number"
      ? numbered(leaves, (i) => read(`${path}/${i}`))
      : keyed(leaves, (id) => read(`${path}/${id}`));
  }
  return lines as Copy["LINES"];
}

function catalogOf(read: ReadText, rules: Omit<RuleCatalog, "naming">): Catalog {
  const shape = copyShape.catalog;
  return {
    ports: rules.ports.map((rule, i) => {
      const key = `ports/${rule.id}`;
      return {
        ...rule, name: read(`${key}/name`), dim: read(`${key}/dim`), text: read(`${key}/text`),
        again: numbered(shape.ports[i].again, (j) => read(`${key}/again/${j}`)),
        person: { name: read(`${key}/person/name`), hello: read(`${key}/person/hello`) },
      };
    }),
    discoveries: rules.discoveries.map((rule, i) => {
      const key = `discoveries/${rule.id}`, { tale, tail } = shape.discoveries[i];
      return {
        ...rule, name: read(`${key}/name`),
        ...(tale ? { tale: read(`${key}/tale`) } : {}), ...(tail ? { tail: read(`${key}/tail`) } : {}),
        text: read(`${key}/text`), again: read(`${key}/again`),
      };
    }),
    events: rules.events.map(({ choices, ...rule }) => {
      const key = `events/${rule.id}`;
      return {
        ...rule, pill: read(`${key}/pill`), text: read(`${key}/text`),
        choices: choices.map(({ outcomes, ...choice }, c) => {
          const at = `${key}/choices/${c}`;
          return { ...choice, label: read(`${at}/label`), outcomes: outcomes.map((outcome, o) => ({ ...outcome, text: read(`${at}/outcomes/${o}/text`) })) };
        }),
      };
    }),
    tellers: rules.tellers.map((rule) => ({ ...rule, name: read(`tellers/${rule.id}/name`), line: read(`tellers/${rule.id}/line`) })),
    jobs: rules.jobs.map((rule) => ({ ...rule, ask: read(`jobs/${rule.id}/ask`), thanks: read(`jobs/${rule.id}/thanks`) })),
    foes: shape.foes.map((id) => {
      const key = `foes/${id}`;
      return {
        id, name: read(`${key}/name`), meet: read(`${key}/meet`), tell: keyed(FOE_MOVES, (move) => read(`${key}/tell/${move}`)),
        hint: read(`${key}/hint`), win: read(`${key}/win`), lose: read(`${key}/lose`), bare: read(`${key}/bare`), part: read(`${key}/part`),
      };
    }),
    naming: {
      heads: numbered(shape.naming.heads, (i) => read(`naming/heads/${i}`)),
      last: [
        numbered(shape.naming.last[0], (i) => read(`naming/last/0/${i}`)),
        numbered(shape.naming.last[1], (i) => read(`naming/last/1/${i}`)),
        numbered(shape.naming.last[2], (i) => read(`naming/last/2/${i}`)),
      ],
      lastTail: read("naming/lastTail"),
    },
  };
}

/** 입력 검사를 마친 언어 자료를 장면에서 쓰는 형태로 바꾼다. */
export function createCopy(bundle: RuntimeBundle): Copy {
  const { locale } = bundle, valuesByKey = new Map(bundle.entries), fmt = createFormatter();
  function value(key: string): Value {
    const found = valuesByKey.get(key);
    if (found === undefined) throw new Error(`Missing frame copy: ${key}`);
    return found;
  }
  const empty: Values = {};
  const parts = (pattern: Value, values: Values = empty): readonly Part[] => fmt.parts(patternFor(pattern, values));
  const read: ReadText = (key, values, counts) => {
    const pattern = patternFor(value(key), counts ?? values ?? empty);
    return values === undefined ? pattern : fmt.render(pattern, values);
  };
  const named = (key: string) => ({ name: read(`${key}/name`), line: read(`${key}/line`) });
  const cat = catalogOf(read, frameRules);
  const placeGroups = groupPlaces(locale, copyShape.places, (key) => read(key),
    new Map(bundle.places.map(([id, index, name]) => [`${id}/${index}`, name])));
  const result: Copy = {
    locale, cat, placeGroups, short: new Map(bundle.short), parts,
    T: createText(read), uiKo: { port: { owned: value("ui/port/owned") }, chart: { exitLabel: value("ui/chart/exitLabel") } },
    story: createStoryText(locale, read, copyShape.storyLines),
    LINES: linesOf(read),
    GUIDE: copyShape.guide.map((entry) => ({ ...entry, title: read(`guide/${entry.id}/title`), text: read(`guide/${entry.id}/text`) })),
    TIPS: keyed(groupIds("tips"), (id) => read(`tips/${id}`)),
    CREW_TEXT: keyed(keys(CREW), (id) => {
      const key = `crew/${id}`;
      return {
        name: read(`${key}/name`), who: read(`${key}/who`), hello: read(`${key}/hello`), back: read(`${key}/back`),
        aboard: numbered(groupSize(`${key}/aboard`), (i) => read(`${key}/aboard/${i}`)),
      };
    }),
    TALES: keyed(keys(CREW), (id) => numbered(RULES.tale.at.length, (i) => {
      const key = `tales/${id}/${i}`;
      return { title: read(`${key}/title`), said: numbered(groupSize(`${key}/said`), (j) => read(`${key}/said/${j}`)) };
    })),
    ROLE_TEXT: keyed(ROLES, (id) => read(`role/${id}`)),
    SKILL_TEXT: keyed(SKILLS, (id) => read(`skill/${id}`)),
    TRIP_TEXT: createTripText(read),
    FACTION_TEXT: keyed(FACTIONS, (id) => named(`faction/${id}`)),
    STANDING_TEXT: keyed<Standing, string>(["hostile", "cold", "plain", "warm", "kin"], (id) => read(`standing/${id}`)),
    GOOD_TEXT: keyed(keys(GOODS), (id) => named(`good/${id}`)),
    PART_TEXT: keyed(keys(PARTS), (id) => named(`part/${id}`)),
    SHIP_TEXT: keyed(keys(SHIPS), (id) => named(`ship/${id}`)),
    DYE_TEXT: keyed(cat.ports.map(({ id }) => id), (id) => named(`dye/${id}`)),
    NAMES: numbered(copyShape.names, (i) => read(`names/${i}`)),
    DREAM_TEXT: keyed(DREAMS, (id) => {
      const key = `dream/${id}`;
      return {
        ...named(key), steps: [read(`${key}/steps/0`), read(`${key}/steps/1`), read(`${key}/steps/2`)],
        last: read(`${key}/last`), done: read(`${key}/done`), next: read(`${key}/next`),
      };
    }),
  };
  for (const key of valuesByKey.keys()) {
    if (!key.startsWith("ui/") && !key.startsWith("story/") && !key.startsWith("trip/")) valuesByKey.delete(key);
  }
  return result;
}
