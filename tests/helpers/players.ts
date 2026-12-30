import type { Catalog } from "../../shared/content/types";
import type { Action, Cell, Fight, FoeId, Game, GoodId, PartId, Past, PortId, Region, ShipId, Tales, View } from "../../shared/schema";
import { CATALOG } from "../../shared/content";
import { koreanPlaceCopy, namesFor, type PlaceCopy } from "../../shared/copy/place";
import { applyAction, freshGame } from "../../shared/game/act";
import { fits } from "../../shared/game/clue";
import { readMove } from "../../shared/game/fight";
import { FOES, GOODS, PARTS, RULES, SHIPS } from "../../shared/game/rules";
import { LAST_ISLE } from "../../shared/game/names";
import { nearFound, regionOf } from "../../shared/game/sea";
import { makeView } from "../../shared/game/view";
import { addWork, msToNext } from "../../shared/game/voyage";
import { rng } from "../../shared/game/rng";

/** 모의 선장. View만 보고 행동을 하나 고른다. null이면 일한 시간을 흘린다. 글은 진짜 글이 기본이다. */
export type Player = (v: View, r: () => number, cat?: Catalog) => Action | null;

/** 한 판의 결과. */
export type Result = {
  arrivals: number;          // 끝났을 때의 항해 수
  fogAt: number | null;      // game.fog가 "no"가 아니게 된 때의 arrivals
  upgradedAt: number | null; // 등급 2가 된 때의 arrivals
  foundAt: number | null;    // 발견물이 RULES.goalFound개가 된 때의 arrivals
  fogMs: number | null;      // 그때까지 일한 시간
  earnedMs: number;          // earned를 잴 때까지 일한 시간
  earned: number;            // arrivals가 30이 된 순간(그 전에 끝나면 끝날 때)의 돈 + 그때까지 부품값 + 등급값 - 시작 돈
  end: number;               // 판이 끝났을 때의 돈 + 부품값 + 등급값 - 시작 돈
  bought: PartId[];          // 돈 주고 산 부품
  late: number;              // 스물다섯 번째 항해 뒤에 번 것. 안개 해역의 벌이를 본다
  refused: number;           // 게임이 받아들이지 않은 행동 수
  refusals: string[];        // 그 행동의 종류와 그때 있던 해역
  stuckAt: number | null;    // 막힌 때의 arrivals
  unseen: boolean;           // 이름 셋을 적었는데 마지막 항해를 떠나는 것을 못 보고 끝났다. 막힌 것도 지나간 것도 아니다
  grade4At: number | null;   // 지도 밖에 갈 배로 바꾼 때의 arrivals
  namedAt: number | null;    // 넷째 꿈의 선장이 셋째 이름을 적은 때의 arrivals
  lastAt: number | null;     // 마지막 항해를 떠난 때의 arrivals
  offTrips: number;          // 지도 밖에서 찾으러 떠난 수
  drops: number;             // 짐을 내려 둔 수
  fogIn: number | null;      // 안개 항구에 처음 들어간 때의 arrivals
  redAt: number | null;      // 붉은 돛을 처음 이긴 때의 arrivals
  fights: Record<"win" | "lose" | "part", number>; // 끝난 싸움의 수
  shipAt: number | null;     // 배의 종류를 처음 바꾼 때의 arrivals
  grade3At: number | null;   // 가장 큰 배로 바꾼 때의 arrivals
  farIn: number | null;      // 먼 바다의 항구에 처음 들어간 때의 arrivals
  isleAt: number | null;     // 첫 섬을 찾은 때의 arrivals
  isles: number;             // 찾은 먼 바다의 섬
  explores: number;          // 섬을 찾으러 떠난 수
  crew: number;              // 끝났을 때 탄 선원
  tales: number;             // 들은 사연의 토막
  invested: number;          // 투자한 돈
  shares: number;            // 받은 투자의 몫
  worked: number;            // 끝까지 일한 시간
  worth: number[];           // 항해마다의 돈 + 산 것의 값. n번째 항해를 마친 때가 worth[n]
  ms: number[];              // 그때까지 일한 시간
};

/** 생각하는 선장의 버릇. */
/** off: 지도 밖에 갈 배를 사서 찾으러 다닌다. */
export type Style = { brave: boolean; ship: ShipId | null; crew: boolean; invest: boolean; isles: boolean; off: boolean };
const THINKER: Style = { brave: true, ship: "trade", crew: true, invest: true, isles: true, off: true };

const places = new WeakMap<Catalog, PlaceCopy>();
export function playerNames(v: View, entry: View["naming"][number], cat: Catalog): string[] {
  let copy = places.get(cat);
  if (copy === undefined) places.set(cat, (copy = koreanPlaceCopy(cat)));
  return namesFor(v, entry, copy);
}

// ── 부품 셈과 사건 셈에 쓰는 숫자 ──
const EARN_BASE = 14;          // 한 항해 벌이의 밑값(칸수 × 빠르기 × 14)
const GUARD_BONUS = 8;         // guard가 있으면 한 항해에 더하는 값
const MONEY_PER_CELL = 20;     // 사고 나서도 남겨 둘 돈(칸 하나당)
const ERRAND_MONEY_PER_CELL = 40; // 심부름을 맡을 돈 기준(빈칸 하나당)
const MIN_PROFIT = 2;          // 싣기 시작할 벌이
const UNVISITED_BONUS = 40;    // 가 보지 않은 항구의 점수 보너스
const FOG_BONUS = 200;         // 처음 가는 안개 해역은 더 궁금하다
const UPGRADE_RESERVE = 200;   // 등급을 올리고도 남겨 둘 돈
const SUPPLY_TARGET = 2;       // thinker의 보급 목표
const GOAL_ARRIVALS = 30;      // earned를 재는 항해 수
const FOG_FROM = 25;           // 안개에 들어갈 즈음
const FOG_ARRIVALS = 60;       // 큰 배를 산 선장이 내다보는 항해 수
const FIGHT_HULL = 5;          // 선체가 이 이하면 싸움을 피한다
const FIGHT_ODDS = 0.8;        // 예고를 읽는 선장이 이길 짐작
const FIGHT_HURT = 4;          // 싸움 한 번에 상하는 선체의 짐작
const RED_BONUS = 600;         // 아직 못 이긴 붉은 돛을 만났을 때의 점수. 붉은 포와 2단계의 목표가 걸려 있다
const CLUE_BONUS = 400;        // 먼 바다의 섬 이야기 하나. 주점에서 듣는 값과 비슷하다
const GUN_TRIP = 40;           // 안개 해역에서 포의 덧셈 하나가 한 항해에 벌어 주는 값
const HIRE_RESERVE = 250;      // 선원을 태우고도 남겨 둘 돈
const SHIP_RESERVE = 500;      // 배를 바꾸고도 남겨 둘 돈
const FAR_BONUS = 900;         // 처음 가는 먼 바다
const OFF_BONUS = 3_000;       // 처음 가는 지도 밖
const WAIT_LAST = 15;          // 이름 셋을 적은 뒤 이만큼 항해하도록 마지막 항해를 못 떠나면 막힌 것이다
const PULL = { near: 0, fog: 300, far: 900 }; // 갈 수 있는 가장 먼 해역 밖에 있을 때, 그쪽으로 한 걸음 가까워지는 길. 그 해역의 한 항해 벌이쯤이다
const ISLE_ODDS = 0.3;         // 섬이 있을 확률이 이만하면 찾으러 간다
const PLATE_TRIP = 45;         // 안개 해역에서 선체 보강의 guard 하나가 한 항해에 아껴 주는 값

