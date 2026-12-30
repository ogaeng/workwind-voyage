import type { RuleCatalog } from "../content/types";
import type { Game, GoodId, PortId } from "../schema";
import { tripOf } from "./crew";
import { dealsOf, goodsAt, regionOf, regionOpen } from "./sea";
import { GOODS, OFF_GOODS, RULES } from "./rules";
import { standingAt } from "./rep";
import { rng } from "./rng";

const offIds: readonly GoodId[] = OFF_GOODS;

/** 반올림 오차 보호: 올리기 전에 1e-9를 빼고 내리기 전에 1e-9를 더한다. */
const EPS = 1e-9;

/** 항구가 그 물건에 갖는 성향. 특산은 싸고, 찾는 물건은 비싸다(항해 재주 price만큼 더 비싸게). */
function bias(g: Game, port: PortId, good: GoodId): number {
  const p = g.sea.ports.find((x) => x.id === port);
  if (!p) return RULES.plain;
  // 세력의 단계만큼: 특산은 그만큼 싸지고, 찾는 물건은 그만큼 비싸진다.
  const e = RULES.rep.edge[standingAt(g, port)];
  if (p.specials.includes(good)) return RULES.special * (1 - e);
  if (p.wants.includes(good)) return RULES.want * (1 + tripOf(g, "price")) * (1 + e);
  return RULES.plain;
}

/** 그때의 기본값. 시세 자료가 없으면 flow 1, steps 0으로 본다. */
function value(g: Game, port: PortId, good: GoodId, steps: number): number {
  let v = GOODS[good] * bias(g, port, good) * (g.market[port]?.[good]?.flow ?? 1) * RULES.step ** steps;
  for (const x of g.rumors) {
    if (x.real && x.port === port && x.good === good) v *= x.dir === "up" ? RULES.rumor.up : RULES.rumor.down;
  }
  return v;
}

/** 그 단계에서 한 개를 사는 값. */
function buyAt(g: Game, port: PortId, good: GoodId, steps: number): number {
  return Math.ceil(value(g, port, good, steps) * (1 + RULES.spread) - EPS);
}

/** 그 단계에서 한 개를 파는 값. 이번 정박에서 산 수(bought)를 뺀다. 사는 값의 97%를 넘지 않는다. 실제 매입 단가(paidPrice)가 있으면 그 97%도 함께 넘지 않는다. */
function sellAt(g: Game, port: PortId, good: GoodId, steps: number, bought: number, paidPrice?: number): number {
  const v = Math.floor(value(g, port, good, steps - bought) * (1 - RULES.spread) + EPS);
  let cap = Math.floor(buyAt(g, port, good, steps) * RULES.sellCap + EPS);
  if (paidPrice !== undefined) cap = Math.min(cap, Math.floor(paidPrice * RULES.sellCap + EPS));
  return Math.min(v, cap);
}

/** 사는 값. steps를 그대로 쓴다. */
export function buyPrice(g: Game, port: PortId, good: GoodId): number {
  return buyAt(g, port, good, g.market[port]?.[good]?.steps ?? 0);
}

/** 이번 정박에서 사기 전의 사는 값. 지금 실은 것을 처음 살 때 낸 값이다. */
export function firstPrice(g: Game, port: PortId, good: GoodId): number {
  const bought = g.place.at === "port" && g.place.port === port ? g.place.bought[good] ?? 0 : 0;
  return buyAt(g, port, good, (g.market[port]?.[good]?.steps ?? 0) - bought);
}

/** 정박한 항구에서 i개를 판 다음에 파는 한 개의 값. 최근 매입부터 소진하며, 매입 단가가 없는 옛 물량은 단가 제한이 없다. */
function sellNth(g: Game, place: Extract<Game["place"], { at: "port" }>, good: GoodId, i: number): number {
  const paid = place.paid?.[good];
  const steps = (g.market[place.port]?.[good]?.steps ?? 0) - i;
  return sellAt(g, place.port, good, steps, Math.max(0, (place.bought[good] ?? 0) - i), paid?.[paid.length - 1 - i]);
}

/** 파는 값. 이 항구에 정박 중이면 이번 정박에서 산 수를 빼고, 최근 매입 단가의 97%로 함께 제한한다. */
export function sellPrice(g: Game, port: PortId, good: GoodId): number {
  if (g.place.at === "port" && g.place.port === port) return sellNth(g, g.place, good, 0);
  return sellAt(g, port, good, g.market[port]?.[good]?.steps ?? 0, 0);
}

/** 1개부터 max개까지 사는 누적 값. 바다에 있으면 빈 배열. 돈과 가진 수는 보지 않는다. */
export function buyTotals(g: Game, good: GoodId, max: number): number[] {
  if (g.place.at !== "port") return [];
  const port = g.place.port;
  const steps = g.market[port]?.[good]?.steps ?? 0;
  const out: number[] = [];
  let sum = 0;
  for (let i = 0; i < max; i++) {
    sum += buyAt(g, port, good, steps + i);
    out.push(sum);
  }
  return out;
}

/** 1개부터 max개까지 파는 누적 값. 바다에 있으면 빈 배열. 돈과 가진 수는 보지 않는다. */
export function sellTotals(g: Game, good: GoodId, max: number): number[] {
  if (g.place.at !== "port") return [];
  const out: number[] = [];
  let sum = 0;
  for (let i = 0; i < max; i++) {
    sum += sellNth(g, g.place, good, i);
    out.push(sum);
  }
  return out;
}

