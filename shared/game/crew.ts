import type { CrewId, Game, Mate, PortId, Tales } from "../schema";
import { CREW, RULES, TRIPS } from "./rules";

export type Trip = keyof typeof TRIPS;

/** 사연을 다 들은 수. 이 이상이면 항해 재주의 셋째 값이다. */
const TALE_FULL = 4;

/** 탄 선원 가운데 이 항해 재주를 가진 사람의 값. 없거나 사기가 0이면 없을 때의 값이고, 사연을 넷 다 들었으면 셋째 값이다. 등급은 보지 않는다. */
export function tripOf(g: Pick<Game, "crew">, key: Trip): number {
  const mine = g.crew.filter((m) => m.aboard && m.mood > 0 && CREW[m.id].trip === key);
  if (mine.some((m) => m.tale >= TALE_FULL)) return TRIPS[key][2];
  if (mine.length > 0) return TRIPS[key][1];
  return TRIPS[key][0];
}

/** 이 항구의 주점에서 기다리는 선원. 등급 2부터, 타고 있지 않을 때만. 없으면 null. */
export function guestAt(g: Game, port: PortId): CrewId | null {
  if (g.grade < 2) return null;
  const sp = g.sea.ports.find((p) => p.id === port);
  if (!sp || sp.crew === null) return null;
  if (g.crew.some((m) => m.id === sp.crew && m.aboard)) return null;
  return sp.crew;
}

/** 태우는 데 드는 돈. 한 번이라도 태운 선원이면 0, 아니면 그 항구 해역의 RULES.crew.fee. */
export function feeOf(g: Game, port: PortId, id: CrewId): number {
  if (g.crew.some((m) => m.id === id)) return 0;
  const sp = g.sea.ports.find((p) => p.id === port);
  return sp === undefined || sp.region === "off" ? 0 : RULES.crew.fee[sp.region]; // 지도 밖에는 기다리는 선원이 없다
}

/** 같은 직책이라 자리를 내줄 선원. 없으면 null. */
export function swapFor(g: Pick<Game, "crew">, id: CrewId): CrewId | null {
  const role = CREW[id].role;
  const swap = g.crew.find((m) => m.aboard && CREW[m.id].role === role);
  return swap === undefined ? null : swap.id;
}

/** 선원을 태운다. 정박한 항구의 손님(guestAt)이고 돈이 될 때만. 같은 직책이 타고 있으면 그 선원은 내린다(기록은 남는다). 처음 태우면 crew 끝에 { aboard: true, mood: start, sailed: 0, tale: 들은 사연의 수(tales) }로 붙는다. 못 하면 받은 g. */
export function hire(g: Game, id: CrewId, tales: Tales = {}): Game {
  if (g.place.at !== "port") return g;
  const port = g.place.port;
  if (guestAt(g, port) !== id) return g;
  const fee = feeOf(g, port, id);
  if (g.money < fee) return g;
  const swap = swapFor(g, id);
  const crew: Mate[] = g.crew.map((m) => {
    if (m.id === id) return { ...m, aboard: true };
    if (swap !== null && m.id === swap) return { ...m, aboard: false };
    return m;
  });
  const boarded = g.crew.some((m) => m.id === id)
    ? crew
    : [...crew, { id, aboard: true, mood: RULES.crew.start, sailed: 0, tale: tales[id] ?? 0 }];
  return { ...g, money: g.money - fee, crew: boarded };
}

/** 한턱의 값: 탄 사람 수 × RULES.crew.treat. 정박 중이 아니거나, 탄 사람이 없거나, 이미 냈거나, 모두 사기가 가득하면 null. */
export function treatCost(g: Game): number | null {
  if (g.place.at !== "port" || g.place.treated === true) return null;
  const aboard = g.crew.filter((m) => m.aboard);
  if (aboard.length === 0) return null;
  if (aboard.every((m) => m.mood >= RULES.crew.mood)) return null;
  return aboard.length * RULES.crew.treat;
}

/** 한턱낸다. 탄 선원 모두의 사기가 RULES.crew.cheer만큼 오르고(가장 높은 사기까지) 이번 정박에 treated가 붙는다. 못 하거나 돈이 모자라면 받은 g. */
export function treat(g: Game): Game {
  if (g.place.at !== "port") return g;
  const cost = treatCost(g);
  if (cost === null || g.money < cost) return g;
  const crew = g.crew.map((m) => (m.aboard ? { ...m, mood: Math.min(RULES.crew.mood, m.mood + RULES.crew.cheer) } : m));
  return { ...g, money: g.money - cost, crew, place: { ...g.place, treated: true } };
}

/** 탄 선원 모두의 사기를 n만큼 내린다(0까지). 항해 재주 cheer만큼 덜 내려간다. 바뀐 것이 없으면 받은 g. */
export function moodDown(g: Game, n: number): Game {
  const drop = n - tripOf(g, "cheer");
  if (drop <= 0) return g;
  let changed = false;
  const crew = g.crew.map((m) => {
    if (!m.aboard) return m;
    const mood = Math.max(0, m.mood - drop);
    if (mood === m.mood) return m;
    changed = true;
    return { ...m, mood };
  });
  return changed ? { ...g, crew } : g;
}

/** 탄 선원 가운데 사기가 가장 낮은 한 사람의 사기를 1 올린다(같으면 먼저 탄 사람). 모두 가득하거나 탄 사람이 없으면 받은 g. */
export function moodUp(g: Game): Game {
  let idx = -1;
  let lowest: number = RULES.crew.mood;
  g.crew.forEach((m, i) => {
    if (!m.aboard || m.mood >= lowest) return;
    lowest = m.mood;
    idx = i;
  });
  if (idx === -1) return g;
  const crew = g.crew.map((m, i) => (i === idx ? { ...m, mood: Math.min(RULES.crew.mood, m.mood + 1) } : m));
  return { ...g, crew };
}

/** 항해를 하나 마쳤다: 탄 선원 모두의 sailed가 1 늘고, 항해 재주 mend만큼 선체가 고쳐진다(hullMax까지). 탄 사람이 없으면 받은 g. */
export function sailedTogether(g: Game): Game {
  if (!g.crew.some((m) => m.aboard)) return g;
  const crew = g.crew.map((m) => (m.aboard ? { ...m, sailed: m.sailed + 1 } : m));
  return { ...g, crew, hull: Math.min(RULES.hullMax, g.hull + tripOf(g, "mend")) };
}
