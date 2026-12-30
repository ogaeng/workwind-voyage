import { CATALOG } from "../../shared/content";
import type { Catalog } from "../../shared/content/types";
import type { Action, CrewId, DreamId, Game, GoodId, PortId, Region, SavedState, View } from "../../shared/schema";
import { emptyClock } from "../../shared/game/clock";
import { freshGame } from "../../shared/game/act";
import { goalOf } from "../../shared/game/hints";
import { LAST_ISLE } from "../../shared/game/names";
import { succeed } from "../../shared/game/retire";
import { CREW, FAR_GOODS, FOG_GOODS, GOODS, NEAR_GOODS, PARTS, RULES } from "../../shared/game/rules";
import { standing } from "../../shared/game/rep";
import { isWanted } from "../../shared/game/wanted";
import { captain, offCell, play, playerNames, searchCells, supplyNeed, type Player, type Result, type Style } from "./players";

/** 꿈을 좇는 모의 선장. 장사와 싸움은 생각하는 선장에게 맡기고, 꿈에 드는 일만 앞세운다. 화면에 보이는 것만 본다. */

const REGIONS: { r: Region; goods: readonly GoodId[] }[] = [{ r: "near", goods: NEAR_GOODS }, { r: "fog", goods: FOG_GOODS }, { r: "far", goods: FAR_GOODS }];
const SPARE = 300;        // 꿈에 돈을 쓰고도 남겨 둘 돈
const FORGOT = 10;        // 이만큼 항해하도록 먼 바다에 안 갔으면 잊은 것이다
const LAND_MAST = 2;      // 지도 밖의 칸에 닿았을 때 돛대에서 살피는 선택

const regionAt = (v: View, id: PortId): Region => v.ports.find((p) => p.id === id)?.region ?? "near";
const free = (v: View): number => Math.max(0, v.cells.max - v.cells.used);
const held = (v: View, good: GoodId): number => v.goods[good] ?? 0;

/** goal인 가장 가까운 항구로 가는 첫걸음. 지금 있는 곳은 빼고 찾는다. 없으면 null. */
function toward(v: View, goal: (id: PortId) => boolean): PortId | null {
  const at = v.port?.id;
  if (at === undefined) return null;
  const first = new Map<PortId, PortId>();
  let ring: PortId[] = (v.port?.departs ?? []).map((d) => d.to);
  for (const id of ring) first.set(id, id);
  while (ring.length > 0) {
    const hit = ring.find(goal);
    if (hit !== undefined) return first.get(hit) ?? null;
    const next: PortId[] = [];
    for (const [a, b] of v.routes) for (const [x, y] of [[a, b], [b, a]]) {
      if (!ring.includes(x) || y === at || first.has(y)) continue;
      first.set(y, first.get(x)!);
      next.push(y);
    }
    ring = next;
  }
  return null;
}

/** 떠난다. 그 길의 보급이 모자라고 살 수 있으면 먼저 산다. */
function leave(v: View, to: PortId): Action {
  const lack = Math.min(supplyNeed(v) - v.supply, free(v), Math.floor(v.money / RULES.supplyPrice));
  return lack > 0 ? { type: "supply", count: lack } : { type: "depart", to };
}

/** 마지막 항해의 보급을 채울 만큼 채우고 떠난다. */
function goLast(v: View): Action {
  const lack = Math.min((v.port?.last?.supply ?? 0) - v.supply, free(v), Math.floor((v.money - (v.port?.last?.pays.money ?? 0)) / RULES.supplyPrice));
  return lack > 0 ? { type: "supply", count: lack } : { type: "last" };
}

/** 그 항구에서 이 물건을 살 수 있을까. 가 봤으면 본 대로, 아니면 그 물건이 나는 해역의 항구로 친다. */
const sells = (v: View, id: PortId, goods: readonly GoodId[], home: Region): boolean => {
  const memo = v.ports.find((p) => p.id === id)?.memo ?? null;
  return memo === null ? regionAt(v, id) === home : goods.some((good) => memo.sell[good] !== undefined);
};

