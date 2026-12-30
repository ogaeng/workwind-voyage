import type { RuleCatalog } from "../content/types";
import type { Captain, Counts, Game, GoodId, View, Voyage } from "../schema";
import { dreamSteps } from "./captain";
import { tripOf } from "./crew";
import { LAST_ISLE } from "./names";
import { CREW, FAR_GOODS, FOG_GOODS, GOODS, NEAR_GOODS, ROLES, RULES } from "./rules";
import { regionOf } from "./sea";
import { departShared, leave } from "./voyage";

/** 채비 하나. n이 max면 갖췄다. */
export type Need = { k: "near" | "fog" | "far" | "money" | "mates" | "mood" | "wax" | "pearl" | "bell" | "mirror" | "hull" | "gun" | "plate" | "port" | "supply" | "offPort"; n: number; max: number };
/** 떠날 때 빠지는 것. */
export type Pays = { money: number; goods: Counts };

/** 상단이 싣는 물건의 해역별 묶음. */
const REGION_GOODS: readonly { k: "near" | "fog" | "far"; goods: readonly GoodId[] }[] = [
  { k: "near", goods: NEAR_GOODS },
  { k: "fog", goods: FOG_GOODS },
  { k: "far", goods: FAR_GOODS },
];
/** 약속이 간직하는 물건. */
const KEEPS = ["wax", "pearl", "bell", "mirror"] as const;

/** 이 채비를 채울 수 있는 시장 물건. */
export function lastGoods(k: Need["k"]): readonly GoodId[] {
  for (const group of REGION_GOODS) if (group.k === k) return group.goods;
  const kept = KEEPS.find((good) => good === k);
  return kept === undefined ? [] : [kept];
}

/** 마지막 항해 몫으로 현재 가진 이 물건을 몇 개 남겨야 하는가. 같은 해역의 물건은 대체할 수 있다. */
export function lastReserve(v: View, good: GoodId): number {
  if (v.port?.last == null) return 0;
  const have = v.goods[good] ?? 0;
  if (have === 0) return 0;
  if (v.captain.dream === "promise") return KEEPS.some((k) => k === good) ? Math.min(have, RULES.dream.keep) : 0;
  if (v.captain.dream !== "trade") return 0;
  for (const group of REGION_GOODS) {
    if (!group.goods.includes(good)) continue;
    const other = group.goods.reduce((sum, g) => sum + (g === good ? 0 : v.goods[g] ?? 0), 0);
    return Math.min(have, Math.max(0, RULES.dream.goods - other));
  }
  return 0;
}

/** max에서 멈추는 채비. */
const need = (k: Need["k"], n: number, max: number): Need => ({ k, n: Math.min(n, max), max });

/** 먼 바다의 항구에 정박 중인가. */
const atFarPort = (g: Game): boolean => g.place.at === "port" && regionOf(g.sea, g.place.port) === "far";

/** 그 꿈의 마지막 항해의 길이와 드는 보급. 넷째 꿈은 지도의 끝까지 가므로 더 길다. */
function courseOf(g: Game): { ms: number; supply: number } {
  const base = g.captain.dream === "chart" ? RULES.offLast : RULES.last;
  return { ms: base.ms, supply: Math.max(1, base.supply - tripOf(g, "supply")) };
}

/** 고른 꿈의 채비. 꿈이 없으면 []. */
export function lastNeeds(g: Game): Need[] {
  const port = need("port", atFarPort(g) ? 1 : 0, 1);
  switch (g.captain.dream) {
    case null:
      return [];
    case "trade":
      return [
        ...REGION_GOODS.map(({ k, goods }) => need(k, goods.reduce((sum, good) => sum + (g.goods[good] ?? 0), 0), RULES.dream.goods)),
        need("money", g.money, RULES.dream.feast),
      ];
    case "promise": {
      const aboard = g.crew.filter((m) => m.aboard);
      return [
        need("mates", new Set(aboard.map((m) => CREW[m.id].role)).size, ROLES.length),
        need("mood", aboard.filter((m) => m.mood >= RULES.crew.mood).length, ROLES.length),
        ...KEEPS.map((good) => need(good, g.goods[good] ?? 0, RULES.dream.keep)),
        port,
      ];
    }
    case "fleet":
      return [
        need("hull", g.hull, RULES.hullMax),
        need("gun", g.parts.gun === "gun-plain" ? 0 : 1, 1),
        need("plate", g.parts.plate === "plate-plain" ? 0 : 1, 1),
        port,
      ];
    case "chart":
      return [
        need("hull", g.hull, RULES.hullMax),
        need("offPort", g.place.at === "port" && regionOf(g.sea, g.place.port) === "off" ? 1 : 0, 1),
        need("supply", g.supply, courseOf(g).supply),
      ];
  }
}

