import type { RuleCatalog } from "../content/types";
import { legacyLastName } from "../copy/place";
import type { Action, Counts, Game, Gift, Got, Move, Past, Tales, Voyage, VoyageEvent } from "../schema";
import { addLog } from "./bond";
import { askDream, chooseDream, dreamSeen, keepRecord, laterDream } from "./captain";
import { choose, countGoods, drawEvent, giveGift, giftGot, huntEvent, LAND_ROUND, loseGoods } from "./events";
import { acceptJob, abandonJob, fillOffers, handIn, settle, settleHunt, takeErrand } from "./jobs";
import { askClue } from "./clue";
import { hire, moodDown, sailedTogether, tripOf, treat } from "./crew";
import { buyDye, wearDye } from "./dye";
import { canExplore, startExplore } from "./explore";
import { mateMove, strike } from "./fight";
import { invest, investAt, takeShare } from "./invest";
import { lastOf, sceneOf, seenLast, startLast } from "./last";
import { addRumor, moveMarket, sellPrice, trade } from "./market";
import { addRep, calmDown } from "./rep";
import { rng } from "./rng";
import { FAR_GOODS, FOE_REP, FOES, NEAR_GOODS, RULES } from "./rules";
import { goodsAt, nearFound, newGame, reach, regionOf } from "./sea";
import { buyPart, buyShip, buySupply, capacity, fitPart, repair, sellSupply, usedCells, upgrade } from "./ship";
import { canName, chartedOf, LAST_ISLE, putName } from "./names";
import { dropGoods, shardsOf } from "./off";
import { hearTale } from "./tale";
import { arrived, startVoyage } from "./voyage";
import { dropWanted, postWanted } from "./wanted";

/** tales: 선장이 바뀌어도 남는, 선원마다 들은 사연의 수. past: 지난 선장들의 기록. */
export type Ctx = { cat: RuleCatalog; now: number; tales?: Tales; past?: readonly Past[] };

/** 행동 하나에 난수 하나. 바다를 만든 수열이나 다른 행동과 겹치지 않게 rolls로 섞는다. */
const rollOf = (g: Game): (() => number) => rng(g.seed ^ Math.imul(g.rolls + 1, 0x9e3779b1));

/** 지면 가진 짐을 이 수로 나눠 올림한 만큼 잃는다. */
const LOSE_PART = 3;

/** 새 게임. 첫 항구의 부탁과 소문을 채우고, 뒤의 행동과 난수가 겹치지 않게 rolls를 1로 둔다. */
export function freshGame(seed: number, codex: string[], ctx: Ctx): Game {
  let g = newGame(seed, ctx.cat, codex, chartedOf(ctx.past ?? []).places);
  const r = rollOf(g);
  const first = g.sea.ports[0].id;
  g = fillOffers(g, first, ctx.cat, r);
  g = addRumor(g, first, ctx.cat, r);
  return { ...g, rolls: 1 };
}

/** 정박한 항구의 파는 값을 memo에 적는다. 떠날 때 함께 쓴다. */
function memoDock(g: Game): Game {
  if (g.place.at !== "port") return g;
  const from = g.place.port;
  const sell: Counts = {};
  for (const good of goodsAt(g, from)) sell[good] = sellPrice(g, from, good);
  return { ...g, memo: { ...g.memo, [from]: { n: g.arrivals, sell } } };
}

/** 떠난다. 떠나기 전 상태의 파는 값을 적고, 그 길의 해역만큼 사건을 뽑아 함께 나간다. */
function doDepart(g: Game, to: string, ctx: Ctx, r: () => number): Game {
  if (g.place.at !== "port") return g;
  const from = g.place.port;
  if (!reach(g, from).includes(to)) return g;
  const memoed = memoDock(g);
  const region = regionOf(g.sea, from, to);
  const picked: { id: string; share: number }[] = [];
  const taken: string[] = [];
  for (let slot = 0; slot < RULES.region[region].eventAt.length; slot += 1) {
    // 맡은 현상금의 목적지로 가면 첫 자리는 그 상대를 만나는 사건이다.
    let e = slot === 0 ? huntEvent(memoed, ctx.cat, region, to, r) : null;
    if (e === null) e = drawEvent(memoed, ctx.cat, r, { region, slot, taken });
    picked.push(e);
    taken.push(e.id);
  }
  const next = startVoyage(memoed, to, picked);
  return { ...next, met: [...next.met, ...picked.map((e) => e.id)].slice(-RULES.repeatGap) };
}