/** 남은 항해 수. 큰 배를 사면 안개 해역이 열려 그만큼 더 멀리 내다본다. */
const remainingVoyages = (v: View): number => (v.grade < 2 ? Math.max(6, GOAL_ARRIVALS - v.arrivals) : Math.max(20, FOG_ARRIVALS - v.arrivals));

/** 이 항구가 있는 해역. */
const seaOfPort = (v: View, id: PortId): Region => v.ports.find((x) => x.id === id)?.region ?? "near";

/** 이 부품 넷을 달고 창고가 cells칸일 때의 한 항해 벌이 m = 14 × 칸수 × 빠르기 + guard와 포가 벌어 주는 것. 보급 부족과 낡은 배는 뺀다. */
function tripEarn(cells: number, fitted: PartId[], brave: boolean): number {
  const sum = (key: "speed" | "guard" | "iron" | "chain" | "grape" | "far"): number => fitted.reduce((n, id) => n + PARTS[id][key], 0);
  const v = Math.min(RULES.speedMax, Math.max(RULES.speedMin, 1 + sum("speed")));
  // 돛과 창고의 guard는 사건에서 덜 다치는 만큼만 친다. 선체 보강과 포는 안개 해역에서 쓰는 것이라 따로 친다.
  const worn = fitted.some((id) => (PARTS[id].slot === "sail" || PARTS[id].slot === "hold") && PARTS[id].guard > 0);
  const plate = fitted.reduce((n, id) => n + (PARTS[id].slot === "plate" ? PARTS[id].guard : 0), 0);
  const gun = brave ? 2 * sum("iron") + sum("far") + sum("chain") + sum("grape") : 0;
  return EARN_BASE * cells * v + (worn ? GUARD_BONUS : 0) + plate * PLATE_TRIP + gun * GUN_TRIP;
}

/** 달지 않은 부품을 단다고 봤을 때의 한 항해 벌이. 그 자리 부품만 바꾸고, 칸은 기존 것을 빼고 새 것을 더한다. part가 null이면 지금 달린 값. */
function earnWith(v: View, part: PartId | null, brave: boolean): number {
  const slots = ["sail", "hold", "plate", "gun"] as const;
  const fitted = slots.map((slot) => (part !== null && PARTS[part].slot === slot ? part : v.parts[slot]));
  const cells = part === null ? v.cells.max : v.cells.max - PARTS[v.parts[PARTS[part].slot]].cells + PARTS[part].cells;
  return tripEarn(cells, fitted, brave);
}

/** 부품을 달 수 있나. 단 뒤 칸이 모자라면 거절된다(buyPart/fitPart). */
function partFits(v: View, part: PartId): boolean {
  return v.cells.used <= v.cells.max - PARTS[v.parts[PARTS[part].slot]].cells + PARTS[part].cells;
}

// ── 바다에서의 사건 ──

/** 화면이 아는 것만으로 되살린 전투. 상대의 진짜 다음 행동은 모르니 보이는 행동을 넣는다. */
function fightOf(v: View): Fight | null {
  const f = v.sea?.fight ?? null;
  if (f === null) return null;
  const { can: _can, guess: _guess, ...seen } = f;
  return { ...seen, next: f.shown };
}

/** 싸우는 중이면 pick이 고른 한 수, 끝났으면 결과를 닫는다. 싸움이 없으면 null. */
function fightAction(v: View, pick: (f: Fight) => Action): Action | null {
  const f = fightOf(v);
  if (f === null) return null;
  return f.end === null ? pick(f) : { type: "fightSeen" };
}

/** 거저 지나치는 선택의 자리. 표시가 없는 사건은 마지막 선택이다. */
function passOf(cat: Catalog, id: string, count: number): number {
  const at = cat.events.find((t) => t.id === id)?.choices.findIndex((c) => c.pass) ?? -1;
  return at >= 0 ? at : count - 1;
}

/** 열린 사건이 있으면 고른다. 도착했으면 enter. 아무것도 없으면 null. */
function seaChoice(v: View, cat: Catalog, r: () => number): Action | null {
  const s = v.sea;
  if (!s) return null;
  const open = s.events.find((e) => e.state === "open");
  if (open) {
    const text = cat.events.find((t) => t.id === open.id);
    if (text) {
      const idx: number[] = [];
      for (let i = 0; i < open.can.length; i++) if (open.can[i]) idx.push(i);
      if (idx.length > 0) return { type: "choose", event: open.index, choice: idx[Math.floor(r() * idx.length)] };
    }
  }
  if (s.arrived) return { type: "enter" };
  return null;
}

/** 싸움을 여는 선택의 점수. 이길 짐작 × (전리품과 현상금) - 상할 선체. 싸우지 않는 선장과 선체가 낡은 배는 피한다. */
function fightWorth(v: View, foe: FoeId, brave: boolean): number {
  if (!brave || v.hull <= FIGHT_HULL) return -1_000;
  const bounty = v.jobs.find((j) => j.kind === "hunt" && j.foe === foe)?.pay ?? 0;
  const first = foe === "red" && !v.parts.owned.includes("gun-red") ? RED_BONUS : 0;
  return FIGHT_ODDS * (FOES[foe].loot + RULES.event.goods.m * 40 + bounty + first) - FIGHT_HURT * 10;
}