/** goods 가운데 하나를 n개까지 채운다: 여기서 팔면 사고, 칸이 없으면 필요 없는 것을 팔고, 없으면 파는 곳으로 간다. 돈이 keep 아래로 내려가면 null. */
function gather(v: View, goods: readonly GoodId[], n: number, home: Region, keep: number, needed: (good: GoodId) => boolean): Action | null {
  const here = v.port!.goods.filter((g) => goods.includes(g.good)).sort((a, b) => a.buy - b.buy)[0];
  if (here === undefined) { const to = toward(v, (id) => sells(v, id, goods, home)); return to === null ? null : leave(v, to); }
  if (free(v) === 0) {
    const junk = v.port!.goods.find((g) => held(v, g.good) > 0 && !needed(g.good));
    if (junk !== undefined) return { type: "sell", good: junk.good, count: held(v, junk.good) };
    // 여기서 받아 주지 않는 짐이면 받아 줄 곳으로 간다.
    const rest = (Object.keys(v.goods) as GoodId[]).filter((good) => held(v, good) > 0 && !needed(good));
    const to = rest.length === 0 ? null : toward(v, (id) => v.ports.some((x) => x.id === id && x.memo !== null && rest.some((good) => x.memo!.sell[good] !== undefined)));
    return to === null ? null : { type: "depart", to };
  }
  let count = 0;
  while (count < Math.min(n, free(v), here.buyTotals.length) && v.money - here.buyTotals[count] >= keep) count++;
  return count === 0 ? null : { type: "buy", good: here.good, count };
}

/** 상단: 해역마다 한 항구를 끝까지 키우고, 세 바다의 물건을 모아 잔치를 연다. */
function trade(v: View): Action | null {
  const p = v.port!, last = p.last;
  if (last !== null) {
    if (last.ok) return goLast(v);
    const need = (r: Region) => last.needs.find((x) => x.k === r)!, lacks = REGIONS.filter(({ r }) => need(r).n < need(r).max).reverse(); // 비싼 먼 바다의 물건부터
    // 남은 것을 다 사고도 잔치 비용이 남을 때만 모은다. 아니면 장사를 더 한다.
    if (v.money < RULES.dream.feast + lacks.reduce((sum, { r, goods }) => sum + (need(r).max - need(r).n) * GOODS[goods[0]] * 1.6, SPARE)) return null;
    if (lacks.length === 0) return null;
    const { r, goods } = lacks[0];
    return gather(v, goods, need(r).max - need(r).n, r, RULES.dream.feast, () => true) ?? (free(v) === 0 ? spare(v) : null);
  }
  if (v.grade < 3) return null;
  const warm = (id: PortId): boolean => { const o = v.ports.find((x) => x.id === id); return o !== undefined && ["warm", "kin"].includes(standing(v.rep[o.owner])); };
  const step = (id: PortId): number => v.invested[id] ?? 0, price = (id: PortId): number => RULES.invest.price[step(id)] ?? Infinity;
  /** 키울 항구: 하던 곳, 친한 곳, 평판이 높은 곳의 차례. */
  const goals = REGIONS.flatMap(({ r }) => {
    const ports = v.ports.filter((x) => x.region === r);
    if (ports.some((x) => step(x.id) === 3)) return [];
    return [...ports].sort((a, b) => step(b.id) - step(a.id) || Number(warm(b.id)) - Number(warm(a.id)) || v.rep[b.owner] - v.rep[a.owner])[0].id;
  }).filter((id) => warm(id) && v.money >= price(id) + SPARE);
  if (goals.includes(p.id)) return { type: "invest" };
  const to = toward(v, (id) => goals.includes(id));
  return to === null ? null : { type: "depart", to };
}
/** 해역마다 셋을 넘긴 물건을 판다. */
function spare(v: View): Action | null {
  for (const { goods } of REGIONS) {
    const sum = goods.reduce((n, g) => n + held(v, g), 0);
    const sell = v.port!.goods.find((g) => goods.includes(g.good) && held(v, g.good) > 0);
    if (sum > RULES.dream.goods && sell !== undefined) return { type: "sell", good: sell.good, count: Math.min(held(v, sell.good), sum - RULES.dream.goods) };
  }
  return null;
}