/** 일지에 적을 사건 한 줄. done이고 고른 것과 결과가 있으면 그 모양, 아니면 null. */
type LoggedEvent = { id: string; choice: number; outcome: number; got?: Got };
function loggedOf(e: VoyageEvent): LoggedEvent | null {
  if (e.state !== "done" || e.choice === null || e.outcome === null) return null;
  return { id: e.id, choice: e.choice, outcome: e.outcome, ...(e.got === undefined ? {} : { got: e.got }) };
}

/** 마지막 항해가 좋게 끝났으면 꿈을 이룬 기록을 선장 칸과 일지에 남긴다. 그 밖에는 받은 g. */
function fulfill(g: Game, voyage: Voyage, now: number): Game {
  const last = voyage.last;
  const choice = voyage.events[0]?.choice ?? null;
  if (last === undefined || !last.won || choice === null) return g;
  const done = { choice, ...(last.turns === undefined ? {} : { turns: last.turns }), ...(last.mate === undefined ? {} : { mate: last.mate }) };
  return addLog({ ...g, captain: { ...g.captain, done } }, { k: "dream", dream: last.dream, n: g.arrivals, at: now });
}

/** 들어간다. 고른 사건을 일지에 적고, 시세·일·부탁·소문 순서로 정리한 뒤 수배를 맞춘다. 마지막 항해는 장면을 다 봐야 들어가고, 한 번에 한 단계씩 나아간다: 고르지 않았으면 첫째를 고르고, 마지막 섬의 이름이 없으면 첫째 후보를 적고, 넷째 꿈의 결과는 다 봤다고 적는다. */
function doEnter(g: Game, ctx: Ctx, r: () => number, lastName?: string): Game {
  if (g.place.at !== "sea" || !arrived(g)) return g;
  if (g.place.voyage.fight !== null) return g; // 싸우거나 결과를 보는 동안에는 입항할 수 없다.
  const last = g.place.voyage.last;
  const scene = sceneOf(g.place.voyage, g.captain.names);
  if (scene === "name") {
    if (!canName(g, LAST_ISLE)) return g;
    const past = ctx.past ?? [];
    const name = lastName ?? legacyLastName(g, past, ctx.cat.naming);
    return name === undefined ? g : putName(g, past, LAST_ISLE, name, ctx.now);
  }
  if (lastName !== undefined) return g;
  if (last !== undefined) {
    if (scene === "open") return choose(g, ctx.cat, 0, 0, ctx.now, r);
    if (scene === "result") return last.dream === "chart" ? seenLast(g) : g;
    if (scene !== "seen") return g;
  }
  // 탐사에서 돌아왔는데 섬에 닿은 사건을 고르지 않았으면 한 바퀴 돈 것으로 친다. 보통 사건은 고르지 않으면 지나간다.
  const land = g.place.voyage.explore === undefined ? -1 : g.place.voyage.events.findIndex((e) => e.state !== "done" && ctx.cat.events.some((t) => t.id === e.id && t.kind === "land"));
  const base = land === -1 ? g : choose(g, ctx.cat, land, LAND_ROUND, ctx.now, r);
  if (base.place.at !== "sea") return g;
  const voyage = base.place.voyage;
  const events = voyage.events.map(loggedOf).filter((e): e is LoggedEvent => e !== null);
  let next: Game = {
    ...base,
    place: { at: "port", port: voyage.to, bought: {}, errandTaken: false },
    arrivals: base.arrivals + 1,
  };
  next = calmDown(sailedTogether(next), ctx.now);
  next = moveMarket(next, voyage.to, r);
  next = settle(next, voyage.to, ctx.now);
  next = fillOffers(next, voyage.to, ctx.cat, r);
  next = addRumor(next, voyage.to, ctx.cat, r);
  // 투자한 항구: 단계 2 이상이면 소문이 하나 더 나고, 단계 3이면 몫을 받는다.
  const info = investAt(next, voyage.to);
  if (info !== null && info.step >= 2) next = addRumor(next, voyage.to, ctx.cat, r);
  if (info !== null && info.step === 3) next = takeShare(next);
  next = addLog(next, { k: "voyage", from: voyage.from, to: voyage.to, events, ...(voyage.last === undefined ? {} : { last: { dream: voyage.last.dream, won: voyage.last.won } }), n: next.arrivals, at: ctx.now });
  // 수배의 목적지는 모든 추첨이 끝난 뒤에 뽑는다. 수배가 붙든 안 붙든 시세와 소문이 같아야 한다.
  return postWanted(askDream(fulfill(next, voyage, ctx.now)), ctx.cat, r);
}

