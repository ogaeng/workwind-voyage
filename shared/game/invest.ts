import type { Game, PartId, PortId } from "../schema";
import { addLog } from "./bond";
import { standingAt } from "./rep";
import { FAR_GOODS, FOG_GOODS, NEAR_GOODS, PARTS, RULES } from "./rules";
import { regionOf } from "./sea";

/** 이 항구에 투자한 단계와 다음 값, 주인과 친해 받아 주는지. 등급 3 전이거나 모르는 항구, 지도 밖의 항구면 null. */
export function investAt(g: Game, port: PortId): { step: number; price: number | null; warm: boolean } | null {
  if (g.grade < 3) return null;
  if (!g.sea.ports.some((p) => p.id === port) || regionOf(g.sea, port) === "off") return null;
  const step: number = g.invested[port] ?? 0;
  const prices = RULES.invest.price;
  const standing = standingAt(g, port);
  return { step, price: step < prices.length ? prices[step] : null, warm: standing === "warm" || standing === "kin" };
}

/** 정박한 항구에 투자한다. 못 하면 받은 g. */
export function invest(g: Game, now: number, r: () => number): Game {
  if (g.place.at !== "port") return g;
  const port = g.place.port;
  const info = investAt(g, port);
  if (info === null || !info.warm || info.price === null || g.money < info.price) return g;
  const p = g.sea.ports.find((x) => x.id === port)!;
  // 값을 내고 단계를 하나 올린다. 올린 뒤의 단계는 1, 2, 3 셋 가운데 하나다.
  const step = info.step === 0 ? 1 : info.step === 1 ? 2 : 3;
  let next: Game = { ...g, money: g.money - info.price, invested: { ...g.invested, [port]: step } };
  if (step === 1) {
    // 찾는 물건 하나: 그 항구의 특산과 찾는 물건을 뺀 후보에서 하나 골라 wants 끝에 붙인다.
    const base = p.region === "near" ? [...NEAR_GOODS, ...FOG_GOODS] : [...FOG_GOODS, ...FAR_GOODS];
    const pool = base.filter((x) => !p.specials.includes(x) && !p.wants.includes(x));
    const good = pool[Math.floor(r() * pool.length)];
    const sea = { ...g.sea, ports: g.sea.ports.map((x) => (x.id === port ? { ...x, wants: [...x.wants, good], deals: x.deals.includes(good) ? x.deals : [...x.deals, good] } : x)) };
    next = { ...next, sea };
    // 그 항구의 시세에 없던 물건이면 새 시세를 만든다. 있던 시세는 그대로 둔다.
    if (g.market[port]?.[good] === undefined) {
      next = { ...next, market: { ...next.market, [port]: { ...next.market[port], [good]: { flow: 1, steps: 0 } } } };
    }
  } else if (step === 2) {
    // 조선소 부품 하나: 그 조선소에 없는 상점 부품에서, 가능하면 선장이 아직 가진 것이 아닌 것만 고른다.
    const shop = (Object.keys(PARTS) as PartId[]).filter((id) => PARTS[id].shop && !p.yard.includes(id));
    const fresh = shop.filter((id) => !g.parts.owned.includes(id));
    const candidates = fresh.length > 0 ? fresh : shop;
    const part = candidates[Math.floor(r() * candidates.length)];
    const sea = { ...g.sea, ports: g.sea.ports.map((x) => (x.id === port ? { ...x, yard: [...x.yard, part] } : x)) };
    next = { ...next, sea };
  }
  // 셋째 단계는 이때 바뀌는 것이 없다. 다음 입항부터 몫을 받는다.
  return addLog(next, { k: "invest", port, step, n: g.arrivals, at: now });
}

/** 들어온 항구에서 몫을 받는다. 세 단계를 다 투자한 항구가 아니면 받은 g. */
export function takeShare(g: Game): Game {
  if (g.place.at !== "port") return g;
  const port = g.place.port;
  if (g.invested[port] !== 3) return g;
  const pay = RULES.invest.share[regionOf(g.sea, port)];
  return { ...g, money: g.money + pay, place: { ...g.place, share: pay } };
}