/** 기대값이 가장 큰 선택 하나. 같으면 앞의 것. 못 찾은 것이 있으면 find가 나올 확률 × 400, 다 찾았으면 60. */
function bestChoice(v: View, cat: Catalog, brave: boolean): Action | null {
  const s = v.sea;
  if (!s) return null;
  const open = s.events.find((e) => e.state === "open");
  if (!open) return null;
  const text = cat.events.find((t) => t.id === open.id);
  if (!text) return null;
  const hasGoods = Object.values(v.goods).some((n) => n > 0);
  const findBonus = v.nearFound < RULES.goalFound ? 400 : 60;
  const ends = [s.from, s.to].map((id) => seaOfPort(v, id)), rich = ends.includes("off") ? RULES.region.off.rich : ends.includes("far") ? RULES.region.far.rich : 1;
  let best = -Infinity;
  let choice = -1;
  for (let i = 0; i < text.choices.length; i++) {
    if (!open.can[i]) continue;
    const foe = text.choices[i].fight;
    let sc = foe === undefined ? 0 : fightWorth(v, foe, brave);
    for (const o of text.choices[i].outcomes) {
      if (o.find) sc += o.chance * findBonus;
      if (o.clue) sc += o.chance * CLUE_BONUS;
      if (o.money !== undefined) sc += o.chance * RULES.event.money[o.money] * rich;
      if (o.goods !== undefined) {
        if (o.goods.good === "any") sc += o.chance * RULES.event.goods[o.goods.size] * 40;
        else sc += o.chance * RULES.event.goods[o.goods.size] * GOODS[o.goods.good] * 0.8;
      }
      if (o.rumor) sc += o.chance * 10;
      if (o.hurt !== undefined) sc -= o.chance * RULES.event.hull[o.hurt] * 10;
      if (o.lose !== undefined && hasGoods) sc -= o.chance * RULES.event.goods[o.lose] * 30;
    }
    const cost = text.choices[i].cost;
    if (cost.money !== undefined) sc -= RULES.event.money[cost.money] * rich;
    if (cost.supply !== undefined) sc -= cost.supply * 8;
    if (cost.ms !== undefined) sc -= (RULES.event.ms[cost.ms] / 60_000) * 4; // 늘어나는 1분마다 4
    if (sc > best) { best = sc; choice = i; }
  }
  return choice >= 0 ? { type: "choose", event: open.index, choice } : null;
}

/** 여기서 떠나는 길 가운데 보급이 가장 많이 드는 만큼. */
export const supplyNeed = (v: View): number => Math.max(0, ...(v.port?.departs ?? []).map((d) => d.supply));

/** 배를 바꾼 뒤에도 짐이 다 들어가나. */
const shipFits = (v: View, ship: ShipId): boolean => v.cells.used <= v.cells.max - SHIPS[v.ship].cells + SHIPS[ship].cells;

/** 먼 바다에서 아직 뒤질 만한 칸. */
function openCells(v: View): Cell[] {
  const shut = new Set([...v.ports.filter((p) => p.region === "far").map((p) => p.cell), ...v.tried, ...v.isles.map((i) => i.cell)].map(String));
  return Array.from({ length: 48 }, (_, i): Cell => [i % 8, Math.floor(i / 8)]).filter((c) => !shut.has(String(c)));
}

/** 들은 이야기를 겹쳐 섬이 있을 확률이 가장 큰 칸. */
function likely(v: View): { cell: Cell; odds: number } | null {
  const cells = openCells(v), far = v.ports.filter((p) => p.region === "far"), odds = new Map<string, number>();
  for (const c of v.clues) { const ok = cells.filter((x) => fits(c.hint, far, v.marks, x)); for (const x of ok) odds.set(String(x), (odds.get(String(x)) ?? 0) + 1 / ok.length); }
  let best: { cell: Cell; odds: number } | null = null;
  for (const cell of cells) { const o = odds.get(String(cell)) ?? 0; if (o > (best?.odds ?? 0)) best = { cell, odds: o }; }
  return best;
}

/** 지도 밖에서 고를 수 있는 칸: 안 밝힌 칸, ✦, 물려받고 아직 안 간 곳. */
export function offCells(v: View): Cell[] {
  const m = v.offmap;
  if (m === null || m.left === 0) return [];
  const lit = new Set(m.lit.map(String)), sure = new Set([...m.stars, ...m.places.filter((p) => !p.found).map((p) => p.cell)].map(String));
  return Array.from({ length: 48 }, (_, i): Cell => [i % 8, Math.floor(i / 8)]).filter((c) => sure.has(String(c)) || !lit.has(String(c)));
}
/** 꼭 찾을 칸이 있으면 그곳, 아니면 안 밝힌 칸을 가장 많이 덮고 들은 쪽에 맞는 칸. 더 갈 곳이 없으면 null. */
export function offCell(v: View): Cell | null {
  const m = v.offmap, can = offCells(v);
  if (m === null || can.length === 0) return null;
  const sure = m.places.find((p) => !p.found)?.cell ?? m.stars[0];
  if (sure !== undefined) return sure;
  const h = m.glow, fit = h === null ? [] : can.filter((c) => (h.east ? c[0] >= h.from[0] : c[0] < h.from[0]) && (h.south ? c[1] >= h.from[1] : c[1] < h.from[1]));
  const open = fit.length > 0 ? fit : can;
  const weight = (c: Cell): number => (h === null ? 1 : 1 / (1 + Math.hypot(c[0] - h.from[0], c[1] - h.from[1]))); // 가까운 쪽을 들었으니 가까울수록 그럴듯하다
  let best: Cell | null = null, top = -1;
  for (const c of can) {
    const n = open.filter((o) => Math.abs(o[0] - c[0]) <= 1 && Math.abs(o[1] - c[1]) <= 1).reduce((sum, o) => sum + weight(o), 0);
    if (n > top) { top = n; best = c; }
  }
  return best;
}
/** 여기서 찾으러 나갈 수 있는 칸. */
export const searchCells = (v: View): Cell[] => (v.port !== null && seaOfPort(v, v.port.id) === "off" ? offCells(v) : openCells(v));