/** 약속: 열 번을 채운 직책부터 바꿔 태우고, 간직하던 물건을 모아 먼 바다의 항구에서 떠난다. */
function promise(v: View): Action | null {
  const p = v.port!, last = p.last;
  if (last !== null) {
    if (last.ok) return goLast(v);
    const lack = (k: string): boolean => last.needs.some((x) => x.k === k && x.n < x.max), keeps = FOG_GOODS as readonly GoodId[];
    // 남은 것을 다 살 수 있을 때만 모은다. 아니면 장사를 더 한다.
    if (v.grade < 3 || v.money < keeps.reduce((sum, good) => sum + (lack(good) ? GOODS[good] * 1.6 : 0), SPARE)) return null;
    for (const good of keeps) if (lack(good)) return gather(v, [good], 1, "fog", SPARE, (g) => keeps.includes(g));
    if (lack("mood") && p.treat !== null) return { type: "treat" };
    if (lack("port")) { const to = toward(v, (id) => regionAt(v, id) === "far"); return to === null ? null : leave(v, to); }
    if (lack("mood")) {
      // 짐을 꽉 채워 보급 없이 떠나면 한턱낸 사기가 도로 떨어진다. 필요 없는 짐부터 판다.
      const junk = free(v) === 0 && v.supply < supplyNeed(v) ? p.goods.find((g) => held(v, g.good) > 0 && !keeps.includes(g.good)) : undefined;
      if (junk !== undefined) return { type: "sell", good: junk.good, count: held(v, junk.good) };
      const to = toward(v, (id) => regionAt(v, id) === "far"); return to === null ? null : leave(v, to); // 다음 항구에서 또 한턱낸다
    }
    return null;
  }
  const n = (id: CrewId): number => v.captain.sailed.find((x) => x.crew === id)?.n ?? 0;
  const ok = (id: CrewId): boolean => n(id) < RULES.dream.sailed && !v.crew.some((m) => m.aboard && CREW[m.id].role === CREW[id].role && (m.id === id || m.sailed < RULES.dream.sailed));
  if (p.guest !== null && ok(p.guest.id) && v.money >= p.guest.fee + 150) return { type: "hire", crew: p.guest.id };
  const waiting = v.captain.sailed.filter((x) => x.port !== null && ok(x.crew)).map((x) => x.port);
  // 기다리는 곳을 아는 사람이 없으면 못 가 본 항구를 찾아가 본다.
  const to = toward(v, (id) => waiting.includes(id)) ?? (v.grade >= 2 && v.captain.sailed.length < Object.keys(CREW).length ? toward(v, (id) => regionAt(v, id) !== "far" && !v.ports.some((x) => x.id === id && x.known)) : null);
  return to === null ? null : { type: "depart", to };
}

/** 붉은 돛: 수배를 맡아 그 해역을 다니고, 포와 보강을 갖춰 기함에게 간다. */
function fleet(v: View): Action | null {
  const p = v.port!, last = p.last, w = v.captain.wanted, hurt = v.hull < RULES.hullMax && v.money >= p.repairCost;
  if (last !== null) {
    if (last.ok) return goLast(v);
    if (hurt) return { type: "repair" };
    for (const slot of ["gun", "plate"] as const) {
      const own = v.parts.owned.find((id) => PARTS[id].slot === slot && id !== `${slot}-plain`);
      if (v.parts[slot] !== `${slot}-plain`) continue;
      if (own !== undefined) return { type: "fitPart", part: own };
      const part = p.yard.find((id) => PARTS[id].slot === slot && v.money >= PARTS[id].price);
      if (part !== undefined) return { type: "buyPart", part };
      return null;
    }
    const to = regionAt(v, p.id) === "far" ? null : toward(v, (id) => regionAt(v, id) === "far");
    return to === null ? null : leave(v, to);
  }
  const hunt = v.jobs.find((j) => j.kind === "hunt");
  const near = w?.left.filter((x) => x !== "far" || v.grade >= 3) ?? []; // 지금 갈 수 있는 해역
  if (near.length > 0) {
    if (hunt !== undefined && !isWanted(hunt.foe)) return { type: "abandon", job: hunt.id };
    const poster = p.offers.find((j) => isWanted(j.foe));
    if (hunt === undefined && poster !== undefined) return v.jobs.length < RULES.jobsMax ? { type: "accept", job: poster.id } : { type: "abandon", job: v.jobs[0].id };
  }
  if (hunt !== undefined && (isWanted(hunt.foe) || hunt.foe === "red")) {
    if (hurt) return { type: "repair" };
    const to = p.id === hunt.to ? null : toward(v, (id) => id === hunt.to);
    return to === null ? null : { type: "depart", to };
  }
  if (near.length === 0) return null;
  const to = toward(v, (id) => near.includes(regionAt(v, id)));
  return to === null ? null : { type: "depart", to };
}

/** 이름을 짓는다. 물려받은 이름이 있으면 홀수째 선장은 그대로 두고, 짝수째 선장은 새로 짓는다. */
function nameIt(v: View, entry: View["naming"][number], cat: Catalog): Action | null {
  const { at, kept } = entry;
  const name = kept !== null && v.captain.n % 2 === 1 ? kept : playerNames(v, entry, cat)[0];
  return name === undefined ? null : { type: "name", at, name };
}

