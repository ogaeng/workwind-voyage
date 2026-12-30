import type { ChoiceRule, EventRule, RuleCatalog } from "../content/types";
import type { GainKind } from "../copy/text";
import type { Cell, Faction, FoeId, Game, Gift, GoodId, Got, LogEntry, PortId, Region, VoyageEvent } from "../schema";
import { addLog } from "./bond";
import { clueGot, giveClue, inChart } from "./clue";
import { tripOf } from "./crew";
import { startFight } from "./fight";
import { addRumor } from "./market";
import { hitOf, reveal } from "./off";
import { addRep, standing } from "./rep";
import { rng } from "./rng";
import { CREW, FAR_GOODS, FOE_REP, FOG_GOODS, GOODS, NEAR_GOODS, RULES } from "./rules";
import { regionOf } from "./sea";
import { capacity, hurt, usedCells } from "./ship";
import { lengthen } from "./voyage";

/** "any" 물건이 고르는 것. 먼 바다는 가까운 바다와 안개 해역의 물건, 지도 밖은 먼 바다의 물건이다. */
export const ANY_GOODS: Record<Region, readonly GoodId[]> = { near: NEAR_GOODS, fog: NEAR_GOODS, far: [...NEAR_GOODS, ...FOG_GOODS], off: FAR_GOODS };
/** GOODS 기본값이 싼 순서. 짐을 잃을 때 이 순서에서 뺀다. */
const cheapFirst = (Object.keys(GOODS) as GoodId[]).sort((a, b) => GOODS[a] - GOODS[b]);
const MIN = 60_000;

/** 붉은 돛의 배인가. 이기면 붉은 돛의 평판이 내려가는 상대다. */
function redShip(foe: FoeId): boolean {
  const by: Partial<Record<Faction, number>> = FOE_REP[foe];
  return (by.red ?? 0) < 0;
}

/** 사건 하나를 뽑는다. 그 해역의 것만(land는 탐사에서만, last는 마지막 항해에서만, only는 수배로만 나온다). 못 찾은 발견물이 있으면 열에 넷은 수평선 묶음이고, 자리는 그 해역의 eventAt 범위에서 고르게. taken은 이 항해에서 이미 뽑은 것이다. */
export function drawEvent(g: Game, cat: RuleCatalog, r: () => number, at: { region: Region; slot: number; taken: string[] } = { region: "near", slot: 0, taken: [] }): { id: string; share: number } {
  const unfound = g.sea.discoveries.some((d) => d.region === at.region && !g.found.includes(d.id));
  const horizon = unfound && r() < RULES.horizonShare;
  // 세력과 친할 때만 나오는 사건이 있고, 붉은 돛과 친하면 그쪽 배는 싸움을 걸지 않는다.
  const close = (f: Faction): boolean => g.grade >= 2 && ["warm", "kin"].includes(standing(g.rep[f]));
  const spared = (e: EventRule): boolean => close("red") && e.choices.some((c) => c.fight !== undefined && redShip(c.fight));
  let bundle = cat.events.filter((e) => (e.region ?? "near") === at.region && e.kind !== "land" && e.kind !== "last" && e.only === undefined && (e.kind === "horizon") === horizon && (e.friend === undefined || close(e.friend)) && !spared(e));
  // 이미 뽑은 것은 늘 빼고, 최근에 만난 것도 뺀다. 남는 것이 묶음의 셋에 하나보다 적으면 만난 지 오래된 것부터 채운다.
  // 채우지 않으면 묶음이 작은 해역에서는 늘 같은 순서로만 나온다.
  bundle = bundle.filter((e) => !at.taken.includes(e.id));
  const lastMet = (e: { id: string }): number => g.met.lastIndexOf(e.id); // 만난 적이 없으면 -1이라 맨 앞에 온다
  const fresh = bundle.filter((e) => lastMet(e) < 0).length;
  bundle = [...bundle].sort((a, b) => lastMet(a) - lastMet(b)).slice(0, Math.max(fresh, 1, Math.floor(bundle.length / 3)));
  const picked = bundle[Math.floor(r() * bundle.length)];
  const [lo, hi] = RULES.region[at.region].eventAt[at.slot];
  return { id: picked.id, share: lo + r() * (hi - lo) };
}