// ── 아무나 ──

/** 할 수 있는 행동을 모두 모아 r()로 하나 고른다. 항구에서는 25%의 확률로 먼저 떠난다. */
export const randomPlayer: Player = (v, r, cat = CATALOG) => {
  if (v.sea) {
    const can = v.sea.fight?.can ?? [];
    return fightAction(v, () => ({ type: "fight", move: can[Math.floor(r() * can.length)] })) ?? seaChoice(v, cat, r);
  }
  const p = v.port;
  if (!p) return null;
  // 오래 머물지 않게 항구에서는 먼저 떠날 확률이 있다.
  if (r() < 0.25) return { type: "depart", to: p.departs[Math.floor(r() * p.departs.length)].to };

  const acts: Action[] = [];
  const free = Math.max(0, v.cells.max - v.cells.used);
  // 사기: 돈, 칸, 가진 수, can, offers, jobsMax, errand, 수리값, 부품값(가진 것은 못 산다), grade < 2
  if (p.canHear) acts.push({ type: "hear" });
  for (const j of p.offers) {
    if (j.kind === "hunt" && v.jobs.some((x) => x.kind === "hunt")) continue; // 현상금은 한 번에 하나
    if (v.jobs.length < RULES.jobsMax && free >= j.cells) acts.push({ type: "accept", job: j.id });
  }
  // hand는 맡은 일에서 찾는다(handIn은 g.jobs만 본다).
  for (const j of v.jobs) {
    if (j.kind === "fetch" && j.to === p.id && j.good !== null) {
      const have = v.goods[j.good] ?? 0;
      if (have >= j.count) acts.push({ type: "hand", job: j.id });
    }
  }
  if (p.errand !== null && free >= p.errand.cells) acts.push({ type: "errand" });
  for (const g of p.goods) {
    // 사고파는 수는 1부터 할 수 있는 만큼에서 하나.
    if (g.sellTotals.length > 0) acts.push({ type: "sell", good: g.good, count: 1 + Math.floor(r() * g.sellTotals.length) });
    if (g.buyTotals.length > 0 && free > 0) acts.push({ type: "buy", good: g.good, count: 1 + Math.floor(r() * g.buyTotals.length) });
  }
  if (v.hull < RULES.hullMax && v.money >= RULES.repairPrice) acts.push({ type: "repair" });
  for (const part of p.yard) {
    if (v.parts.owned.includes(part)) continue;
    if (v.money >= PARTS[part].price && partFits(v, part)) acts.push({ type: "buyPart", part });
  }
  if (v.grade < 2 && v.money >= RULES.grade2Price) acts.push({ type: "upgrade" });
  if (v.grade === 2 && seaOfPort(v, p.id) === "fog" && v.money >= RULES.grade3Price) acts.push({ type: "upgrade" });
  if (v.grade === 3 && seaOfPort(v, p.id) === "far" && (v.shards?.n ?? 0) >= RULES.shards && v.money >= RULES.grade4Price) acts.push({ type: "upgrade" });
  for (const good of p.drops) acts.push({ type: "drop", good });
  for (const x of v.naming) {
    if (v.captain.names.some((n) => n.id === x.at)) continue;
    const names = playerNames(v, x, cat);
    const name = names[Math.floor(r() * names.length)];
    if (name !== undefined) acts.push({ type: "name", at: x.at, name });
  }
  if (p.guest !== null && v.money >= p.guest.fee) acts.push({ type: "hire", crew: p.guest.id });
  if (p.treat !== null && v.money >= p.treat) acts.push({ type: "treat" });
  if (p.tale !== null) acts.push({ type: "tale", crew: p.tale.crew });
  for (const s of p.ships) if (v.money >= s.cost && shipFits(v, s.id)) acts.push({ type: "buyShip", ship: s.id });
  if (p.dye !== null && v.money >= p.dye) acts.push({ type: "buyDye" });
  if (v.dyes.owned.length > 0 && r() < 0.1) acts.push({ type: "wearDye", dye: v.dyes.on === null ? v.dyes.owned[0] : null });
  if (p.clue?.state === "ask" && v.money >= p.clue.price) acts.push({ type: "askClue" });
  if (p.invest !== null && p.invest.price !== null && p.invest.warm && v.money >= p.invest.price) acts.push({ type: "invest" });
  if (p.explore !== null) { const cells = searchCells(v); if (cells.length > 0) acts.push({ type: "explore", cell: cells[Math.floor(r() * cells.length)] }); }
  if (v.supply < supplyNeed(v) && free > 0 && v.money >= RULES.supplyPrice) acts.push({ type: "supply", count: 1 });
  if (acts.length === 0) return { type: "depart", to: p.departs[Math.floor(r() * p.departs.length)].to };
  return acts[Math.floor(r() * acts.length)];
};

// ── 한 길 ──

/** 짝: v.routes 가운데 v.ports[0].id가 들어간 첫 길의 두 끝. 늘 그 사이만 오간다. */
function pair(v: View): [PortId, PortId] | null {
  for (const [a, b] of v.routes) {
    if (a === v.ports[0].id || b === v.ports[0].id) return [a, b];
  }
  return null;
}

/** 살 물건: 저쪽 항구의 memo.sell이 있으면 저쪽 값 - 여기 사는 값이 가장 큰 것(0보다 커야 한다), 없으면 여기 특산 하나. */
function routeGood(v: View, from: NonNullable<View["port"]>, toId: PortId): GoodId | null {
  const memo = v.ports.find((x) => x.id === toId)?.memo ?? null;
  if (memo) {
    let best: GoodId | null = null;
    let bestGap = 0;
    for (const g of from.goods) {
      const other = memo.sell[g.good];
      if (other === undefined) continue;
      const gap = other - g.buy;
      if (gap > bestGap) { bestGap = gap; best = g.good; }
    }
    return best;
  }
  const specials = from.goods.filter((g) => g.mark === "special");
  return specials.length > 0 ? specials[0].good : null;
}