/** 전투가 끝난 순간의 마무리: 선체, 전리품, 짐을 게임에 옮기고 일지에 남긴다. 기함을 이겼으면 몇 수였는지와 맡겼는지(mate)를 항해에 적는다. 끝나지 않았거나 전투가 없으면 받은 g. */
function finishFight(g: Game, ctx: Ctx, r: () => number, mate = false): Game {
  if (g.place.at !== "sea") return g;
  const f = g.place.voyage.fight;
  if (f === null || f.end === null) return g;
  // 지면 선원을 잃고 졌더라도 선체는 1이 된다. 줄었으면 줄어든 양을 적고, 결과 화면의 선체도 맞춘다.
  const hull = f.end === "lose" ? 1 : Math.max(1, f.me.hull);
  const shown = Math.min(hull, f.me.hull);
  let place: Game["place"] = shown === f.me.hull ? g.place : { ...g.place, voyage: { ...g.place.voyage, fight: { ...f, me: { ...f.me, hull: shown } } } };
  if (f.end === "win" && place.at === "sea" && place.voyage.last !== undefined) {
    const last = { ...place.voyage.last, won: true, turns: f.turn, ...(mate ? { mate: true as const } : {}) };
    place = { at: "sea", voyage: { ...place.voyage, last } };
  }
  let next: Game = { ...g, place, hull };
  const got: Got = {};
  if (hull < g.hull) got.hurt = g.hull - hull;
  if (f.end === "win") {
    // 전리품 흥정을 썼으면(haul) 전리품 돈이 오른다.
    got.money = f.haul === true ? Math.round(FOES[f.foe].loot * RULES.fight.skill.haul) : FOES[f.foe].loot;
    next = { ...next, money: next.money + got.money };
    // 짐은 먼 바다와 지도 밖의 항해이면 FAR_GOODS에서 크기 s로, 아니면 가까운 바다에서 크기 m으로 고르게 하나 받는다.
    const way = ["far", "off"].includes(regionOf(g.sea, g.place.voyage.from, g.place.voyage.to));
    const pool = way ? FAR_GOODS : NEAR_GOODS;
    const gift: Gift = { kind: "goods", good: pool[Math.floor(r() * pool.length)], size: way ? "s" : "m" };
    const before = next;
    next = giveGift(next, gift);
    Object.assign(got, giftGot(before, next, gift));
    if (!next.beaten.includes(f.foe)) next = { ...next, beaten: [...next.beaten, f.foe] };
    // 붉은 돛의 전리품은 붉은 포. 달지 않고 owned 뒤에 넣기만 한다.
    if (f.foe === "red" && !next.parts.owned.includes("gun-red")) {
      next = { ...next, parts: { ...next.parts, owned: [...next.parts.owned, "gun-red"] } };
      got.part = "gun-red";
    }
  } else if (f.end === "lose") {
    // 가진 짐의 1/3에 항해 재주 scare를 곱하고 올림해 싼 것부터 잃는다. 맡은 짐, 보급, 돈, 부품은 그대로다. 그다음 선원의 사기가 내려간다.
    const before = countGoods(next);
    const loseN = Math.ceil((before / LOSE_PART) * tripOf(next, "scare") - 1e-9);
    next = moodDown(loseGoods(next, loseN), 1);
    const after = countGoods(next);
    if (after < before) got.lost = before - after;
  }
  // 일지에 남긴다. 얻거나 잃은 것이 없으면 got 칸은 없다.
  next = addLog(next, { k: "fight", foe: f.foe, end: f.end, n: next.arrivals, at: ctx.now, ...(Object.keys(got).length === 0 ? {} : { got }) });
  // 이겼으면 상대에 따라 평판이 움직이고, 그 상대의 현상금 의뢰도 여기서 끝난다. 그 선장의 수배는 모든 부두에서 뗀다.
  if (f.end === "win") next = dropWanted(settleHunt(addRep(next, FOE_REP[f.foe], ctx.now), f.foe, ctx.now), f.foe);
  return next;
}

