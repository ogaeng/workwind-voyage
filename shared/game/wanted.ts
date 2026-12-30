import type { RuleCatalog } from "../content/types";
import type { FoeId, Game, Job } from "../schema";
import { bornAt } from "./jobs";
import { FOES, RULES, WANTED } from "./rules";
import { regionOf } from "./sea";

/** 수배가 붙는 붉은 돛의 선장인가. */
export const isWanted = (foe: FoeId | null): boolean =>
  Object.values(WANTED).some((foes: readonly FoeId[]) => foe !== null && foes.includes(foe));

/** 지금 부두에 수배가 붙어 있어야 할 선장. 없으면 null. */
export function wantedHere(g: Game): FoeId | null {
  if (g.place.at !== "port" || g.captain.dream !== "fleet" || g.captain.done !== null) return null;
  if (!g.beaten.includes("red") || g.jobs.some((j) => j.kind === "hunt")) return null;
  const region = regionOf(g.sea, g.place.port);
  if (region !== "fog" && region !== "far") return null;
  const foes: readonly FoeId[] = WANTED[region];
  return foes.find((f) => !g.beaten.includes(f)) ?? null;
}

/** 수배를 붙일 자리: 보통 현상금의 자리, 빈자리, 가장 오래된 글의 차례다. */
function slotFor(offers: Job[], arrivals: number): number {
  const hunt = offers.findIndex((j) => j.kind === "hunt");
  if (hunt !== -1) return hunt;
  if (offers.length < RULES.offersPerPort) return offers.length;
  const born = offers.map((j) => bornAt(j.id) ?? arrivals);
  return born.indexOf(Math.min(...born));
}

/** 지금 부두에 수배를 맞춘다. 붙일 것이 없거나 이미 붙어 있으면 받은 g. */
export function postWanted(g: Game, cat: RuleCatalog, r: () => number): Game {
  const foe = wantedHere(g);
  if (foe === null || g.place.at !== "port") return g;
  const port = g.place.port;
  const offers = g.offers[port] ?? [];
  const text = cat.jobs.find((t) => t.only !== undefined && t.foe === foe);
  if (text === undefined || offers.some((j) => j.foe === foe)) return g;

  // 목적지는 이 항구가 아닌 같은 해역의 항구.
  const region = regionOf(g.sea, port);
  const samePorts = g.sea.ports.filter((p) => p.region === region && p.id !== port).map((p) => p.id);
  const to = samePorts[Math.floor(r() * samePorts.length)];
  // 일반 의뢰와 번호를 나누되 bornAt이 읽는 끝 두 숫자는 유지한다.
  const usedIds = new Set([...offers, ...g.jobs].map((j) => j.id));
  let seq = 0;
  while (usedIds.has(`${port}-${g.arrivals}-${seq}`)) seq += 1;
  const job: Job = { id: `${port}-${foe}-${g.arrivals}-${seq}`, text: text.id, kind: "hunt", from: port, to, foe, good: null, count: 0, cells: 0, pay: FOES[foe].bounty, gift: null };

  const next = [...offers];
  next[slotFor(offers, g.arrivals)] = job;
  return { ...g, offers: { ...g.offers, [port]: next } };
}

/** 모든 부두에서 수배를 뗀다. foe가 없으면 셋 다, 그리고 맡은 것도. */
export function dropWanted(g: Game, foe?: FoeId): Game {
  const gone = (j: Job): boolean => isWanted(j.foe) && (foe === undefined || j.foe === foe);
  const posted = Object.values(g.offers).some((list) => list.some(gone));
  const taken = foe === undefined && g.jobs.some(gone);
  if (!posted && !taken) return g;
  const offers = Object.fromEntries(Object.entries(g.offers).map(([port, list]) => [port, list.filter((j) => !gone(j))]));
  return { ...g, offers, jobs: taken ? g.jobs.filter((j) => !gone(j)) : g.jobs };
}