/** 한 길: 짝의 두 항구만 오간다. 짝 밖에 있으면 짝의 항구로 가는 길이 있으면 가고, 없으면 첫 departs. */
export const routePlayer: Player = (v, _r, cat = CATALOG) => {
  if (v.sea) {
    const fighting = fightAction(v, () => ({ type: "mate" }));
    if (fighting !== null) return fighting;
    // 늘 거저 지나친다.
    const open = v.sea.events.find((e) => e.state === "open");
    if (open) return { type: "choose", event: open.index, choice: passOf(cat, open.id, open.can.length) };
    return v.sea.arrived ? { type: "enter" } : null;
  }
  const p = v.port;
  if (!p) return null;
  const pair2 = pair(v);
  if (!pair2) return { type: "depart", to: p.departs[0].to };

  const [a, b] = pair2;
  const here = a === p.id ? a : b;
  const other = here === a ? b : a;
  if (p.id !== here) {
    // 짝 밖에 있다. 짝의 항구로 가는 길이 있으면 가고, 없으면 첫 departs.
    const toPair = p.departs.find((d) => d.to === a || d.to === b);
    return { type: "depart", to: toPair ? toPair.to : p.departs[0].to };
  }

  // 항구에서 차례로: 가진 물건 팔기 → 보급 보충 → 물건 하나 사기 → 떠난다.
  // 사고 바로 되파는 일이 없어야 한다: 이미 짐이 있고 저쪽 값이 여기 파는 값보다 높으면 팔지 않는다.
  const memoOther = v.ports.find((x) => x.id === other)?.memo ?? null;
  for (const g of p.goods) {
    const have = v.goods[g.good] ?? 0;
    if (have === 0) continue;
    // 사고 바로 되파는 일이 없어야 한다: 저쪽 값이 여기 파는 값보다 높으면 팔지 않는다.
    const otherSell = memoOther?.sell[g.good];
    if (otherSell !== undefined ? otherSell > g.sell : g.mark === "special") continue;
    return { type: "sell", good: g.good, count: have };
  }
  if (v.supply < RULES.region.near.supply) {
    const room = v.cells.max - v.cells.used;
    const n = Math.min(RULES.region.near.supply - v.supply, room, Math.floor(v.money / RULES.supplyPrice));
    if (n > 0) return { type: "supply", count: n };
  }
  if (!Object.values(v.goods).some((n) => n > 0)) {
    const good = routeGood(v, p, other);
    if (good !== null) {
      const g = p.goods.find((x) => x.good === good);
      // 저쪽 값을 알면 하나 더 실어 남는 동안만, 모르면 살 수 있는 만큼 산다.
      const total = g?.buyTotals ?? [];
      let n = memoOther ? 0 : total.length;
      while (memoOther && n < total.length && guess(v, other, good, n) > total[n] - (n > 0 ? total[n - 1] : 0)) n += 1;
      if (n > 0) return { type: "buy", good, count: n };
    }
  }
  return { type: "depart", to: other };
};

// ── 생각하는 선장 ──

/** 그 항구에서 하나를 팔 값의 짐작. memo.sell이 있으면 그 값, 없으면 GOODS[good]. 소문은 memo 뒤에 들었을 수 있어 보정하고, k번째 파는 것은 × RULES.step ** -k. */
function guess(v: View, port: PortId, good: GoodId, k = 0): number {
  const memo = v.ports.find((x) => x.id === port)?.memo ?? null;
  if (memo !== null && memo.sell[good] === undefined) return 0; // 들러 보니 그 물건을 다루지 않는다
  let base = memo?.sell[good] ?? GOODS[good];
  const rumor = v.rumors.find((x) => x.port === port && x.good === good);
  if (rumor) base *= rumor.dir === "up" ? 1.25 : 0.8;
  return base * RULES.step ** -k;
}

/** 남은 칸과 돈으로 to에 팔 물건을 하나씩 골라 싣는다. key가 가장 큰 물건부터. */
function fill(v: View, to: PortId, key: (gain: number, cost: number) => number): { counts: Partial<Record<GoodId, number>>; profit: number } {
  const counts: Partial<Record<GoodId, number>> = {};
  let money = v.money;
  let free = Math.max(0, v.cells.max - v.cells.used);
  let profit = 0;
  while (free > 0) {
    let best: { good: GoodId; gain: number; cost: number } | null = null;
    for (const g of v.port?.goods ?? []) {
      const n = counts[g.good] ?? 0;
      if (n >= g.buyTotals.length) continue;
      const cost = g.buyTotals[n] - (n > 0 ? g.buyTotals[n - 1] : 0);
      // 이미 가진 수까지 센 k번째로 판다.
      const gain = guess(v, to, g.good, (v.goods[g.good] ?? 0) + n) - cost;
      if (cost > money || gain <= MIN_PROFIT) continue;
      if (best === null || key(gain, cost) > key(best.gain, best.cost)) best = { good: g.good, gain, cost };
    }
    if (best === null) break;
    counts[best.good] = (counts[best.good] ?? 0) + 1;
    money -= best.cost;
    profit += best.gain;
    free -= 1;
  }
  return { counts, profit };
}

/** 많이 남는 순과 돈에 견주어 많이 남는 순 가운데 벌이가 큰 쪽. */
function plan(v: View, to: PortId): { counts: Partial<Record<GoodId, number>>; profit: number } {
  const a = fill(v, to, (gain) => gain);
  const b = fill(v, to, (gain, cost) => gain / cost);
  return b.profit > a.profit ? b : a;
}

/** 갈 수 있는 가장 먼 해역까지 몇 걸음인가. 길이 없으면 Infinity. */
function stepsTo(v: View, from: PortId, region: Region): number {
  const seen = new Set([from]);
  let ring = [from];
  for (let n = 0; ring.length > 0; n++) {
    if (ring.some((id) => seaOfPort(v, id) === region)) return n;
    ring = v.routes.flatMap(([a, b]) => (ring.includes(a) ? [b] : ring.includes(b) ? [a] : [])).filter((id) => !seen.has(id));
    for (const id of ring) seen.add(id);
  }
  return Infinity;
}