/** 맡은 현상금의 상대를 만나는 사건. 지나는 해역에 그 상대가 없으면 닿을 항구의 해역에서 찾는다(먼 바다에서 안개 항구로 갈 때). 해역과 맡은 일과 상대에 맞는 사건이 있고 자리가 있으면 그 사건을, 없으면 null. 자리는 첫 자리 범위에서 고르게. */
export function huntEvent(g: Game, cat: RuleCatalog, region: Region, to: PortId, r: () => number): { id: string; share: number } | null {
  const hunt = g.jobs.find((j) => j.kind === "hunt" && j.to === to && j.foe !== null);
  if (hunt === undefined || region === "near") return null;
  const meets = (where: Region) => cat.events.find((e) => e.region === where && e.choices.some((c) => c.fight === hunt.foe));
  const text = meets(region) ?? meets(regionOf(g.sea, to));
  if (text === undefined) return null;
  const [lo, hi] = RULES.region[region].eventAt[0];
  return { id: text.id, share: lo + r() * (hi - lo) };
}

/** 선택의 조건 한 조각. cost: 치를 것, risk: 잃을 수 있는 것, gain: 얻을 수 있는 것. */
export type ChoiceNote = { k: "cost" | "risk" | "gain"; text: string };
type ChoiceTags = {
  longer(minutes: number): string;
  supply(n: number): string;
  money(n: number): string;
  hurt: string;
  lose: string;
  fight: string;
  odds(what: "find" | readonly GainKind[], high: boolean): string;
  look: string;
};
const GAIN_ORDER: readonly GainKind[] = ["money", "goods", "rumor", "clue"];

/** 선택의 작은 글. 치를 것, 위험, 얻을 것의 순서다. 나올 수 없는 결과(chance 0)는 말하지 않는다. more: 들을 섬 이야기가 남았나. spots: 그 해역에 못 찾은 곳이 남았나. 없으면 그 결과는 돈이 된다. */
export function choiceNotes(tag: ChoiceTags, c: ChoiceRule, region: Region = "near", more = true, spots = true): ChoiceNote[] {
  const notes: ChoiceNote[] = [];
  const add = (k: ChoiceNote["k"], text: string): void => { notes.push({ k, text }); };
  if (c.cost.ms !== undefined) add("cost", tag.longer(RULES.event.ms[c.cost.ms] / MIN));
  if (c.cost.supply !== undefined) add("cost", tag.supply(c.cost.supply));
  if (c.cost.money !== undefined) add("cost", tag.money(RULES.event.money[c.cost.money] * RULES.region[region].rich));
  // 나올 수 없는 결과는 위험도 얻는 것도 세지 않는다.
  const out = c.outcomes.filter((o) => o.chance > 0);
  if (out.some((o) => o.hurt !== undefined)) add("risk", tag.hurt);
  if (out.some((o) => o.lose !== undefined)) add("risk", tag.lose);
  if (c.fight !== undefined) add("risk", tag.fight);
  let gain = 0, find = 0;
  const what = { find: false, money: false, goods: false, rumor: false, clue: false };
  for (const o of out) {
    if (o.find) { what[spots ? "find" : "money"] = true; find += o.chance; }
    if (o.money !== undefined) what.money = true;
    if (o.goods !== undefined) what.goods = true;
    if (o.rumor) what.rumor = true;
    if (o.clue) what[more ? "clue" : "money"] = true;
    if (o.money !== undefined || o.goods !== undefined || o.find || o.rumor || o.clue) gain += o.chance;
  }
  if (gain > 0) {
    // 발견이 걸려 있으면 그것만 말하고 확률도 그것만 센다. 0.3+0.3 같은 부동소수 합도 0.6 이상으로 본다.
    const kinds = what.find ? "find" : GAIN_ORDER.filter((k) => what[k]);
    add("gain", tag.odds(kinds, (what.find ? find : gain) >= 0.6 - 1e-9));
  }
  // 둘레까지 살피는 결과가 있으면 맨 뒤에 말한다.
  if (out.some((o) => o.look !== undefined)) add("gain", tag.look);
  return notes;
}

/** 돈과 보급을 치를 수 있나. 시간은 늘 치를 수 있다. 직책이 있으면 그 직책의 선원이 타고 있을 때만. 사기는 따지지 않는다. */
export function canChoose(g: Game, c: ChoiceRule, region: Region = "near"): boolean {
  if (c.cost.money !== undefined && g.money < RULES.event.money[c.cost.money] * RULES.region[region].rich) return false;
  if (c.cost.supply !== undefined && g.supply < c.cost.supply) return false;
  if (c.role !== undefined && !g.crew.some((m) => m.aboard && CREW[m.id].role === c.role)) return false;
  return true;
}

/** 남은 창고 칸에 들어가는 만큼만 더한다. 하나도 안 들어가면 받은 g. */
export function gainGoods(g: Game, good: GoodId, n: number): Game {
  const add = Math.min(n, capacity(g) - usedCells(g));
  if (add <= 0) return g;
  return { ...g, goods: { ...g.goods, [good]: (g.goods[good] ?? 0) + add } };
}

