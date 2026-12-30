import type { Values } from "../copy/format";
import type { CrewId, Past, PortId, ShipId } from "../schema";
import { LAST_ISLE } from "../game/names";
import { CREW, RULES } from "../game/rules";

/** 기록에서 이름을 찾는다. */
export type Words = {
  port(id: PortId): string;
  found(id: string): string;
  crew(id: CrewId): string;
  ship(id: ShipId): string;
};

/** 조건에 맞는 후보가 있으면 also 후보도 함께 고른다. */
export type StoryLine = { also?: true; when?: (p: Past) => boolean; values?: (p: Past, w: Words) => Values };

/** 가장 오래 함께한 사람. 없으면 null. */
function closest(p: Past): CrewId | null {
  let first = p.crew[0];
  for (let i = 1; i < p.crew.length; i++) if (p.crew[i].sailed > first.sailed) first = p.crew[i];
  return first?.id ?? null;
}
const DAY_MS = 86_400_000;
/** 처음 돛을 올린 때를 알고, 이틀은 넘게 지났다. */
const long = (p: Past): boolean => p.since !== null && p.until - p.since >= 2 * DAY_MS;
const start = (p: Past, w: Words): Values => ({ port: w.port(p.start) });
const elapsed = (p: Past, w: Words): Values => ({ port: w.port(p.start), elapsed: Math.floor((p.until - p.since!) / DAY_MS) });
const ship = (p: Past, w: Words): Values => ({ ship: w.ship(p.look.ship) });
const voyages = (p: Past): Values => ({ voyages: p.arrivals });
const chose = (dream: Past["dream"], choice: number) => (p: Past): boolean => p.dream === dream && p.done.choice === choice;
/** 지도 밖에서 찾은 곳에 지은 이름. 마지막 섬은 뺀다. */
const named = (p: Past): string[] => p.names.filter((x) => x.id !== LAST_ISLE).map((x) => x.name);
/** 마지막 섬에 지은 이름. */
const end = (p: Past): string | undefined => p.names.find((x) => x.id === LAST_ISLE)?.name;
const wins = (p: Past): number => p.beaten.length;

/**
 * 은퇴한 선장의 이야기. 자리마다 하나를 고른다: 시작한 항구, 배, 함께한 사람, 찾은 곳, 싸움, 장사, 마지막 항해, 맺는말.
 * when이 맞는 문장이 있으면 그 가운데서, 없으면 when이 없는 문장 가운데서 고른다(also가 붙은 문장은 늘 함께 낀다). 모르는 것(null)은 when이 없는 문장이 말하지 않고 넘어간다.
 */
export const STORY: StoryLine[][] = [
  [
    { also: true, values: start },
    { also: true, values: start },
    { when: long, values: elapsed },
    { when: (p) => long(p) && p.n > 1, values: elapsed },
  ],
  [
    { also: true, values: ship },
    { also: true, values: ship },
    { when: (p) => p.look.dye !== null, values: (p, w) => ({ dyePort: w.port(p.look.dye!) }) },
    { when: (p) => p.look.grade >= 4 },
    { when: (p) => p.look.ship === "swift" },
    { when: (p) => p.look.ship === "trade" },
    { when: (p) => p.look.ship === "war" },
  ],
  [
    {},
    { when: (p) => closest(p) !== null, values: (p, w) => ({ closestCrew: w.crew(closest(p)!) }) },
    { when: (p) => p.crew.length === Object.keys(CREW).length },
    { when: (p) => p.crew.length >= 2 && p.crew.length < Object.keys(CREW).length, values: (p, w) => ({ firstCrew: w.crew(p.crew[0].id), secondCrew: w.crew(p.crew[1].id) }) },
    { when: (p) => p.crew.some((m) => m.tale >= RULES.tale.at.length), values: (p, w) => ({ teller: w.crew(p.crew.find((m) => m.tale >= RULES.tale.at.length)!.id) }) },
  ],
  [
    {},
    { when: (p) => p.found.length > 0, values: (p, w) => ({ firstFound: w.found(p.found[0]) }) },
    { when: (p) => p.found.length >= 2, values: (p, w) => ({ discoveries: p.found.length, lastFound: w.found(p.found.at(-1)!) }) },
    { when: (p) => p.found.length >= 10, values: (p) => ({ discoveries: p.found.length }) },
    { when: (p) => named(p).length > 0, values: (p) => ({ firstName: named(p)[0] }) },
    { when: (p) => named(p).length >= 2, values: (p) => {
      const names = named(p);
      return { names: names.length, lastName: names.at(-1)! };
    } },
  ],
  [
    {},
    { when: (p) => p.fought === false },
    { when: (p) => p.fought === true && wins(p) === 0 },
    { when: (p) => wins(p) > 0 && !p.beaten.includes("red") },
    { when: (p) => p.beaten.includes("red") && p.dream !== "fleet" },
    { when: (p) => p.dream === "fleet" },
  ],
  [
    {},
    { when: (p) => p.best >= RULES.dream.money, values: (p) => ({ gold: p.best }) },
    { when: (p) => p.grown.length > 0, values: (p, w) => ({ grownPort: w.port(p.grown[0]) }) },
    { when: (p) => p.grown.length >= 3, values: (p) => ({ ports: p.grown.length }) },
  ],
  [
    {},
    { when: chose("trade", 0) },
    { when: chose("trade", 1) },
    { when: chose("trade", 2) },
    { when: chose("promise", 0) },
    { when: chose("promise", 1) },
    { when: chose("promise", 2) },
    { when: (p) => p.dream === "fleet" && p.done.mate !== true && p.done.turns !== undefined, values: (p) => ({ turns: p.done.turns! }) },
    { when: (p) => p.dream === "fleet" && p.done.mate === true && p.done.turns !== undefined, values: (p) => ({ turns: p.done.turns! }) },
    { when: (p) => chose("chart", 0)(p) && end(p) !== undefined, values: (p) => ({ island: end(p)! }) },
    { when: (p) => chose("chart", 1)(p) && end(p) !== undefined, values: (p) => ({ island: end(p)! }) },
    { when: (p) => chose("chart", 2)(p) && end(p) !== undefined, values: (p) => ({ island: end(p)! }) },
  ],
  [
    { also: true, values: voyages },
    { also: true, values: voyages },
    { when: (p) => p.heir !== null, values: (p, w) => ({ heir: w.crew(p.heir!), voyages: p.arrivals }) },
    { when: (p) => p.heir === null && p.crew.length > 0, values: voyages },
    { also: true, when: (p) => p.names.length > 0, values: voyages },
  ],
];