/** 한 수 겨룬다. 전투가 없거나 끝났거나 못 하는 행동이면 받은 g. */
function doFight(g: Game, move: Move, ctx: Ctx, r: () => number): Game {
  if (g.place.at !== "sea") return g;
  const v = g.place.voyage;
  const f = v.fight;
  if (f === null || f.end !== null) return g;
  const n = strike(f, move, g, r);
  if (n === f) return g;
  return finishFight({ ...g, place: { at: "sea", voyage: { ...v, fight: n } } }, ctx, r);
}

/** 남은 수를 부선장에게 맡긴다. 끝날 때까지 되풀이한다. 전투가 없거나 이미 끝났으면 받은 g. */
function doMate(g: Game, ctx: Ctx, r: () => number): Game {
  if (g.place.at !== "sea") return g;
  const v = g.place.voyage;
  let f = v.fight;
  if (f === null || f.end !== null) return g;
  while (f.end === null) f = strike(f, mateMove(f, g, r), g, r);
  return finishFight({ ...g, place: { at: "sea", voyage: { ...v, fight: f } } }, ctx, r, true);
}

/** 끝난 전투의 결과를 다 봤다. fight를 닫는다. 기함에게 지거나 헤어졌으면 마지막 장면도 다 본 것이 된다. 전투가 없거나 안 끝났으면 받은 g. */
function doFightSeen(g: Game): Game {
  if (g.place.at !== "sea") return g;
  const v = g.place.voyage;
  const f = v.fight;
  if (f === null || f.end === null) return g;
  const lost = v.last === undefined || v.last.won ? {} : { last: { ...v.last, seen: true } };
  return { ...g, place: { at: "sea", voyage: { ...v, fight: null, ...lost } } };
}

/** 맡은 일을 그만둔다. 현상금이 비면 수배가 바로 붙는다. */
function doAbandon(g: Game, id: string, ctx: Ctx, r: () => number): Game {
  const next = abandonJob(g, id);
  return next === g ? g : postWanted(next, ctx.cat, r);
}

/** 꿈을 고르거나 바꾼다. 붉은 돛을 버리면 수배를 모두 떼고, 그 밖에는 수배를 맞춘다. */
function doDream(g: Game, a: Extract<Action, { type: "dream" }>, ctx: Ctx, r: () => number): Game {
  const next = chooseDream(g, a.dream, a.name);
  if (next === g) return g;
  return g.captain.dream === "fleet" ? dropWanted(next) : postWanted(next, ctx.cat, r);
}