/** score: plan의 벌이 + 창고에 있는 물건을 to에 팔 값 + to가 목적지인 맡은 일과 심부름의 삯 + 가 보지 않은 항구면 40 + 더 먼 해역으로 가까워지면 PULL. */
function score(v: View, to: PortId): number {
  let sc = plan(v, to).profit;
  for (const [good, n] of Object.entries(v.goods)) for (let k = 0; k < n; k++) sc += guess(v, to, good as GoodId, k);
  for (const j of v.jobs) if (j.to === to && (j.kind !== "hunt" || v.hull > FIGHT_HULL)) sc += j.pay;
  if (v.errand !== null && v.errand.to === to) sc += v.errand.pay;
  const memo = v.ports.find((x) => x.id === to)?.memo ?? null;
  if (memo === null) sc += UNVISITED_BONUS;
  const goal: Region = v.grade >= 3 ? "far" : v.grade === 2 ? "fog" : "near", here = v.port?.id;
  if (here !== undefined && seaOfPort(v, here) !== goal && stepsTo(v, to, goal) < stepsTo(v, here, goal)) sc += PULL[goal];
  for (const [region, bonus] of [["fog", FOG_BONUS], ["far", FAR_BONUS], ["off", OFF_BONUS]] as const) if (seaOfPort(v, to) === region && !v.ports.some((x) => x.region === region && x.memo !== null)) sc += bonus;
  return sc;
}

/** 목적지: 가장 높은 score의 항구. 같으면 앞의 것. */
function bestDest(v: View): PortId | null {
  const p = v.port;
  if (!p) return null;
  let best: PortId | null = null;
  let bestSc = -Infinity;
  for (const d of p.departs) {
    const sc = score(v, d.to);
    if (sc > bestSc) { bestSc = sc; best = d.to; }
  }
  return best;
}

/** 맡은 찾아오기에 쓸 물건은 팔 수만큼 남긴다. */
function reservedForFetch(v: View, good: GoodId): number {
  let n = 0;
  for (const j of v.jobs) {
    if (j.kind === "fetch" && j.to === v.port?.id && j.good === good) n += j.count;
  }
  return n;
}

/** 부품 셈(worth): (달았을 때의 m - 지금 m) × 남은 항해 - 값. 달았을 때는 그 자리 부품만 바꾼다. */
function partWorth(v: View, part: PartId, brave: boolean): number {
  return (earnWith(v, part, brave) - earnWith(v, null, brave)) * remainingVoyages(v) - PARTS[part].price;
}

/** 생각하는 선장: 예고를 읽고 싸운다. */
export const thinker: Player = (v, _r, cat = CATALOG) => think(v, cat, THINKER);
/** 버릇을 바꾼 선장. */
export const captain = (over: Partial<Style>): Player => (v, _r, cat = CATALOG) => think(v, cat, { ...THINKER, ...over });
/** 싸우지 않는 선장: 나머지는 생각하는 선장과 같다. */
export const peaceful: Player = (v, _r, cat = CATALOG) => think(v, cat, { ...THINKER, brave: false });

/** 부품을 max개까지만 사는 선장. 나머지는 생각하는 선장과 같다. */
export const buysUpTo = (max: number): Player => (v, r, cat) =>
  thinker(v.port !== null && v.parts.owned.filter((id) => PARTS[id].shop).length >= max ? { ...v, port: { ...v.port, yard: [] } } : v, r, cat);
/** 부품은 이것 하나만, 돈이 되면 바로 사는 선장. */
export const buysOnly = (part: PartId): Player => (v, r, cat) => {
  if (v.port === null) return thinker(v, r, cat);
  const a = thinker({ ...v, port: { ...v.port, yard: [] } }, r, cat);
  const ready = a !== null && a.type !== "sell" && a.type !== "hand" && a.type !== "hear" && a.type !== "repair";
  const want = v.port.yard.includes(part) && !v.parts.owned.includes(part) && v.money >= PARTS[part].price + 100 && partFits(v, part);
  return ready && want ? { type: "buyPart", part } : a;
};