/** 선물을 준다. 부품은 달지 않고 owned 뒤에 넣기만 한다. 이미 가진 부품이면 돈 l만큼 준다. rich: 돈에 곱하는 그 해역의 배수. */
export function giveGift(g: Game, gift: Gift, rich = 1): Game {
  if (gift.kind === "money") return { ...g, money: g.money + RULES.event.money[gift.size] * rich };
  if (gift.kind === "goods") return gainGoods(g, gift.good, RULES.event.goods[gift.size]);
  if (gift.kind === "clue") {
    const heard = giveClue(g, rng(g.seed ^ Math.imul(g.rolls + 7, 0x51ed27)));
    // 들을 것이 없었으면 돈으로 받는다.
    return heard === g ? { ...g, money: g.money + RULES.event.money.m * RULES.region.far.rich } : heard;
  }
  if (g.parts.owned.includes(gift.part)) return { ...g, money: g.money + RULES.event.money.l * rich };
  return { ...g, parts: { ...g.parts, owned: [...g.parts.owned, gift.part] } };
}

/** 선물을 주기 앞뒤를 견주어 실제로 받은 것. 부품은 선물에 적혀 있어 뺀다. */
export function giftGot(before: Game, after: Game, gift: Gift): Got {
  if (gift.kind === "goods") return { goods: { good: gift.good, n: (after.goods[gift.good] ?? 0) - (before.goods[gift.good] ?? 0), of: RULES.event.goods[gift.size] } };
  if (gift.kind === "clue") {
    const heard = clueGot(before, after);
    // 들을 것이 없어 돈으로 받았으면 돈을 적는다.
    return heard.clue === undefined ? { money: after.money - before.money } : heard;
  }
  return after.money > before.money ? { money: after.money - before.money } : {};
}

export const countGoods = (g: Game): number => Object.values(g.goods).reduce((a, b) => a + b, 0);

/** 싼 물건부터 g.goods에서만 n개를 뺀다. 0이 된 물건은 키를 지운다. 맡은 짐은 건드리지 않는다. */
export function loseGoods(g: Game, n: number): Game {
  let left = n;
  const goods = { ...g.goods };
  let changed = false;
  for (const good of cheapFirst) {
    if (left <= 0) break;
    const have = goods[good] ?? 0;
    const take = Math.min(have, left);
    if (take === 0) continue;
    changed = true;
    left -= take;
    const rest = have - take;
    if (rest === 0) delete goods[good];
    else goods[good] = rest;
  }
  return changed ? { ...g, goods } : g;
}

/** 탐사에서 찍은 자리에 닿은 사건을 고르지 않고 들어가면 이것(한 바퀴 돌기)을 고른 것으로 친다. */
export const LAND_ROUND = 1;
/** 닿는 사건의 셋째 선택(돛대에서 살피기). 지도 밖에서는 남은 곳의 쪽을 적어 둔다. */
const LAND_MAST = 2;

