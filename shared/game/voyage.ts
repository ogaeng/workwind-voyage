import type { Game, PortId, Slice, Voyage, VoyageEvent } from "../schema";
import { moodDown } from "./crew";
import { RULES } from "./rules";
import { reach, regionOf } from "./sea";
import { speed, supplyFor } from "./ship";

/** 도착했나. 바다에서 길이를 넘은 시간까지 갔으면 그렇다. */
export function arrived(g: Game): boolean {
  return g.place.at === "sea" && g.place.voyage.sailedMs >= g.place.voyage.lengthMs;
}

/** "ahead"이고 자리까지 닿은 사건을 "open"으로 바꾼다. 바뀐 것이 없으면 같은 항해를 돌려준다. */
export function openEvents(voyage: Voyage): Voyage {
  let changed = false;
  const events = voyage.events.map((e): VoyageEvent => {
    if (e.state === "ahead" && e.atMs <= voyage.sailedMs) {
      changed = true;
      return { ...e, state: "open" };
    }
    return e;
  });
  return changed ? { ...voyage, events } : voyage;
}

/** 떠날 때의 공통 셈: 쓸 보급과 모자란 수, 길이, 쓸 순풍. 보통 항해와 탐사, 마지막 항해가 함께 쓴다. */
export function departShared(g: Game, ms: number, supply: number): { lengthMs: number; used: number; short: boolean; use: number } {
  const used = Math.min(g.supply, supply);
  const short = g.supply < supply;
  const lengthMs = Math.round(ms / speed(g, short));
  const use = Math.min(g.tailwindMs, Math.floor(lengthMs * RULES.tailwindShare));
  return { lengthMs, used, short, use };
}

/** 항해에 오른다: 쓴 보급과 순풍을 빼고 helpers를 비우고, 닿은 사건을 연다. 보급이 모자라면 모자란 수만큼 사기가 내려간다. */
export function leave(g: Game, voyage: Voyage, { used, use }: { used: number; use: number }, supply: number): Game {
  const next: Game = {
    ...g,
    supply: g.supply - used,
    tailwindMs: g.tailwindMs - use,
    helpers: [],
    place: { at: "sea", voyage: openEvents(voyage) },
  };
  return voyage.short ? moodDown(next, supply - used) : next;
}

/** 떠난다. 정박 중이 아니거나 지금 등급으로 갈 수 없으면 받은 g. 그 길의 해역의 보급만큼 쓰고, 모자란 수는 선원 사기를 꺾고, 순풍만큼 앞당겨 나간다. */
export function startVoyage(g: Game, to: PortId, events: { id: string; share: number }[]): Game {
  if (g.place.at !== "port") return g;
  const from = g.place.port;
  if (!reach(g, from).includes(to)) return g;
  const region = regionOf(g.sea, from, to);
  const { ms } = RULES.region[region];
  const supply = supplyFor(g, region);
  const { lengthMs, used, short, use } = departShared(g, ms, supply);
  const voyage: Voyage = {
    from,
    to,
    lengthMs,
    sailedMs: use,
    short,
    events: events.map((e): VoyageEvent => ({
      id: e.id,
      atMs: Math.round(lengthMs * e.share),
      state: "ahead",
      choice: null,
      outcome: null,
    })),
    fight: null,
  };
  return leave(g, voyage, { used, use }, supply);
}

/** 일한 조각을 차례로 넣는다. 바다에서는 도착할 때까지, 넘친 것과 정박·도착 후에는 순풍이 된다. 아무것도 바뀌지 않으면 받은 g. */
export function addWork(g: Game, slices: Slice[]): Game {
  if (slices.length === 0) return g;
  let place = g.place;
  let tailwindMs = g.tailwindMs;
  let helpers = g.helpers;
  let changed = false;
  for (const s of slices) {
    if (s.ms <= 0) continue;
    let left = s.ms;
    if (place.at === "sea" && place.voyage.sailedMs < place.voyage.lengthMs) {
      // 도착할 때까지 넣고, 함께 민 에이전트를 적는다.
      const v = place.voyage;
      const toSail = Math.min(left, v.lengthMs - v.sailedMs);
      place = { at: "sea", voyage: { ...v, sailedMs: v.sailedMs + toSail } };
      left -= toSail;
      const seen = new Set(helpers);
      const fresh: string[] = [];
      for (const a of s.agents) {
        if (!seen.has(a)) {
          seen.add(a);
          fresh.push(a);
        }
      }
      if (fresh.length > 0) helpers = [...helpers, ...fresh];
      changed = true;
    }
    if (left > 0) {
      // 순풍에 보탠다. 가득 차면 넘친 것은 버린다.
      const add = Math.min(left, RULES.tailwindMaxMs - tailwindMs);
      if (add > 0) {
        tailwindMs += add;
        changed = true;
      }
    }
  }
  if (!changed) return g;
  return {
    ...g,
    place: place.at === "sea" ? { at: "sea", voyage: openEvents(place.voyage) } : place,
    tailwindMs,
    helpers,
  };
}

/** 길을 늘린다. 바다가 아니거나 0 이하이면 받은 g. 부르기 전에 이미 도착했다면 순풍을 먼저 쓴다(상한 없음). */
export function lengthen(g: Game, ms: number): Game {
  if (g.place.at !== "sea" || ms <= 0) return g;
  const v = g.place.voyage;
  let sailedMs = v.sailedMs;
  let tailwindMs = g.tailwindMs;
  if (sailedMs >= v.lengthMs) {
    const use = Math.min(tailwindMs, ms);
    sailedMs += use;
    tailwindMs -= use;
  }
  const voyage = openEvents({ ...v, lengthMs: v.lengthMs + ms, sailedMs });
  return { ...g, place: { at: "sea", voyage }, tailwindMs };
}

/** 다음 사건이나 도착까지 남은 밀리초. 정박 중이거나 도착했으면 null. */
export function msToNext(g: Game): number | null {
  if (g.place.at !== "sea") return null;
  const v = g.place.voyage;
  if (v.sailedMs >= v.lengthMs) return null;
  let next = v.lengthMs;
  for (const e of v.events) {
    if (e.state === "ahead" && e.atMs < next) next = e.atMs;
  }
  return next - v.sailedMs;
}