/** 바다에서는 싸움, 열린 사건, 도착의 순서다. 항구에서는 카드 순서대로 처음 맞는 것 하나를 한다. */
function think(v: View, cat: Catalog, style: Style): Action | null {
  const { brave } = style;
  if (v.sea) {
    const fighting = fightAction(v, (f) => ({ type: "fight", move: readMove(f, v) }));
    if (fighting !== null) return fighting;
    const pick = bestChoice(v, cat, brave);
    if (pick !== null) return pick;
    if (v.sea.arrived) return { type: "enter" };
    return null;
  }
  const p = v.port;
  if (!p) return null;

  // 1. 소문과 사연 듣기
  if (p.canHear) return { type: "hear" };
  if (p.tale !== null) return { type: "tale", crew: p.tale.crew };

  // 2. 짐을 낼 수 있는 찾아오기 건네기
  for (const j of v.jobs) {
    if (j.kind === "fetch" && j.to === p.id && j.good !== null) {
      const have = v.goods[j.good] ?? 0;
      if (have >= j.count) return { type: "hand", job: j.id };
    }
  }

  // 3. 여기 파는 값이 이웃 항구들의 짐작 가운데 가장 큰 값 이상인 만큼 판다. 맡은 찾아오기에 쓸 물건은 남긴다.
  const neighbors = p.departs.map((d) => d.to);
  for (const g of p.goods) {
    const have = v.goods[g.good] ?? 0;
    const sellable = have - reservedForFetch(v, g.good);
    if (sellable <= 0) continue;
    let bestGuess = 0;
    for (const n of neighbors) {
      const gv = guess(v, n, g.good);
      if (gv > bestGuess) bestGuess = gv;
    }
    // 여기 파는 값(sellTotals의 차이)이 가장 큰 이웃 짐작 이상인 만큼만 판다.
    let sellCount = 0;
    let prev = 0;
    for (let i = 0; i < g.sellTotals.length; i++) {
      const marginal = g.sellTotals[i] - prev;
      prev = g.sellTotals[i];
      if (marginal >= bestGuess) sellCount = i + 1;
      else break;
    }
    const n = Math.min(sellCount, sellable);
    if (n > 0) return { type: "sell", good: g.good, count: n };
  }

  // 4. 선체 수리
  const foggy = v.ports.some((x) => x.id === p.id && x.region === "fog"); // 안개에서는 싸울 몸을 만들어 나선다
  if (v.hull <= (brave && foggy ? 7 : 6) && v.money >= p.repairCost) return { type: "repair" };

  // 5. 부품: 셈에서 남는 것이 가장 큰 부품을 산다. 산 부품은 저절로 달린다(buyPart). 0보다 크고, 사고 나서도 돈이 칸수 × 20 이상 남을 때만.
  let bestPart: PartId | null = null;
  let bestWorth = 0;
  for (const part of p.yard) {
    if (v.parts.owned.includes(part)) continue;
    if (v.money < PARTS[part].price) continue;
    if (!partFits(v, part)) continue;
    const worth = partWorth(v, part, brave);
    if (worth <= 0 || worth <= bestWorth) continue;
    if (v.money - PARTS[part].price < v.cells.max * MONEY_PER_CELL) continue;
    bestWorth = worth;
    bestPart = part;
  }
  if (bestPart !== null) return { type: "buyPart", part: bestPart };
  // 가지고 있는데 달지 않은 부품이 지금 것보다 셈이 높고 달 수 있으면 단다.
  for (const owned of v.parts.owned) {
    if (v.parts[PARTS[owned].slot] === owned) continue;
    if (earnWith(v, owned, brave) > earnWith(v, null, brave) && partFits(v, owned)) return { type: "fitPart", part: owned };
  }

  // 6. 등급 올리기. 가장 큰 배는 안개 항구의 조선소에서만 바꾼다.
  if (v.grade < 2 && v.money >= RULES.grade2Price + UPGRADE_RESERVE) return { type: "upgrade" };
  if (v.grade === 2 && foggy && v.money >= RULES.grade3Price + SHIP_RESERVE) return { type: "upgrade" };
  if (style.off && v.grade === 3 && seaOfPort(v, p.id) === "far" && (v.shards?.n ?? 0) >= RULES.shards && v.money >= RULES.grade4Price + SHIP_RESERVE) return { type: "upgrade" };

  // 6-1. 선원과 배. 새 직책이면 태우고, 풀이 죽기 전에 한턱낸다. 정해 둔 배가 있으면 바꾼다.
  if (style.crew && p.guest !== null && p.guest.swap === null && v.money >= p.guest.fee + HIRE_RESERVE) return { type: "hire", crew: p.guest.id };
  if (p.treat !== null && v.money >= p.treat * 5 && v.crew.some((m) => m.aboard && m.mood <= 1)) return { type: "treat" };
  const ship = p.ships.find((s) => s.id === style.ship);
  if (ship !== undefined && v.money >= ship.cost + SHIP_RESERVE && shipFits(v, ship.id)) return { type: "buyShip", ship: ship.id };

  // 6-2. 먼 바다: 항구에 투자하고, 섬 이야기를 듣고, 자리를 웬만큼 좁혔으면 찾으러 떠난다.
  if (style.invest && p.invest !== null && p.invest.price !== null && p.invest.warm && v.money >= p.invest.price * 2 + SHIP_RESERVE) return { type: "invest" };
  if (style.isles && p.clue?.state === "ask" && v.money >= p.clue.price * 2) return { type: "askClue" };
  if (style.isles && p.explore !== null) {
    const off = seaOfPort(v, p.id) === "off", cell = off ? offCell(v) : null, spot = off ? (cell === null ? null : { cell, odds: 1 }) : likely(v);
    if (spot !== null && spot.odds >= ISLE_ODDS) {
      const lack = p.explore.supply - v.supply;
      if (lack <= 0) return { type: "explore", cell: spot.cell };
      if (lack <= v.cells.max - v.cells.used && v.money >= lack * RULES.supplyPrice) return { type: "supply", count: lack };
    }
  }

  // 7. 보급 보충
  const target = Math.max(SUPPLY_TARGET, supplyNeed(v));
  if (v.supply < target) {
    const free = Math.max(0, v.cells.max - v.cells.used);
    const n = Math.min(target - v.supply, free, Math.floor(v.money / RULES.supplyPrice));
    if (n > 0) return { type: "supply", count: n };
  }

  // 8. 부탁 맡기
  const free = Math.max(0, v.cells.max - v.cells.used);
  if (v.jobs.length < RULES.jobsMax) {
    for (const j of p.offers) {
      if (free < j.cells) continue;
      if (j.kind === "carry" || j.kind === "ride") {
        if (neighbors.includes(j.to)) return { type: "accept", job: j.id };
      } else if (j.kind === "fetch" && j.good !== null) {
        // 그 물건을 이웃의 memo에서 삯보다 싸게 살 수 있을 것 같을 때만.
        const cheapest = Math.min(...neighbors.map((n) => guess(v, n, j.good as GoodId)));
        if (cheapest > 0 && cheapest * j.count < j.pay * 0.8) return { type: "accept", job: j.id };
      } else if (j.kind === "hunt" && brave && !v.jobs.some((x) => x.kind === "hunt")) {
        return { type: "accept", job: j.id };
      }
    }
  }

  // 9. 심부름: 받을 수 있는 심부름이 있고 돈이 빈칸 × 40보다 적으면 맡는다.
  if (p.errand !== null && v.money < free * ERRAND_MONEY_PER_CELL) return { type: "errand" };

  // 10. 목적지를 정하고 plan에 살 것이 있으면 그 가운데 하나를 계획한 수만큼 산다.
  const to = bestDest(v);
  if (to !== null) {
    const pick = Object.entries(plan(v, to).counts)[0];
    if (pick) return { type: "buy", good: pick[0] as GoodId, count: pick[1] };
  }

  // 11. 떠난다
  return { type: "depart", to: to ?? p.departs[0].to };
}

// ── play ──

