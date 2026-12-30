import type { CrewId, DreamId, GoodId, PortId, Region, View } from "../schema";
import { bondOf } from "./bond";
import { type JobRow, jobRows, jobsAt, lowMemo } from "./jobstate";
import { LAST_ISLE } from "./names";
import { standing } from "./rep";
import { CREW, RULES } from "./rules";

/** 다른 항구에서 본 값으로 셈한 이 물건의 형편. */
export type Deal =
  | { k: "unknown" } // 다른 항구의 시세를 본 적이 없다
  | { k: "gain"; to: PortId; won: number; trips: number; gain: number } // 지금 사서 거기 팔면 개당 남는다
  | { k: "here"; to: PortId; won: number; trips: number } // 가진 것이 있고 여기가 가장 비싸다
  | { k: "there"; to: PortId; won: number; trips: number } // 가진 것이 있고 거기가 더 비싸지만 새로 살 만큼은 아니다
  | { k: "loss"; to: PortId; won: number; trips: number }; // 가진 것이 없고 지금 사면 손해다

/** 두 항구 가운데 더 먼 해역. 바다에서는 가는 뱃길의 해역이다. */
export function seaOf(v: View, a: PortId | undefined = v.sea?.from ?? v.port?.id, b: PortId | undefined = v.sea?.to): Region {
  const regions = v.ports.filter((p) => p.id === a || p.id === b).map((p) => p.region);
  return regions.includes("off") ? "off" : regions.includes("far") ? "far" : regions.includes("fog") ? "fog" : "near";
}

/** 지금 항구를 뺀 다른 항구의 메모 가운데 이 물건을 가장 비싸게(같으면 가장 최근에) 본 곳. 바다에서는 모든 항구를 본다. */
export function bestMemo(v: View, good: GoodId): { to: PortId; won: number; n: number } | null {
  let best: { to: PortId; won: number; n: number } | null = null;
  for (const p of v.ports) {
    if (p.id === v.port?.id || p.memo === null) continue;
    const won = p.memo.sell[good];
    if (won === undefined) continue;
    if (best === null || won > best.won || (won === best.won && p.memo.n > best.n)) best = { to: p.id, won, n: p.memo.n };
  }
  return best;
}

/** sold개를 먼저 판 다음 하나를 팔 때 받을 값. 팔수록 내리고, 시장처럼 내림한다. */
const nextSell = (sell: number, sold: number): number => Math.floor(sell * RULES.step ** -sold + 1e-9);

/** 지금 취급하는 시장을 우선하고, 그 밖엔 방문한 다른 항구의 가장 최근 취급 기록만 쓴다. */
export function lastSource(v: View, good: GoodId): PortId | null {
  if (v.port?.goods.some((g) => g.good === good)) return v.port.id;
  let best: PortId | null = null, recent = -1;
  for (const p of v.ports) {
    if (p.id === v.port?.id || !p.known || p.memo === null || p.memo.sell[good] === undefined || p.memo.n <= recent) continue;
    best = p.id;
    recent = p.memo.n;
  }
  return best;
}

/** 지금 여러 개 사서 다른 항구에 팔 때, 하나 더 사도 남는 데까지의 개수. 가진 have개도 거기서 함께 판다고 본다. */
export function gainCount(totals: number[], sell: number, have: number): number {
  let n = 0;
  while (n < totals.length && nextSell(sell, have + n) > totals[n] - (n > 0 ? totals[n - 1] : 0)) n += 1;
  return n;
}

/** 다른 항구의 시세로 이 물건을 지금 사서 파면 어떻게 되는지. 가진 것까지 거기서 판다고 본다. */
export function dealOf(v: View, good: GoodId): Deal {
  if (v.port === null) return { k: "unknown" };
  const price = v.port.goods.find((g) => g.good === good);
  if (price === undefined) return { k: "unknown" };
  const best = bestMemo(v, good);
  if (best === null) return { k: "unknown" };
  const trips = v.arrivals - best.n;
  const seen = { to: best.to, won: best.won, trips };
  const have = spareOf(v, good), gain = nextSell(best.won, have) - price.buy;
  if (gain > 0) return { k: "gain", ...seen, gain };
  if (have === 0) return { k: "loss", ...seen };
  if (best.won > price.sell) return { k: "there", ...seen };
  return { k: "here", ...seen };
}

