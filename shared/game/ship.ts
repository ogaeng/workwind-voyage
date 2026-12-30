import type { Game, PartId, Region, ShipId, Size } from "../schema";
import { tripOf } from "./crew";
import { shardsOf } from "./off";
import { PARTS, RULES, SHIPS } from "./rules";
import { yardAt } from "./rep";
import { regionOf } from "./sea";

/** 재주를 더할 때 보는 것: 배의 종류와 단 부품. */
export type Kit = Pick<Game, "ship" | "parts">;

/** 단 부품 넷(돛·창고·선체·포)과 배의 재주를 더한다. */
export function kitSum({ ship, parts }: Kit, key: "speed" | "cells" | "guard" | "iron" | "chain" | "grape" | "far"): number {
  return PARTS[parts.sail][key] + PARTS[parts.hold][key] + PARTS[parts.plate][key] + PARTS[parts.gun][key] + SHIPS[ship][key];
}

/** 창고 칸. 기본 칸 + 단 부품 넷의 cells. 등급 3 이상이면 grade3Cells를, 4 이상이면 grade4Cells를 더 더한다. */
export function capacity(g: Game): number {
  return RULES.baseCells + kitSum(g, "cells") + (g.grade >= 3 ? RULES.grade3Cells : 0) + (g.grade >= 4 ? RULES.grade4Cells : 0);
}

/** 쓴 칸. 물건 수 + 보급 + 맡은 일 + 심부름. */
export function usedCells(g: Game): number {
  let cells = g.supply;
  for (const n of Object.values(g.goods)) cells += n;
  for (const j of g.jobs) cells += j.cells;
  if (g.errand) cells += g.errand.cells;
  return cells;
}

/** 빠르기. 1 + 단 부품 넷의 speed + 항해 재주 speed를 자른다. 그다음 선체가 절반 아래면 낡은 빠르기, 보급이 부족하면 짧은 빠르기를 곱한다. */
export function speed(g: Game, short: boolean): number {
  const base = 1 + kitSum(g, "speed") + tripOf(g, "speed");
  let v = Math.min(RULES.speedMax, Math.max(RULES.speedMin, base));
  if (g.hull < RULES.hullMax / 2) v *= RULES.wornSpeed;
  if (short) v *= RULES.shortSpeed;
  return v;
}

/** 이 해역의 항해 한 번에 드는 보급. 항해 재주 supply만큼 덜 들지만 하나는 든다. */
export function supplyFor(g: Pick<Game, "crew">, region: Region): number {
  return Math.max(1, RULES.region[region].supply - tripOf(g, "supply"));
}

/** 보급을 산다. 하나에 RULES.supplyPrice 골드. 정박 중이 아니거나, 1보다 작거나, 돈이나 빈 칸이 모자라면 받은 g를 그대로 돌려준다. */
export function buySupply(g: Game, count: number): Game {
  if (g.place.at !== "port" || count < 1) return g;
  const cost = count * RULES.supplyPrice;
  if (g.money < cost || usedCells(g) + count > capacity(g)) return g;
  return { ...g, money: g.money - cost, supply: g.supply + count };
}

/** 남는 보급을 되판다. 산 값 그대로 하나에 RULES.supplyPrice 골드라 사고팔아 남는 것이 없다. 정박 중이 아니거나, 1보다 작거나, 가진 것보다 많으면 받은 g를 그대로 돌려준다. */
export function sellSupply(g: Game, count: number): Game {
  if (g.place.at !== "port" || count < 1 || count > g.supply) return g;
  return { ...g, money: g.money + count * RULES.supplyPrice, supply: g.supply - count };
}

/** 선체를 다 고치는 값. */
export function repairCost(g: Game): number {
  return (RULES.hullMax - g.hull) * RULES.repairPrice;
}

/** 선체를 고친다. 돈이 되는 만큼 한 점에 repairPrice 골드를 내고 고친다. 그래도 절반 아래면 거저로 절반까지 올린다. 정박 중이 아니거나 아무것도 바뀌지 않으면 받은 g를 그대로 돌려준다. */
export function repair(g: Game): Game {
  if (g.place.at !== "port") return g;
  const points = Math.min(RULES.hullMax - g.hull, Math.floor(g.money / RULES.repairPrice));
  const money = g.money - points * RULES.repairPrice;
  const half = RULES.hullMax / 2;
  const hull0 = g.hull + points;
  const hull = hull0 < half ? half : hull0;
  if (hull === g.hull) return g;
  return { ...g, hull, money };
}