/** 시세에서 그 물건의 steps만 바꾼 복사본. */
function withSteps(g: Game, port: PortId, good: GoodId, steps: number): Game["market"] {
  const prices: Game["market"][string] = { ...g.market[port] };
  prices[good] = { flow: g.market[port]?.[good]?.flow ?? 1, steps };
  return { ...g.market, [port]: prices };
}

/** 정박한 항구에서 사고판다. 하나씩 셈한다. 정박 중이 아니거나, 1보다 작거나, 그 항구에 없는 물건이거나, 돈·짐이 모자라면 받은 g를 그대로 돌려준다. 창고 칸은 보지 않는다. */
export function trade(g: Game, kind: "buy" | "sell", good: GoodId, count: number): Game {
  if (g.place.at !== "port" || count < 1) return g;
  const port = g.place.port;
  if (!goodsAt(g, port).includes(good)) return g;
  const steps = g.market[port]?.[good]?.steps ?? 0;
  if (kind === "buy") {
    const prices: number[] = [];
    let total = 0;
    for (let i = 0; i < count; i++) { const p = buyAt(g, port, good, steps + i); prices.push(p); total += p; }
    if (total > g.money) return g;
    const goods = { ...g.goods };
    goods[good] = (g.goods[good] ?? 0) + count;
    const bought = { ...g.place.bought };
    bought[good] = (g.place.bought[good] ?? 0) + count;
    // 실제로 낸 단가를 산 순서대로 남긴다. 되팔 때 최근 매입부터 소진한다.
    const paid = { ...g.place.paid, [good]: [...(g.place.paid?.[good] ?? []), ...prices] };
    return { ...g, money: g.money - total, goods, place: { ...g.place, bought, paid }, market: withSteps(g, port, good, steps + count) };
  }
  if ((g.goods[good] ?? 0) < count) return g;
  let sum = 0;
  for (let i = 0; i < count; i++) sum += sellNth(g, g.place, good, i);
  const goods = { ...g.goods };
  goods[good] = (g.goods[good] ?? 0) - count;
  if (goods[good] === 0) delete goods[good];
  // 산 것부터 되판 것으로 친다. 남겨 두면 실어 온 짐의 값까지 떨어진다.
  const bought = g.place.bought[good] ?? 0;
  const left = { ...g.place.bought };
  if (bought > count) left[good] = bought - count;
  else delete left[good];
  // 단가는 최근 매입부터 소진한다. 다 팔면 항목을 지우고, 하나도 안 남으면 paid 필드도 지운다.
  const paid = { ...g.place.paid };
  const rest = paid[good]?.slice(0, -count);
  if (rest?.length) paid[good] = rest;
  else delete paid[good];
  const place: Extract<Game["place"], { at: "port" }> = { ...g.place, bought: left, paid };
  if (Object.keys(paid).length === 0) delete place.paid;
  return { ...g, money: g.money + sum, goods, place, market: withSteps(g, port, good, steps - count) };
}

/** 항구에 들어갈 때. 모든 흐름이 움직이고, 다른 항구의 steps는 4분의 1만큼 돌아오며, 소문은 하나씩 사라진다. 지도 밖의 항구와 물건은 난수를 따로 꺼내, 앞의 세 해역의 시세는 지도 밖이 없을 때와 같다. */
export function moveMarket(g: Game, port: PortId, r: () => number): Game {
  const market: Game["market"] = {};
  const apart = rng(g.seed ^ Math.imul(g.rolls + 11, 0x3c6ef3));
  for (const p of Object.keys(g.market)) {
    const off = regionOf(g.sea, p) === "off";
    const prices: Game["market"][string] = {};
    for (const good of dealsOf(g.sea, p)) {
      const old = g.market[p][good];
      const flow0 = old?.flow ?? 1;
      const steps0 = old?.steps ?? 0;
      const flow = Math.min(RULES.flow.max, Math.max(RULES.flow.min, flow0 + (1 - flow0) * RULES.flow.pull + ((off || offIds.includes(good) ? apart : r)() * 2 - 1) * RULES.flow.jitter));
      prices[good] = { flow, steps: p === port ? steps0 : steps0 * (1 - RULES.recover) };
    }
    market[p] = prices;
  }
  const rumors = g.rumors.map((x) => ({ ...x, left: x.left - 1 })).filter((x) => x.left > 0);
  return { ...g, market, rumors };
}

/** 항구에서 소문 하나를 퍼뜨린다. 다른 항구는 지금 등급으로 갈 수 있는 해역의 것만, 물건은 그 항구가 다루는 것만. 전한 사람이 없거나, 같은 항구의 같은 물건에 참인 소문이 있으면 받은 g를 그대로 돌려준다. */
export function addRumor(g: Game, port: PortId, cat: RuleCatalog, r: () => number): Game {
  if (cat.tellers.length === 0) return g;
  const others = g.sea.ports.filter((x) => x.id !== port && regionOpen(g, x.region)).map((x) => x.id);
  const to = others[Math.floor(r() * others.length)];
  const goods = goodsAt(g, to);
  const good = goods[Math.floor(r() * goods.length)];
  if (g.rumors.some((x) => x.real && x.port === to && x.good === good)) return g;
  const dir = r() < 0.5 ? "up" : "down";
  const teller = cat.tellers[Math.floor(r() * cat.tellers.length)];
  const real = r() >= teller.lie;
  let n = 0;
  while (g.rumors.some((x) => x.id === `${port}-${g.arrivals}-${n}`)) n++;
  return {
    ...g,
    rumors: [...g.rumors, { id: `${port}-${g.arrivals}-${n}`, from: port, port: to, good, dir, real, left: RULES.rumor.arrivals, heard: false, teller: teller.id }],
  };
}