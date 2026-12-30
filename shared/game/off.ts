import type { Cell, Game, GoodId } from "../schema";
import { inChart } from "./clue";
import { type Charted, goodsAt, regionOf } from "./sea";

/** 옛 해도 조각. far는 먼 바다의 섬(0~2), n은 셋을 더한 수(0~4). */
export type Shards = { far: number; fog: boolean; kin: boolean; n: number };

/** 지금 모은 조각. 먼 바다의 발견물은 둘까지, 안개 해역의 발견물은 하나만, 한식구는 하나만 센다. */
export function shardsOf(g: Game): Shards {
  const regions = g.sea.discoveries.filter((d) => g.found.includes(d.id)).map((d) => d.region);
  const far = Math.min(2, regions.filter((x) => x === "far").length);
  const fog = regions.includes("fog");
  const kin = g.captain.kin.length > 0;
  return { far, fog, kin, n: far + (fog ? 1 : 0) + (kin ? 1 : 0) };
}

/** 내려 둘 수 있는 짐인가. 지도 밖의 항구에 정박 중이고, 가진 것이며, 그 항구가 다루지 않는 물건일 때만. */
export function canDrop(g: Game, good: GoodId): boolean {
  if (g.place.at !== "port" || regionOf(g.sea, g.place.port) !== "off") return false;
  return (g.goods[good] ?? 0) > 0 && !goodsAt(g, g.place.port).includes(good);
}

/** 그 물건을 모두 내린다. 돈은 받지 않는다. 못 내리면 받은 g를 그대로 돌려준다. */
export function dropGoods(g: Game, good: GoodId): Game {
  if (!canDrop(g, good)) return g;
  const goods = { ...g.goods };
  delete goods[good];
  return { ...g, goods };
}

type Spot = Game["sea"]["discoveries"][number];

const same = (a: Cell, b: Cell): boolean => a[0] === b[0] && a[1] === b[1];
/** 아직 못 찾은 지도 밖의 곳. */
export const unfoundOff = (g: Game): Spot[] => g.sea.discoveries.filter((d) => d.region === "off" && !g.found.includes(d.id));

/** 가까운 것부터 늘어놓는다. 직선거리가 같으면 위쪽, 그다음 왼쪽이다. */
function nearest(spots: readonly Spot[], [x, y]: Cell): Spot[] {
  const far = (d: Spot): number => (d.cell[0] - x) ** 2 + (d.cell[1] - y) ** 2;
  return [...spots].sort((a, b) => far(a) - far(b) || a.cell[1] - b.cell[1] || a.cell[0] - b.cell[0]);
}

/** 고른 칸과 둘레. 해도 안의 것만. */
export const around = ([x, y]: Cell): Cell[] =>
  [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx): Cell => [x + dx, y + dy])).filter((c) => inChart(c));

/** 밝혀진 칸. 지도 밖의 항구들과 그 둘레, 그리고 그려 넣은 칸이다. 같은 칸은 한 번만. */
export function litCells(g: Game): Cell[] {
  const all = [...g.sea.ports.filter((p) => p.region === "off").flatMap((p) => around(p.cell)), ...g.drawn];
  return all.filter((c, i) => all.findIndex((d) => same(c, d)) === i);
}

/** 밝혀졌지만 못 찾은 곳의 칸. 앞 선장이 이름을 적은 곳(kept)은 표시하지 않는다. */
export function starsOf(g: Game, kept: readonly Charted[]): Cell[] {
  const lit = litCells(g);
  return unfoundOff(g)
    .filter((d) => !kept.some((k) => k.id === d.id) && lit.some((c) => same(c, d.cell)))
    .map((d) => d.cell);
}

/** 이 칸을 골라 떠날 수 있나. 안 밝힌 칸, 표시된 칸, 앞 선장이 이름을 적은 못 찾은 곳의 칸이다. */
export function offOpen(g: Game, c: Cell, kept: readonly Charted[]): boolean {
  const unfound = unfoundOff(g);
  if (unfound.length === 0 || !inChart(c)) return false;
  if (g.sea.ports.some((p) => p.region === "off" && same(p.cell, c))) return false;
  if (!litCells(g).some((d) => same(c, d))) return true;
  return starsOf(g, kept).some((d) => same(c, d)) || unfound.some((d) => same(c, d.cell) && kept.some((k) => k.id === d.id));
}

/** 그 칸으로 갔을 때 찾을 곳. 둘레에 없으면 null. */
export function hitOf(g: Game, c: Cell): Spot | null {
  const seen = around(c);
  return nearest(unfoundOff(g).filter((d) => seen.some((x) => same(x, d.cell))), c)[0] ?? null;
}

/** 고른 칸과 둘레를 밝히고 귀띔을 고친다. 찾은 것을 found에 넣은 뒤에 부른다. found: 이번에 찾았다. look: 돛대에서 살폈다. */
export function reveal(g: Game, c: Cell, o: { found: boolean; look: boolean }): Game {
  const drawn = [...g.drawn, ...around(c).filter((a) => !g.drawn.some((d) => same(a, d)))];
  let glow = o.found ? null : g.glow;
  if (o.look) {
    const next = nearest(unfoundOff(g), c)[0];
    // 같은 세로줄은 동쪽, 같은 가로줄은 남쪽으로 친다.
    if (next !== undefined) glow = { from: c, east: next.cell[0] >= c[0], south: next.cell[1] >= c[1] };
  }
  return { ...g, drawn, glow };
}