/** 맡은 구해 오기 의뢰에 드는 이 물건의 개수. */
export const jobNeed = (v: Pick<View, "jobs">, good: GoodId): number => v.jobs.reduce((sum, j) => (j.kind === "fetch" && j.good === good ? sum + j.count : sum), 0);

/** 여기서 사서 채우면 남는 구해 오기 의뢰에 아직 모자란 개수. 삯이 모자란 것을 살 돈과 가진 것을 여기서 팔 돈만 못한 의뢰는 세지 않는다. */
export function jobShort(v: View, good: GoodId): number {
  const g = v.port?.goods.find((x) => x.good === good);
  if (g === undefined) return 0;
  // n개를 사거나 파는 값. 돈이나 칸이 모자라 셈이 없으면 지금 값으로 어림한다.
  const cost = (totals: number[], n: number, each: number): number => (n === 0 ? 0 : totals[n - 1] ?? each * n);
  let have = v.goods[good] ?? 0, short = 0;
  for (const j of v.jobs) {
    if (j.kind !== "fetch" || j.good !== good) continue;
    const held = Math.min(have, j.count), miss = j.count - held;
    if (j.pay <= cost(g.buyTotals, short + miss, g.buy) - cost(g.buyTotals, short, g.buy) + cost(g.sellTotals, held, g.sell)) continue;
    have -= held;
    short += miss;
  }
  return short;
}

/** 지금 사서 남는 데까지의 개수. 먼저 의뢰에 모자란 것을 채우고, 그 뒤로는 다른 항구에 sell에 판다고 본다. */
export function worthCount(v: View, good: GoodId, totals: number[], sell: number): { jobs: number; all: number } {
  const jobs = Math.min(jobShort(v, good), totals.length), paid = jobs === 0 ? 0 : totals[jobs - 1];
  return { jobs, all: jobs + gainCount(totals.slice(jobs).map((t) => t - paid), sell, spareOf(v, good)) };
}

/** 가진 것에서 의뢰에 쓸 것을 뺀, 팔아도 되는 개수. */
export const spareOf = (v: Pick<View, "jobs" | "goods">, good: GoodId): number => Math.max(0, (v.goods[good] ?? 0) - jobNeed(v, good));

/** 권한 장사의 물건을 이미 실었나. 그러면 lead.to는 살 곳이 아니라 팔러 갈 곳이다. */
export const leadHeld = (v: View): boolean => v.lead !== null && spareOf(v, v.lead.good) > 0;

/** 다음 목표. 안개 앞(큰 배와 발견), 그 뒤는 이루지 못한 꿈의 다음 걸음. 꿈이 없거나 이뤘으면 가장 큰 배, 숨은 섬 여섯, 옛 해도 조각, 지도 밖에 갈 배, 지도 밖의 곳, 모든 항구의 오랜 단골의 차례다. */
export type Goal = { k: "fog"; ship: boolean; found: number } | { k: "big" } | { k: "isles"; n: number; max: number } | { k: "bond"; n: number; max: number } | { k: "done" }
  | { k: "shards"; n: number; max: number } | { k: "ship4" } | { k: "off"; n: number; max: number }
  | { k: "dream"; dream: DreamId; step: 1 | 2 | 3; lack: "big" | "off" | "name" | null }; // lack: 걸음에 앞서 모자란 것. 먼 바다의 배, 지도 밖에 갈 배, 찾은 곳의 이름

/** 이름 적기의 꿈에서 걸음에 앞서 할 일. */
function chartLack(v: View): "big" | "off" | "name" | null {
  if (v.grade < 3) return "big";
  if (v.grade < 4 && v.shards !== null && v.shards.n >= RULES.shards) return "off";
  return v.naming.some((x) => x.at !== LAST_ISLE && !v.captain.names.some((n) => n.id === x.at)) ? "name" : null;
}

export function goalOf(v: View): Goal {
  if (v.fog === "no") return { k: "fog", ship: v.grade >= 2, found: Math.min(RULES.goalFound, v.nearFound) };
  const { dream, me, steps } = v.captain;
  if (dream !== null && me === null) {
    const short = steps.findIndex((s) => s.n < s.max);
    const step = short === 0 ? 1 : short === 1 ? 2 : 3; // 3: 둘을 채웠으니 마지막 항해
    const big = v.grade < 3 && (step === 3 || (step === 2 && dream !== "promise"));
    return { k: "dream", dream, step, lack: dream === "chart" ? chartLack(v) : big ? "big" : null };
  }
  if (v.grade < 3) return { k: "big" };
  if (v.isles.length < RULES.farFound) return { k: "isles", n: v.isles.length, max: RULES.farFound };
  if (v.grade < 4) {
    const got = v.shards?.n ?? 0;
    return got < RULES.shards ? { k: "shards", n: got, max: RULES.shards } : { k: "ship4" };
  }
  if (v.offmap !== null && v.offmap.left > 0) {
    const found = v.offmap.places.filter((p) => p.found).length;
    return { k: "off", n: found, max: found + v.offmap.left };
  }
  const n = v.ports.filter((p) => bondOf(v, p.id) === 3).length;
  return n >= v.ports.length ? { k: "done" } : { k: "bond", n, max: v.ports.length };
}

