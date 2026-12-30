// 지도 밖까지 있는 시험용 자료. farGame에 덧붙인다. 지도 밖의 글은 진짜 것을 쓴다.
import { DREAM_EVENTS } from "../../shared/content/dreams";
import { NAMING, OFF_DISCOVERIES, OFF_EVENTS, OFF_JOBS, OFF_PORTS } from "../../shared/content/off";
import type { Catalog } from "../../shared/content/types";
import type { Cell, Game, GoodId, SeaPort, Voyage } from "../../shared/schema";
import { farCatalog, farGame } from "./far";
import { event } from "./game";

type Discovery = Game["sea"]["discoveries"][number];

export const offCatalog: Catalog = {
  ...farCatalog, naming: NAMING,
  ports: [...farCatalog.ports, ...OFF_PORTS], discoveries: [...farCatalog.discoveries, ...OFF_DISCOVERIES],
  events: [...farCatalog.events, ...OFF_EVENTS, ...DREAM_EVENTS.filter((e) => e.id === "last-chart")], jobs: [...farCatalog.jobs, ...OFF_JOBS],
};

const DEALS: GoodId[] = ["scale", "dew", "cotton", "amber", "sand", "wind"];
const ports: SeaPort[] = [
  { id: "starnet", region: "off", cell: [1, 1], specials: ["scale", "wind"], wants: ["dew", "sand", "amber"], deals: DEALS, yard: ["sail-big", "plate-iron", "gun-long"], owner: "lamp", crew: null, ships: [] },
  { id: "dewfall", region: "off", cell: [6, 4], specials: ["dew", "sand"], wants: ["scale", "wind", "cotton"], deals: DEALS, yard: ["hold-wide", "plate-oak", "gun-chain"], owner: "blue", crew: null, ships: [] },
];
/** 지도 밖의 곳을 그 칸에 둔다. */
export const spot = (id: string, cell: Cell): Discovery => ({ id, region: "off", cell });
/**
 * 못 찾은 곳 넷의 자리. 항구의 둘레(0~2×0~2, 5~7×3~5)에는 아무것도 없다.
 *   . . . . R . . .
 *   . s . . . . . B
 *   . . . . . . . .
 *   . . . H . . . .
 *   P . . . . . d .
 *   . . . . . . . .
 */
export const SPOTS: Discovery[] = [spot("rapids", [4, 0]), spot("sandbar", [7, 1]), spot("shadow", [3, 3]), spot("paperbay", [0, 4])];

/** 등급 4로 열네 항구가 있는 고정 상태. 지도 밖은 starnet과 dewfall, 다리는 z1-starnet과 z3-dewfall. spots로 못 찾은 곳을 바꾼다. */
export function offGame(over: Partial<Game> = {}, spots: Discovery[] = SPOTS): Game {
  const base = farGame();
  const extra: Record<string, GoodId> = { z1: "scale", z2: "dew", z3: "scale", z4: "dew" };
  const all = [...base.sea.ports.map((p) => (p.id in extra ? { ...p, wants: [...p.wants, extra[p.id]], deals: [...p.deals, extra[p.id]] } : p)), ...ports];
  return {
    ...base, grade: 4, money: 50_000, off: "seen",
    sea: { ...base.sea, ports: all, routes: [...base.sea.routes, ["starnet", "dewfall"], ["z1", "starnet"], ["z3", "dewfall"]], discoveries: [...base.sea.discoveries, ...spots] },
    market: Object.fromEntries(all.map((p) => [p.id, Object.fromEntries(p.deals.map((g) => [g, { flow: 1, steps: 0 }]))])),
    offers: Object.fromEntries(all.map((p) => [p.id, []])),
    ...over,
  };
}
/** 그 항구에 정박한 등급 4의 고정 상태. */
export const atOff = (port = "starnet", over: Partial<Game> = {}, spots?: Discovery[]): Game => offGame({ place: { at: "port", port, bought: {}, errandTaken: false }, ...over }, spots);
/** starnet에서 dewfall로 가는 40분짜리 항해. 열린 사건 하나. */
export const offSea = (id: string, voyage: Partial<Voyage> = {}, over: Partial<Game> = {}): Game =>
  offGame({ place: { at: "sea", voyage: { from: "starnet", to: "dewfall", lengthMs: 2_400_000, sailedMs: 1_000_000, short: false, fight: null, events: [event({ id, state: "open" })], ...voyage } }, ...over });