/** 한 판을 진행한다. freshGame(seed, [], {cat, now: 0})에서 시작하고, 도착하면 드나들며 열린 사건이 있으면 먼저 고른다. watch는 한 걸음마다 그때의 게임을 받는다. from이 있으면 그 게임(과 들은 사연, 지난 선장들)에서 이어 가고, stop이 참이면 거기서 멈춘다. */
export function play(seed: number, p: Player, maxArrivals: number, cat: Catalog = CATALOG, watch: (g: Game) => void = () => {}, o: { from?: Game; tales?: Tales; past?: readonly Past[]; stop?: (g: Game) => boolean } = {}): Result {
  const ctx = { cat, now: 0, tales: o.tales, past: o.past };
  let g = o.from ?? freshGame(seed, [], ctx);
  const r = rng(seed ^ 0x5bd1e995);
  const startMoney = g.money;
  let refused = 0, grade4At: number | null = null, namedAt: number | null = null, lastAt: number | null = null, offTrips = 0, drops = 0, shown: Game | null = null;
  const refusals: string[] = [];
  let fogAt: number | null = null;
  let worked = 0;
  let fogMs: number | null = null;
  let upgradedAt: number | null = null;
  let foundAt: number | null = null;
  let stuckAt: number | null = null;
  const bought: PartId[] = [];
  let fogIn: number | null = null;
  let redAt: number | null = null;
  let early: number | null = null; // 스물다섯 번째 항해까지 번 것
  const fights: Result["fights"] = { win: 0, lose: 0, part: 0 };
  let shipAt: number | null = null, grade3At: number | null = null, farIn: number | null = null, isleAt: number | null = null;
  let spent = 0, explores = 0, invested = 0, shares = 0; // spent: 선원·배에 들인 돈
  const worthAt: number[] = [], msAt: number[] = [];
  const farFound = (): number => g.sea.discoveries.filter((d) => d.region === "far" && g.found.includes(d.id)).length;
  // arrivals가 30이 된 순간의 돈·부품값·등급값. 그 전에 끝나면 끝날 때의 것.
  let earnedAt: { money: number; parts: number; grade: number; ms: number } | null = null;
  const worth = (): number => g.money + bought.reduce((sum, part) => sum + PARTS[part].price, 0) + (g.grade >= 2 ? RULES.grade2Price : 0) + (g.grade >= 3 ? RULES.grade3Price : 0) + (g.grade >= 4 ? RULES.grade4Price : 0) + spent - startMoney;
  // arrivals가 늘지 않은 채 200번 되풀이하면 막힘으로 센다.
  let idle = 0;

  while (g.arrivals < maxArrivals) {
    const before = g.arrivals;
    watch(g);
    shown = g;
    if (o.stop?.(g) === true) break;
    const v = makeView(g, { cat, blowing: true, codex: [], notices: [], problem: null, ...(o.past === undefined ? {} : { captains: [...o.past] }) });
    const a = p(v, r, cat);

    if (a !== null) {
      const next = applyAction(g, a, g.revision, ctx);
      if (next === g) { refused += 1; refusals.push(`${a.type}:${g.place.at === "port" ? regionOf(g.sea, g.place.port) : "sea"}`); }
      else {
        const over = g.place.at === "sea" ? g.place.voyage.fight?.end ?? null : null;
        if (a.type === "hire" || a.type === "buyShip" || a.type === "buyDye" || a.type === "invest") spent += g.money - next.money;
        if (a.type === "invest") invested += g.money - next.money;
        if (a.type === "explore") explores += 1;
        if (a.type === "explore" && g.place.at === "port" && regionOf(g.sea, g.place.port) === "off") offTrips += 1;
        if (a.type === "drop") drops += 1;
        if (a.type === "last") lastAt ??= g.arrivals;
        if (a.type === "enter" && next.place.at === "port") shares += next.place.share ?? 0;
        g = next;
        if (a.type === "fightSeen" && over !== null) fights[over] += 1;
        if (a.type === "buyPart") bought.push(a.part);
      }
    } else {
      const ms = msToNext(g);
      if (ms !== null) { g = addWork(g, [{ ms, agents: ["a"] }]); worked += ms; }
      else { stuckAt = g.arrivals; break; }
    }

    if (g.arrivals > before) idle = 0;
    else if (++idle >= 200) { stuckAt = g.arrivals; break; }

    if (g.grade >= 4) grade4At ??= g.arrivals;
    if (g.captain.dream === "chart" && g.captain.names.filter((x) => x.id !== LAST_ISLE).length >= RULES.named) namedAt ??= g.arrivals;
    // 드나들기만 하고 꿈으로 나아가지 않는 것도 막힌 것이다.
    if (namedAt !== null && lastAt === null && g.captain.done === null && g.arrivals - namedAt > WAIT_LAST) { stuckAt = g.arrivals; break; }

    if (g.arrivals > before) { worthAt[g.arrivals] = worth(); msAt[g.arrivals] = worked; }
    if (shipAt === null && g.ship !== "plain") shipAt = g.arrivals;
    if (grade3At === null && g.grade >= 3) grade3At = g.arrivals;
    if (farIn === null && g.place.at === "port" && regionOf(g.sea, g.place.port) === "far") farIn = g.arrivals;
    if (isleAt === null && farFound() > 0) isleAt = g.arrivals;
    if (fogAt === null && g.fog !== "no") { fogAt = g.arrivals; fogMs = worked; }
    if (redAt === null && g.beaten.includes("red")) redAt = g.arrivals;
    if (fogIn === null && g.place.at === "port" && regionOf(g.sea, g.place.port) === "fog") fogIn = g.arrivals;
    if (upgradedAt === null && g.grade >= 2) upgradedAt = g.arrivals;
    if (foundAt === null && nearFound(g) >= RULES.goalFound) foundAt = g.arrivals;
    if (early === null && g.arrivals >= FOG_FROM) early = worth();
    if (earnedAt === null && g.arrivals >= GOAL_ARRIVALS) {
      const parts = bought.reduce((sum, part) => sum + PARTS[part].price, 0);
      earnedAt = { money: g.money, parts, grade: g.grade >= 2 ? RULES.grade2Price : 0, ms: worked };
    }
  }

  // 마지막 걸음에서 이룬 것을 놓치지 않게 끝난 뒤의 모습도 한 번 보인다.
  if (shown !== g) watch(g);

  if (earnedAt === null) {
    const parts = bought.reduce((sum, part) => sum + PARTS[part].price, 0);
    earnedAt = { money: g.money, parts, grade: g.grade >= 2 ? RULES.grade2Price : 0, ms: worked };
  }

  return {
    arrivals: g.arrivals,
    end: worth(),
    late: worth() - (early ?? worth()),
    fogAt,
    fogMs,
    earnedMs: earnedAt.ms,
    upgradedAt,
    foundAt,
    earned: earnedAt.money + earnedAt.parts + earnedAt.grade - startMoney,
    bought,
    refused, refusals,
    stuckAt, unseen: namedAt !== null && lastAt === null && stuckAt === null,
    grade4At, namedAt, lastAt, offTrips, drops,
    fogIn,
    redAt,
    fights,
    shipAt, grade3At, farIn, isleAt, isles: farFound(), explores, crew: g.crew.filter((m) => m.aboard).length, tales: g.crew.reduce((n, m) => n + m.tale, 0),
    invested, shares, worked, worth: worthAt, ms: msAt,
  };
}