/** 떠날 때 빠지는 것. */
export function lastPays(g: Game): Pays {
  const goods: Counts = {};
  /** 가진 것에서 most개까지 뺄 것에 적고, 적은 수를 돌려준다. */
  const take = (good: GoodId, most: number): number => {
    const n = Math.min(g.goods[good] ?? 0, most);
    if (n > 0) goods[good] = n;
    return n;
  };
  if (g.captain.dream === "trade") {
    for (const region of REGION_GOODS) {
      let left: number = RULES.dream.goods;
      for (const good of [...region.goods].sort((a, b) => GOODS[a] - GOODS[b])) left -= take(good, left);
    }
    return { money: RULES.dream.feast, goods };
  }
  if (g.captain.dream === "promise") for (const good of KEEPS) take(good, RULES.dream.keep);
  return { money: 0, goods };
}

/** 지금 마지막 항해를 떠날 때의 길이와 채비. 정박 중이 아니거나 두 걸음을 못 채웠거나 이미 이뤘으면 null. */
export function lastOf(g: Game): { ms: number; tailwindMs: number; supply: number; needs: Need[]; pays: Pays; ok: boolean } | null {
  const { dream, done } = g.captain;
  if (g.place.at !== "port" || dream === null || done !== null) return null;
  if (dreamSteps(g, dream).some((s) => s.n < s.max)) return null;
  const { ms, supply } = courseOf(g);
  const { lengthMs, use } = departShared(g, ms, supply);
  const needs = lastNeeds(g);
  return { ms: lengthMs, tailwindMs: use, supply, needs, pays: lastPays(g), ok: needs.every((n) => n.n >= n.max) };
}

/** 마지막 항해를 떠난다. 채비가 모자라면 받은 g. */
export function startLast(g: Game, cat: RuleCatalog): Game {
  const plan = lastOf(g);
  const dream = g.captain.dream;
  if (plan === null || !plan.ok || dream === null || g.place.at !== "port") return g;
  const scene = cat.events.find((e) => e.id === `last-${dream}`);
  if (scene === undefined) return g;
  const goods = { ...g.goods };
  for (const [good, n] of Object.entries(plan.pays.goods) as [GoodId, number][]) {
    const rest = (goods[good] ?? 0) - n;
    if (rest > 0) goods[good] = rest;
    else delete goods[good];
  }
  const from = g.place.port;
  const { lengthMs, used, short, use } = departShared(g, courseOf(g).ms, plan.supply);
  const voyage: Voyage = {
    from,
    to: from,
    lengthMs,
    sailedMs: use,
    short,
    events: [{ id: scene.id, atMs: Math.round(lengthMs * RULES.last.at), state: "ahead", choice: null, outcome: null }],
    fight: null,
    last: { dream, won: false, seen: false },
  };
  return leave({ ...g, money: g.money - plan.pays.money, goods }, voyage, { used, use }, plan.supply);
}

/** 마지막 장면의 형편. 마지막 항해가 아니면 null. */
export function sceneOf(v: Voyage, names: Captain["names"]): "ahead" | "open" | "name" | "result" | "seen" | null {
  if (v.last === undefined) return null;
  // 전투를 여는 선택은 사건을 바로 done으로 만든다. 결과를 보는 동안에도 아직 open이다.
  if (v.fight !== null) return "open";
  const state = v.events[0]?.state;
  if (state === "ahead" || state === "open") return state;
  // 넷째 꿈은 마지막 섬의 이름을 적어야 결과를 다 본 것으로 넘어간다.
  if (v.last.dream === "chart" && !names.some((x) => x.id === LAST_ISLE)) return "name";
  return v.last.seen ? "seen" : "result";
}

/** 마지막 장면의 결과를 다 봤다. 결과를 보일 차례가 아니면 받은 g. */
export function seenLast(g: Game): Game {
  if (g.place.at !== "sea") return g;
  const v = g.place.voyage;
  if (v.last === undefined || sceneOf(v, g.captain.names) !== "result") return g;
  return { ...g, place: { at: "sea", voyage: { ...v, last: { ...v.last, seen: true } } } };
}