export type Hint =
  | { k: "job"; rows: JobRow[] }
  | { k: "get"; good: GoodId } // 의뢰에 쓸 물건을 구할 곳: 시세가 낮던 항구
  | { k: "cargo"; good: GoodId; n: number; won: number }
  | { k: "rumor"; good: GoodId; dir: "up" | "down" }
  | { k: "lead"; good: GoodId } // 첫 정박: 실은 것을 비싸게 팔 곳
  | { k: "grow"; step: number } // 상단: 투자할 수 있는 항구
  | { k: "mate"; crew: CrewId; n: number } // 약속: 기다리는 선원
  | { k: "wanted" } // 붉은 돛: 못 이긴 선장이 있는 해역
  | { k: "red" } // 붉은 돛: 아직 못 이긴 붉은 돛이 나오는 안개 해역
  | { k: "ship4" } // 지도 밖에 갈 배를 파는 먼 바다
  | { k: "off" } // 지도 밖으로 가는 뱃길
  | { k: "gate"; region: "fog" | "far" } // 아는 항구가 없는 새 해역으로 이어진 항구
  | { k: "new" };

/** 그 항구로 가면 꿈에 보탬이 되는 일. 많아야 하나다. */
function dreamHint(v: View, to: PortId): Hint | null {
  const { dream, me, sailed, wanted } = v.captain;
  const port = v.ports.find((p) => p.id === to);
  if (v.port === null || port === undefined) return null;
  const here = v.ports.find((p) => p.id === v.port?.id)?.region;
  // 이름 적기의 꿈이거나, 꿈이 없거나, 이룬 선장에게는 지도 밖의 일을 알린다.
  if (dream === "chart" || dream === null || me !== null) {
    if (v.grade === 3 && v.shards !== null && v.shards.n >= RULES.shards && v.money >= RULES.grade4Price) {
      return port.region === "far" && here !== "far" ? { k: "ship4" } : null;
    }
    if (v.offmap === null || port.region !== "off" || here === "off") return null;
    // 다 찾았어도 두 걸음을 채웠으면 마지막 항해를 떠날 곳이다.
    const ready = dream === "chart" && me === null && v.captain.steps.every((s) => s.n >= s.max);
    return v.offmap.left > 0 || ready ? { k: "off" } : null;
  }
  switch (dream) {
    case "trade": {
      if (v.grade < 3 || port.owner === null || port.region === "off") return null;
      const invested = (id: PortId): number => v.invested[id] ?? 0;
      const top = Math.max(0, ...v.ports.filter((p) => p.region === port.region).map((p) => invested(p.id)));
      const step = invested(to), price = RULES.invest.price[step];
      const friendly = ["warm", "kin"].includes(standing(v.rep[port.owner]));
      return top < RULES.invest.price.length && step === top && friendly && price !== undefined && v.money >= price ? { k: "grow", step: step + 1 } : null;
    }
    case "promise": {
      if (v.grade < 2) return null; // 작은 배는 선원을 못 태운다
      const mate = sailed.find((s) => s.port === to && !s.aboard && s.n < RULES.dream.sailed);
      if (mate === undefined) return null;
      const same = v.crew.find((m) => m.aboard && CREW[m.id].role === CREW[mate.crew].role);
      // 같은 직책을 내려야 하면 도착해 열 번을 채울 때부터 알린다.
      return same === undefined || same.sailed + 1 >= RULES.dream.sailed ? { k: "mate", crew: mate.crew, n: mate.n } : null;
    }
    case "fleet": {
      // 첫 걸음: 붉은 돛은 안개 해역에서만 나온다. 먼 바다로 옮겨 가면 다시 만날 일이 없으니 돌아갈 길을 알린다.
      if (wanted === null) return v.captain.steps[0] !== undefined && v.captain.steps[0].n < v.captain.steps[0].max && here !== "fog" && port.region === "fog" && !["warm", "kin"].includes(standing(v.rep.red)) ? { k: "red" } : null;
      if (wanted.blocked || v.jobs.some((j) => j.kind === "hunt")) return null;
      const left: readonly Region[] = wanted.left;
      return here !== undefined && !left.includes(here) && left.includes(port.region) ? { k: "wanted" } : null;
    }
  }
}

