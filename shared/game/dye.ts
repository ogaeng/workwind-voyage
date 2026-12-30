import type { Game, PortId } from "../schema";
import { RULES } from "./rules";

/** 이 항구 물감의 값. 물감은 항구마다 하나이고 이름은 그 항구의 id다. 큰 배를 사기 전이거나 이미 샀거나 모르는 항구면 null. */
export function dyePrice(g: Game, port: PortId): number | null {
  const at = g.sea.ports.find((p) => p.id === port);
  return g.grade < 2 || at === undefined || g.dyes.owned.includes(port) ? null : RULES.dye[at.region];
}

/** 정박한 항구의 물감을 사서 바로 돛에 칠한다. 못 하면 받은 g. */
export function buyDye(g: Game): Game {
  if (g.place.at !== "port") return g;
  const port = g.place.port, price = dyePrice(g, port);
  if (price === null || g.money < price) return g;
  return { ...g, money: g.money - price, dyes: { on: port, owned: [...g.dyes.owned, port] } };
}

/** 가진 물감으로 다시 칠한다. null이면 처음 돛으로 돌아간다. 돈은 들지 않는다. 정박 중이 아니거나, 없는 물감이거나, 이미 그 색이면 받은 g. */
export function wearDye(g: Game, dye: PortId | null): Game {
  if (g.place.at !== "port" || g.dyes.on === dye || (dye !== null && !g.dyes.owned.includes(dye))) return g;
  return { ...g, dyes: { ...g.dyes, on: dye } };
}