/** 부두에서 모자란 보급을 채운다. 칸이 없으면 팔 짐, 안 팔리는 짐, 의뢰의 짐의 차례로 비운다. 다 찼거나 더 할 것이 없으면 null. */
function stock(v: View, want: number): Action | null {
  const p = v.port!, lack = want - v.supply;
  if (lack <= 0) return null;
  if (free(v) < lack) {
    const sell = p.goods.find((g) => held(v, g.good) > 0);
    if (sell !== undefined) return { type: "sell", good: sell.good, count: Math.min(held(v, sell.good), lack - free(v)) };
    if (p.drops.length > 0) return { type: "drop", good: p.drops[0] };
    const job = v.jobs.filter((j) => j.cells > 0).sort((a, b) => b.cells - a.cells)[0];
    if (job !== undefined) return { type: "abandon", job: job.id };
  }
  const n = Math.min(lack, free(v), Math.floor(v.money / RULES.supplyPrice));
  return n > 0 ? { type: "supply", count: n } : null;
}

/** 새 이름 적기: 조각 셋, 지도 밖에 갈 배, 세 곳의 이름, 마지막 섬. */
function chart(v: View, cat: Catalog): Action | null {
  const p = v.port!, last = p.last, here = regionAt(v, p.id);
  const todo = v.naming.find((x) => x.at !== LAST_ISLE && !v.captain.names.some((n) => n.id === x.at));
  if (todo !== undefined) return nameIt(v, todo, cat);
  const go = (r: Region): Action | null => { const to = toward(v, (id) => regionAt(v, id) === r); return to === null ? null : leave(v, to); };
  if (v.grade === 3 && (v.shards?.n ?? 0) >= RULES.shards && v.money >= RULES.grade4Price + SPARE) return here === "far" ? { type: "upgrade" } : go("far");
  if (v.grade < 4) {
    // 장사에 빠져 먼 바다를 잊었으면 조각을 찾으러 간다.
    const seen = Math.max(...v.ports.filter((x) => x.region === "far").map((x) => x.memo?.n ?? 0));
    return v.grade === 3 && (v.shards?.n ?? 0) < RULES.shards && here !== "far" && (seen === 0 || v.arrivals - seen > FORGOT) ? go("far") : null;
  }
  if (here !== "off") return go("off");
  if (last !== null) {
    if (last.ok) return { type: "last" };
    if (v.hull < RULES.hullMax) return v.money >= p.repairCost ? { type: "repair" } : null;
    return stock(v, last.supply);
  }
  const cell = offCell(v);
  if (cell === null || p.explore === null) return null;
  return stock(v, p.explore.supply) ?? { type: "explore", cell };
}

const CHASE: Record<DreamId, (v: View, cat: Catalog) => Action | null> = { trade, promise, fleet, chart };

/** 다음 걸음에 먼 바다의 배가 있어야 하고 살 돈이 되면 안개 해역의 조선소로 간다. */
function shipyard(v: View): PortId | null {
  if (v.grade !== 2 || v.money < RULES.grade3Price + 700 || regionAt(v, v.port!.id) === "fog") return null;
  const g = goalOf(v);
  return g.k === "dream" && g.lack === "big" ? toward(v, (id) => regionAt(v, id) === "fog") : null;
}

/** 꿈을 좇는 선장. moved는 원래 가려던 곳 대신 꿈을 좇아 떠날 때마다 불린다. */
export function dreamer(dream: DreamId, over: Partial<Style> = {}, moved: (v: View, was: PortId, to: PortId) => void = () => {}): Player {
  const base = captain({ ...over, off: false, ...(dream === "trade" || dream === "chart" ? { invest: false } : {}) }); // 앞의 세 꿈은 지도 밖에 갈 까닭이 없다
  return (v, r, cat = CATALOG) => {
    const s = v.sea;
    if (s !== null) {
      if (s.last?.scene === "result") return { type: "lastSeen" };
      const isle = s.last?.scene === "name" ? v.naming.find((x) => x.at === LAST_ISLE) : undefined;
      if (isle !== undefined) return nameIt(v, isle, cat);
      const land = dream === "chart" ? s.events.find((e) => e.state === "open" && e.id === "o-land") : undefined;
      return land === undefined ? base(v, r, cat) : { type: "choose", event: land.index, choice: LAND_MAST }; // 다음 곳의 쪽을 듣는다
    }
    const p = v.port!, c = v.captain;
    if (c.dream === null && c.ask === "new") return { type: "dream", dream };
    if (c.dream !== dream || c.me !== null) return base(v, r, cat);
    const yard = shipyard(v), want: Action | null = yard === null ? CHASE[dream](v, cat) : { type: "depart", to: yard };
    // 지금 갈 수 있는 해역에 수배가 남았으면 보통 현상금을 맡지 않고, 수배를 맡을 자리를 비워 둔다.
    const now = c.wanted?.left.some((x) => x !== "far" || v.grade >= 3) ?? false;
    const seen = !now ? v : { ...v, port: { ...p, offers: v.jobs.length >= RULES.jobsMax - 1 ? [] : p.offers.filter((j) => j.kind !== "hunt") } };
    // 채비를 모으는 동안에는 모은 것을 도로 팔지 않게 꿈의 일만 한다. 나머지는 장사를 마치고 떠날 때만 길을 바꾼다.
    if (want !== null && ((p.last !== null && yard === null) || want.type !== "depart")) return want;
    const a = base(seen, r, cat);
    if (a !== null && a.type === "hire" && dream === "promise") return want ?? { type: "depart", to: p.departs[0].to };
    if (a === null || a.type !== "depart" || want === null || want.type !== "depart") return a;
    if (a.to !== want.to) moved(v, a.to, want.to);
    return want;
  };
}