/** 사건 하나를 고른다. 바다가 아니거나, 없는 것/열리지 않은 것을 고르거나, 치를 수 없으면 받은 g를 그대로 돌려준다. */
export function choose(g: Game, cat: RuleCatalog, event: number, choice: number, now: number, r: () => number): Game {
  if (g.place.at !== "sea") return g;
  const voyage = g.place.voyage;
  if (voyage.fight !== null) return g; // 싸우는 중에는 다른 사건을 고를 수 없다.
  const ev = voyage.events[event];
  if (!ev || ev.state !== "open") return g;
  const text = cat.events.find((e) => e.id === ev.id);
  if (!text) return g;
  const ch = text.choices[choice];
  // 이 항해의 해역. 치르는 돈과 얻는 돈은 그 해역의 rich를 곱한다.
  const region = regionOf(g.sea, voyage.from, voyage.to);
  const rich = RULES.region[region].rich;
  if (!ch || !canChoose(g, ch, region)) return g;

  // 전투를 여는 선택이면 결과를 뽑지 않고 값을 치른 뒤 전투를 연다.
  if (ch.fight !== undefined) {
    let next = g;
    if (ch.cost.money !== undefined) next = { ...next, money: next.money - RULES.event.money[ch.cost.money] * rich };
    if (ch.cost.supply !== undefined) next = { ...next, supply: next.supply - ch.cost.supply };
    if (ch.cost.ms !== undefined) next = lengthen(next, RULES.event.ms[ch.cost.ms]);
    const v = next.place.at === "sea" ? next.place.voyage : voyage;
    const events = v.events.map((e, i): VoyageEvent => (i === event ? { ...e, state: "done", choice, outcome: null } : e));
    return { ...next, place: { at: "sea", voyage: { ...v, events, fight: startFight(next, ch.fight, event, r) } } };
  }

  // 결과를 뽑는다. chance를 차례로 더해 r보다 커지는 첫 결과, 끝까지 없으면 chance가 있는 마지막 결과.
  // 탐사의 land 사건에서 찍은 칸에 못 찾은 섬이 있으면 난수를 꺼내지 않고 결과 0(find)이다.
  const mark = voyage.explore;
  // 지도 밖에서 닿은 사건이면 둘레에서 찾을 곳을 미리 구한다. 찾은 뒤에 다시 구하면 빈 칸과 가릴 수 없다.
  const offMark = mark !== undefined && text.kind === "land" && region === "off" ? mark : undefined;
  const hit = offMark === undefined ? null : hitOf(g, offMark);
  const isle = mark !== undefined && text.kind === "land" && region === "far"
    ? g.sea.discoveries.find((d) => d.region === "far" && d.cell[0] === mark[0] && d.cell[1] === mark[1] && !g.found.includes(d.id))
    : undefined;
  // 섬은 없지만 옆 칸에 못 찾은 섬이 있으면 near 결과다. 둘레가 비었다고 말하지 않으려는 것이다.
  const beside = mark !== undefined && region === "far" && g.sea.discoveries.some((d) => d.region === "far" && Math.abs(d.cell[0] - mark[0]) + Math.abs(d.cell[1] - mark[1]) === 1 && !g.found.includes(d.id));
  const near = beside ? ch.outcomes.findIndex((o) => o.near) : -1;
  let outcome = Math.max(0, ch.outcomes.findLastIndex((o) => o.chance > 0));
  if (isle !== undefined || hit !== null) {
    outcome = 0;
  } else if (near !== -1) {
    outcome = near;
  } else {
    const pick = r();
    let cum = 0;
    for (let i = 0; i < ch.outcomes.length; i++) {
      cum += ch.outcomes[i].chance;
      if (cum > pick) {
        outcome = i;
        break;
      }
    }
  }

  // 값을 치르고 사건을 done으로 적는다.
  let next = g;
  let got: Got = {};
  if (ch.cost.money !== undefined) {
    got.paid = RULES.event.money[ch.cost.money] * rich;
    next = { ...next, money: next.money - got.paid };
  }
  if (ch.cost.supply !== undefined) next = { ...next, supply: next.supply - ch.cost.supply };
  const events = voyage.events.map((e, i): VoyageEvent => (i === event ? { ...e, state: "done", choice, outcome } : e));
  // 마지막 항해의 장면은 전투가 아니면 무엇을 골라도 좋은 끝이다.
  const won = voyage.last === undefined ? {} : { last: { ...voyage.last, won: true } };
  next = { ...next, place: { at: "sea", voyage: { ...voyage, events, ...won } } };

  // 시간 비용이 있으면 길을 늘린다.
  if (ch.cost.ms !== undefined) next = lengthen(next, RULES.event.ms[ch.cost.ms]);

  // 결과를 money → hurt → lose → goods → find → rumor 순서로 적용한다.
  const out = ch.outcomes[outcome];
  if (out.money !== undefined) {
    got.money = RULES.event.money[out.money] * rich;
    next = { ...next, money: next.money + got.money };
  }
  if (out.hurt !== undefined) {
    const before = next.hull;
    next = hurt(next, out.hurt);
    got.hurt = before - next.hull;
  }
  if (out.lose !== undefined) {
    const before = countGoods(next);
    // 잃는 짐의 수에 항해 재주 scare를 곱해 올림한다. 올림 전에 1e-9를 빼 부동소수 오차를 막는다.
    const loseN = Math.ceil(RULES.event.goods[out.lose] * tripOf(next, "scare") - 1e-9);
    next = loseGoods(next, loseN);
    got.lost = before - countGoods(next);
  }
  if (out.goods !== undefined) {
    const anyIds = ANY_GOODS[region];
    const good = out.goods.good === "any" ? anyIds[Math.floor(r() * anyIds.length)] : out.goods.good;
    const gift: Gift = { kind: "goods", good, size: out.goods.size };
    const before = next;
    next = giveGift(next, gift);
    got = { ...got, ...giftGot(before, next, gift) };
  }
  if (out.find) {
    let d: Game["sea"]["discoveries"][number] | undefined;
    if (region === "off") {
      // 지도 밖은 닿은 사건에서만 찾는다. 난수를 꺼내지 않는다.
      d = hit ?? undefined;
    } else if (mark !== undefined) {
      // 탐사 중이면 그 칸의 섬이 바로 그 섬이다. 난수를 꺼내지 않는다.
      d = next.sea.discoveries.find((x) => x.region === "far" && x.cell[0] === mark[0] && x.cell[1] === mark[1] && !next.found.includes(x.id));
    } else if (region === "near" || region === "fog") {
      // 못 찾은 것은 이 항해의 해역에 있는 것만 본다. 먼 바다의 섬은 보통 항해의 사건으로는 찾지 못한다.
      const unfound = next.sea.discoveries.filter((x) => x.region === region && !next.found.includes(x.id));
      if (unfound.length > 0) d = unfound[Math.floor(r() * unfound.length)];
    }
    if (d === undefined) {
      // 섬을 못 찾으면 돈을 대신 얻는다. r을 꺼내지 않는다. 그 돈에 그 해역의 rich를 곱한다.
      const pay = RULES.event.money.m * RULES.region[region].rich;
      got.money = (got.money ?? 0) + pay;
      next = { ...next, money: next.money + pay };
    } else {
      got.found = d.id;
      const entry: LogEntry = { k: "found", id: d.id, n: next.arrivals, at: now };
      next = addRep(addLog({ ...next, found: [...next.found, d.id] }, entry), { lamp: RULES.rep.found }, now);
      const disc = cat.discoveries.find((x) => x.id === d.id);
      if (disc) {
        const before = next;
        next = giveGift(next, disc.gift, rich);
        got = { ...got, ...giftGot(before, next, disc.gift) };
      }
    }
  }
  if (out.rumor) {
    if (next.rumors.every((x) => x.heard)) {
      // 뽑은 자리에 이미 참인 소문이 있으면 만들어지지 않는다. 몇 번 더 뽑는다.
      for (let i = 0; i < 20; i++) {
        const made = addRumor(next, voyage.from, cat, r);
        if (made === next) continue;
        next = made;
        break;
      }
    }
    const unheard = next.rumors.filter((x) => !x.heard);
    if (unheard.length > 0) {
      const heard = unheard[Math.floor(r() * unheard.length)];
      got.rumor = { port: heard.port, good: heard.good, dir: heard.dir };
      // 바다에서 들은 것은 주점에서야 볼 수 있다. 들어가며 하나 줄어도 다섯 번이 남게 한다.
      next = { ...next, rumors: next.rumors.map((x) => (x === heard ? { ...x, heard: true, left: RULES.rumor.arrivals + 1 } : x)) };
    }
  }
  if (out.clue) {
    const before = next;
    next = giveClue(next, r);
    got = { ...got, ...clueGot(before, next) };
    if (next === before) {
      // 들을 것이 없으면 돈으로 받는다.
      const pay = RULES.event.money.m * rich;
      got.money = (got.money ?? 0) + pay;
      next = { ...next, money: next.money + pay };
    }
  }
  // 지도 밖에서 닿았으면 찾았든 못 찾았든 둘레를 밝힌다.
  if (offMark !== undefined) next = reveal(next, offMark, { found: hit !== null, look: choice === LAND_MAST });
  // 먼 바다 탐사의 land 사건에서 섬을 못 찾았으면 그 칸을 뒤진 것으로 적는다. 결과에 look이 있으면 상하좌우도.
  if (mark !== undefined && region === "far" && text.kind === "land" && got.found === undefined) {
    const [x, y] = mark;
    const around: Cell[] = out.look === true ? [mark, [x, y - 1], [x, y + 1], [x - 1, y], [x + 1, y]] : [mark];
    // 해도 밖, 먼 바다의 항구나 섬이 있는 칸(찾았든 못 찾았든), 이미 뒤진 칸은 뺀다.
    const same = (a: Cell, b: Cell): boolean => a[0] === b[0] && a[1] === b[1];
    const taken = [...next.sea.ports, ...next.sea.discoveries].filter((s) => s.region === "far").map((s) => s.cell);
    const kept = around.filter((c) => inChart(c) && ![...taken, ...next.tried].some((t) => same(t, c)));
    if (kept.length > 0) next = { ...next, tried: [...next.tried, ...kept] };
  }
  // 실제로 얻고 잃은 것을 사건에 적는다. 화면과 일지가 읽는다.
  if (next.place.at !== "sea" || Object.keys(got).length === 0) return next;
  const at = next.place.voyage;
  return { ...next, place: { at: "sea", voyage: { ...at, events: at.events.map((e, i) => (i === event ? { ...e, got } : e)) } } };
}