function apply(g: Game, a: Action, ctx: Ctx, r: () => number): Game {
  switch (a.type) {
    case "depart":
      return doDepart(g, a.to, ctx, r);
    case "enter":
      return doEnter(g, ctx, r, a.lastName);
    case "choose":
      return choose(g, ctx.cat, a.event, a.choice, ctx.now, r);
    case "buy":
      return usedCells(g) + a.count <= capacity(g) ? trade(g, "buy", a.good, a.count) : g;
    case "sell":
      return trade(g, "sell", a.good, a.count);
    case "supply":
      return buySupply(g, a.count);
    case "sellSupply":
      return sellSupply(g, a.count);
    case "hear": {
      if (g.place.at !== "port") return g;
      const port = g.place.port;
      const fresh = g.rumors.filter((x) => x.from === port && !x.heard);
      if (fresh.length === 0) return g;
      const heard = new Set(fresh);
      return { ...g, rumors: g.rumors.map((x) => (heard.has(x) ? { ...x, heard: true } : x)) };
    }
    case "accept":
      return acceptJob(g, a.job);
    case "abandon":
      return doAbandon(g, a.job, ctx, r);
    case "hand":
      return handIn(g, a.job, ctx.now);
    case "errand":
      return takeErrand(g);
    case "repair":
      return repair(g);
    case "buyPart": {
      const next = buyPart(g, a.part);
      return next === g ? g : addLog(next, { k: "part", part: a.part, n: next.arrivals, at: ctx.now });
    }
    case "fitPart":
      return fitPart(g, a.part);
    case "upgrade": {
      const next = upgrade(g);
      return next === g ? g : addLog(next, { k: "grade", grade: next.grade, n: next.arrivals, at: ctx.now });
    }
    case "buyShip": {
      const next = buyShip(g, a.ship);
      return next === g ? g : addLog(next, { k: "ship", ship: a.ship, n: next.arrivals, at: ctx.now });
    }
    case "buyDye": {
      const next = buyDye(g);
      return next === g || next.dyes.on === null ? g : addLog(next, { k: "dye", dye: next.dyes.on, n: next.arrivals, at: ctx.now });
    }
    case "wearDye":
      return wearDye(g, a.dye);
    case "hire": {
      const next = hire(g, a.crew, ctx.tales);
      return next === g ? g : addLog(next, { k: "crew", crew: a.crew, n: next.arrivals, at: ctx.now });
    }
    case "treat":
      return treat(g);
    case "fogSeen":
      return g.fog === "new" ? { ...g, fog: "seen" } : g;
    case "farSeen":
      return g.far === "new" ? { ...g, far: "seen" } : g;
    case "offSeen":
      return g.off === "new" ? { ...g, off: "seen" } : g;
    case "name":
      return putName(g, ctx.past ?? [], a.at, a.name, ctx.now);
    case "drop":
      return dropGoods(g, a.good);
    case "explore": {
      const kept = chartedOf(ctx.past ?? []).places;
      return canExplore(g, a.cell, kept) ? startExplore(memoDock(g), a.cell, ctx.cat, r, kept) : g;
    }
    case "askClue":
      return askClue(g, r);
    case "invest":
      return invest(g, ctx.now, r);
    case "tale":
      return hearTale(g, a.crew, ctx.now, r);
    case "fight":
      return doFight(g, a.move, ctx, r);
    case "mate":
      return doMate(g, ctx, r);
    case "fightSeen":
      return doFightSeen(g);
    case "dream":
      return doDream(g, a, ctx, r);
    case "dreamLater":
      return laterDream(g);
    case "dreamSeen":
      return dreamSeen(g);
    case "last":
      return lastOf(g)?.ok ? startLast(memoDock(g), ctx.cat) : g;
    case "lastSeen":
      return seenLast(g);
    case "retire":
      return g; // 저장이 끝난 것을 확인해야 해서 엔진이 맡는다.
  }
  // 스위치에 빠진 행동이 있으면 never 대입이 타입 검사에서 걸린다.
  const missing: never = a;
  return missing;
}

/** 행동을 하나 적용한다. 번호가 다르거나 적용되지 않으면 받은 g를 그대로 돌려준다. */
export function applyAction(g: Game, a: Action, revision: number, ctx: Ctx): Game {
  if (revision !== g.revision) return g;
  const applied = apply(g, a, ctx, rollOf(g));
  if (applied === g) return g;
  let next = applied;
  // 안개 앞: 등급 2와 발견물이 모이면 한 번 알린다.
  if (next.grade >= 2 && nearFound(next) >= RULES.goalFound && next.fog === "no") {
    next = addLog({ ...next, fog: "new" }, { k: "fog", n: next.arrivals, at: ctx.now });
  }
  // 먼 바다: 등급 3이면 한 번 알린다.
  if (next.grade >= 3 && next.far === "no") {
    next = addLog({ ...next, far: "new" }, { k: "far", n: next.arrivals, at: ctx.now });
  }
  // 지도 밖: 등급 4이면 한 번 알린다.
  if (next.grade >= 4 && next.off === "no") {
    next = addLog({ ...next, off: "new" }, { k: "off", n: next.arrivals, at: ctx.now });
  }
  next = keepRecord(g, next, ctx.now);
  // 옛 해도 조각: 늘어난 그때만 일지에 남긴다.
  const shards = shardsOf(next).n;
  if (shards > shardsOf(g).n) next = addLog(next, { k: "shard", got: shards, n: next.arrivals, at: ctx.now });
  // 읽고 닫는 것만으로 다음 항해의 난수가 달라지지 않게 한다.
  const quiet = a.type === "dreamLater" || a.type === "dreamSeen" || a.type === "fogSeen" || a.type === "farSeen" || a.type === "offSeen" || a.type === "name";
  return { ...next, revision: next.revision + 1, rolls: next.rolls + (quiet ? 0 : 1) };
}
