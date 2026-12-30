import type { FoeId, PortId } from "../schema";
import { FOE_MOVES } from "../game/rules";
import type { PatternShape } from "./patterns";
import type { PlaceShape } from "./place";

export const MAX_BUNDLE_BYTES = 1024 ** 2;
export const BUNDLE_VERSION = 1;

export type CatalogShape = {
  ports: readonly { id: PortId; again: number }[];
  discoveries: readonly { id: string; tale: boolean; tail: boolean }[];
  events: readonly { id: string; outcomes: readonly number[] }[];
  tellers: readonly string[];
  jobs: readonly string[];
  foes: readonly FoeId[];
  naming: { heads: number; last: readonly number[] };
};

export type KeyGroup = readonly [parent: string, leaves: readonly string[] | number];

export type CopyShape = {
  catalog: CatalogShape;
  guide: readonly { id: string; grade?: number }[];
  names: number;
  storyLines: readonly (readonly {
    format?: "elapsed" | "gold";
    particles?: Readonly<Record<string, readonly [string, string]>>;
  }[])[];
  keyGroups: readonly KeyGroup[];
  patterns: Readonly<Record<string, PatternShape>>;
  shortIndices: readonly number[];
};

export function* catalogKeys(cat: CatalogShape): IterableIterator<string> {
  for (const { id, again } of cat.ports) {
    const p = `ports/${id}`;
    yield `${p}/name`;
    yield `${p}/dim`;
    yield `${p}/text`;
    for (let i = 0; i < again; i++) yield `${p}/again/${i}`;
    yield `${p}/person/name`;
    yield `${p}/person/hello`;
  }
  for (const { id, tale, tail } of cat.discoveries) {
    const p = `discoveries/${id}`;
    yield `${p}/name`;
    if (tale) yield `${p}/tale`;
    if (tail) yield `${p}/tail`;
    yield `${p}/text`;
    yield `${p}/again`;
  }
  for (const { id, outcomes } of cat.events) {
    const p = `events/${id}`;
    yield `${p}/pill`;
    yield `${p}/text`;
    for (const [choice, count] of outcomes.entries()) {
      const c = `${p}/choices/${choice}`;
      yield `${c}/label`;
      for (let i = 0; i < count; i++) yield `${c}/outcomes/${i}/text`;
    }
  }
  for (const id of cat.tellers) {
    yield `tellers/${id}/name`;
    yield `tellers/${id}/line`;
  }
  for (const id of cat.jobs) {
    yield `jobs/${id}/ask`;
    yield `jobs/${id}/thanks`;
  }
  for (const id of cat.foes) {
    const p = `foes/${id}`;
    yield `${p}/name`;
    yield `${p}/meet`;
    for (const move of FOE_MOVES) yield `${p}/tell/${move}`;
    for (const field of ["hint", "win", "lose", "bare", "part"]) yield `${p}/${field}`;
  }
  yield "naming/lastTail";
  for (let i = 0; i < cat.naming.heads; i++) yield `naming/heads/${i}`;
  for (const [choice, count] of cat.naming.last.entries()) {
    for (let i = 0; i < count; i++) yield `naming/last/${choice}/${i}`;
  }
}

export function* groupedKeys(groups: readonly KeyGroup[]): IterableIterator<string> {
  for (const [parent, leaves] of groups) {
    if (typeof leaves === "number") {
      for (let i = 0; i < leaves; i++) yield `${parent}/${i}`;
    } else {
      for (const leaf of leaves) yield `${parent}/${leaf}`;
    }
  }
}

export function placeShapes(naming: CatalogShape["naming"], ids: readonly string[]): PlaceShape[] {
  const heads = Array.from({ length: naming.heads }, (_, i) => `naming/heads/${i}`);
  return [
    ...ids.map((id) => ({ id, tailKey: `discoveries/${id}/tail`, headKeys: heads })),
    ...naming.last.map((length, choice) => ({
      id: `last/${choice}`,
      tailKey: "naming/lastTail",
      headKeys: Array.from({ length }, (_, i) => `naming/last/${choice}/${i}`),
    })),
  ];
}