/** 그 항구가 아직 아는 항구가 없는 안개 해역이나 먼 바다의 항구이거나 그리로 이어져 있으면 그 해역. 해도의 "~에서 안개 해역으로"를 출항 칸에서도 알린다. */
function gateOf(v: View, to: PortId): Hint | null {
  const regionOf = (id: PortId): Region | undefined => v.ports.find((p) => p.id === id)?.region;
  const from = regionOf(to);
  if (from === "off") return null; // 지도 밖은 먼 바다를 지나온 뒤다
  for (const region of ["fog", "far"] as const) {
    if (v.ports.some((p) => p.region === region && p.known)) continue;
    if (from === region) return { k: "gate", region }; // 그 해역의 첫 항구로 바로 가는 줄
    if (v.port?.departs.some((d) => regionOf(d.to) === region)) continue; // 여기서 바로 갈 수 있으면 그 줄이 알린다
    if (v.routes.some(([a, b]) => (a === to && regionOf(b) === region) || (b === to && regionOf(a) === region))) return { k: "gate", region };
  }
  return null;
}

/** 떠날 때 알릴 것. 의뢰, 꿈의 일, 의뢰에 쓸 물건, 짐(첫 정박이면 권한 장사), 소문 순으로 많아야 셋. 할 말이 없는데 처음 가는 곳이면 새 소식 하나. */
export function departHints(v: View, to: PortId): Hint[] {
  const hints: Hint[] = [];
  const rows = jobsAt(v, to);
  if (rows.length > 0) hints.push({ k: "job", rows });
  const dream = dreamHint(v, to);
  if (dream !== null) hints.push(dream);
  const gate = gateOf(v, to);
  if (gate !== null) hints.push(gate);
  // 의뢰에 쓸 물건을 한 번씩 본다. 맡은 의뢰를 모두 끝내기에 모자라고, 시세가 낮던 곳이 이 항구면 구할 곳이다.
  // 의뢰마다의 형편으로는 알 수 없다. 여기와 거기의 의뢰를 저마다 채울 수 있어도 한 몫뿐이면 모자라다.
  const seen = new Set<GoodId>();
  for (const { job } of jobRows(v, to)) {
    if (hints.length >= 3) break;
    if (job.kind !== "fetch" || job.good === null || seen.has(job.good)) continue;
    seen.add(job.good);
    if (jobNeed(v, job.good) > (v.goods[job.good] ?? 0) && lowMemo(v, job.good)?.to === to) hints.push({ k: "get", good: job.good });
  }
  if (hints.length < 3 && v.port !== null) {
    const memo = v.ports.find((p) => p.id === to)?.memo ?? null;
    if (memo !== null) {
      let best: { good: GoodId; n: number; won: number; gain: number } | null = null;
      for (const g of v.port.goods) {
        const n = spareOf(v, g.good), won = memo.sell[g.good];
        if (n < 1 || won === undefined || won <= g.sell) continue;
        const gain = (won - g.sell) * n;
        if (best === null || gain > best.gain) best = { good: g.good, n, won, gain };
      }
      if (best !== null) hints.push({ k: "cargo", good: best.good, n: best.n, won: best.won });
    } else if (v.lead?.to === to && leadHeld(v)) hints.push({ k: "lead", good: v.lead.good }); // 본 값이 없는 첫 정박
  }
  for (const r of v.rumors) {
    if (hints.length >= 3) break;
    if (r.port === to) hints.push({ k: "rumor", good: r.good, dir: r.dir });
  }
  if (hints.length === 0) {
    const port = v.ports.find((p) => p.id === to);
    if (port !== undefined && !port.known) hints.push({ k: "new" });
  }
  return hints;
}

/** 들을 섬 이야기가 남았나. 못 찾은 섬마다 셋을 다 들었으면 없다. */
export const moreTales = (v: Pick<View, "isles" | "clues">): boolean => v.isles.length + v.clues.filter((c) => Object.keys(c.hint).length === 3).length < RULES.farFound;