export type Chase = Result & { one: number | null; two: number | null; done: number | null; last: Game };
/** 꿈을 이룰 때까지, 또는 max번 항해할 때까지. 걸음을 채운 때의 항해 수를 함께 적는다. */
export function chase(seed: number, p: Player, max: number, from?: SavedState): Chase {
  let one: number | null = null, two: number | null = null, done: number | null = null, last: Game | null = null;
  const x = play(seed, p, max, CATALOG, (g) => {
    last = g;
    if (g.captain.done !== null) done ??= g.arrivals;
    for (const e of g.log) if (e.k === "step") { if (e.step === 1) one ??= g.arrivals; else two ??= g.arrivals; }
  }, { from: from?.game, tales: from?.tales, past: from?.captains, stop: (g) => g.captain.done !== null });
  return { ...x, one, two, done, last: last! };
}

/** 보통 선장: 셋에 하나는 엉뚱한 곳으로 가고, 싸움과 사건에서 실수하고, 덜 사고, 고치지 않고 떠나기도 한다. */
export const steady = (p: Player): Player => (v, r, cat) => {
  const pick = <X>(xs: readonly X[]): X => xs[Math.floor(r() * xs.length)];
  const f = v.sea?.fight ?? null;
  if (f !== null && f.end === null) { const x = r(); return x < 0.05 ? { type: "mate" } : x < 0.85 ? p(v, r, cat) : { type: "fight", move: pick(f.can) }; }
  const open = v.sea?.events.find((e) => e.state === "open");
  if (open !== undefined && v.sea?.last === undefined && r() < 0.5) {
    const can = open.can.flatMap((ok, i) => (ok ? [i] : []));
    if (can.length > 0) return { type: "choose", event: open.index, choice: pick(can) };
  }
  const a = p(v, r, cat);
  if (a === null || v.port === null) return a;
  if (a.type === "buy" && r() < 0.35) return { ...a, count: Math.max(1, Math.ceil(a.count / 2)) };
  if (a.type === "repair" && r() < 0.4) return { type: "depart", to: pick(v.port.departs).to };
  if (a.type === "explore" && r() < 0.33) return { type: "explore", cell: pick(searchCells(v)) };
  if (a.type === "depart" && r() < 0.33) return { type: "depart", to: pick(v.port.departs).to };
  return a;
};

/** 여러 선장을 이어서 돌린다. 못 이루면 거기서 끝난다. 가장 많은 사연을 들은 사람을 데려간다. asked와 made: 돌리려던 선장과 이룬 선장의 수. */
export function saga(seed: number, dreams: DreamId[], max: number, over: Partial<Style> = {}): { runs: Chase[]; saved: SavedState; asked: number; made: number } {
  let saved: SavedState = { version: 5, game: freshGame(seed, [], { cat: CATALOG, now: 0 }), codex: [], tales: {}, captains: [], clock: emptyClock(0), notices: [] };
  const runs: Chase[] = [];
  for (const [i, dream] of dreams.entries()) {
    const x = chase(seed + i * 1_000, dreamer(dream, over), max, saved);
    runs.push(x);
    const g = x.last, tales = { ...saved.tales };
    for (const m of g.crew) tales[m.id] = Math.max(tales[m.id] ?? 0, m.tale);
    saved = { ...saved, game: g, tales, codex: [...new Set([...saved.codex, ...g.found])] };
    if (x.done === null) break;
    const heir = [...g.crew].filter((m) => m.aboard).sort((a, b) => b.tale - a.tale)[0]?.id ?? null;
    saved = succeed(saved, { type: "retire", captain: g.captain.n, heir, name: `선장${i + 2}` }, { seed: seed + (i + 1) * 1_000, cat: CATALOG, now: 0 });
  }
  return { runs, saved, asked: dreams.length, made: runs.filter((x) => x.done !== null).length };
}