/** 부품을 그 자리(slot)에 단 복사본. */
function withSlot(g: Game, part: PartId): Game["parts"] {
  return { ...g.parts, [PARTS[part].slot]: part };
}

/** 부품을 산다. 지금 항구의 yard에 있고, 가진 것이 아니고, 돈이 되고, 단 뒤 칸이 모자라지 않을 때만. 값을 내고 owned 끝에 넣고 바로 단다. 그 외에는 받은 g를 그대로 돌려준다. */
export function buyPart(g: Game, part: PartId): Game {
  if (g.place.at !== "port") return g;
  const port = g.place.port;
  // 우호 이상이면 그 세력의 SPECIAL 부품도 판다.
  const yard = yardAt(g, port);
  if (!yard.includes(part) || g.parts.owned.includes(part)) return g;
  const price = PARTS[part].price;
  if (g.money < price) return g;
  const parts = withSlot(g, part);
  const next: Game = { ...g, parts };
  if (usedCells(next) > capacity(next)) return g;
  return { ...g, money: g.money - price, parts: { ...parts, owned: [...g.parts.owned, part] } };
}

/** 가진 부품을 단다. owned에 있고 지금 달지 않은 것이며, 단 뒤 칸이 모자라지 않을 때만. 돈은 들지 않는다. 그 외에는 받은 g를 그대로 돌려준다. */
export function fitPart(g: Game, part: PartId): Game {
  if (g.place.at !== "port") return g;
  if (!g.parts.owned.includes(part)) return g;
  if (g.parts[PARTS[part].slot] === part) return g;
  const next: Game = { ...g, parts: withSlot(g, part) };
  return usedCells(next) > capacity(next) ? g : next;
}

/** 다친다. 피해 = 사건 피해 - 단 부품 넷의 guard 합, 최소 1. hull은 1 아래로 가지 않는다. 바다에서도 된다. */
export function hurt(g: Game, size: Size): Game {
  const damage = Math.max(1, RULES.event.hull[size] - kitSum(g, "guard"));
  const hull = Math.max(1, g.hull - damage);
  return hull === g.hull ? g : { ...g, hull };
}

/** 등급을 올린다. 1에서 2로, RULES.grade2Price 골드를 내고. 2에서 3은 가까운 바다가 아닌 해역의 조선소에서, RULES.grade3Price 골드를 내고. 3에서 4는 먼 바다의 조선소에서, 옛 해도 조각이 RULES.shards개 이상이면 RULES.grade4Price 골드를 내고. 그 외에는 받은 g를 그대로 돌려준다. */
export function upgrade(g: Game): Game {
  if (g.place.at !== "port") return g;
  if (g.grade === 1) {
    if (g.money < RULES.grade2Price) return g;
    return { ...g, grade: 2, money: g.money - RULES.grade2Price };
  }
  if (g.grade === 2 && regionOf(g.sea, g.place.port) !== "near" && g.money >= RULES.grade3Price) {
    return { ...g, grade: 3, money: g.money - RULES.grade3Price };
  }
  if (g.grade === 3 && regionOf(g.sea, g.place.port) === "far" && shardsOf(g).n >= RULES.shards && g.money >= RULES.grade4Price) {
    return { ...g, grade: 4, money: g.money - RULES.grade4Price };
  }
  return g;
}

/** 배를 바꾸는 데 더 낼 돈: 새 배의 값에서 쓰던 배의 반값(내림)을 뺀 것. 0 아래로는 가지 않는다. */
export function swapCost(g: Pick<Game, "ship">, ship: ShipId): number {
  return Math.max(0, SHIPS[ship].price - Math.floor(SHIPS[g.ship].price / 2));
}

/** 배를 바꾼다. 부품은 새 배로 옮겨진다. 등급 2 이상이고, 정박한 항구의 ships에 있고, 지금 타는 배가 아니고, 돈이 되고, 바꾼 뒤 칸이 모자라지 않을 때만. 그 외에는 받은 g. */
export function buyShip(g: Game, ship: ShipId): Game {
  if (g.place.at !== "port" || g.grade < 2 || g.ship === ship) return g;
  const port = g.place.port;
  if (!g.sea.ports.find((p) => p.id === port)?.ships.includes(ship)) return g;
  const cost = swapCost(g, ship);
  const next: Game = { ...g, ship, money: g.money - cost };
  return g.money < cost || usedCells(next) > capacity(next) ? g : next;
}
