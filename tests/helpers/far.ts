// 먼 바다까지 있는 시험용 자료. testCatalog와 fogGame은 그대로 두고 덧붙인다.
import type { Catalog, DiscoveryText, EventText, JobText, PortText } from "../../shared/content/types";
import type { Game, GoodId, Hint, Mark, SeaPort, Voyage } from "../../shared/schema";
import { testCatalog } from "./catalog";
import { event, fogGame } from "./game";

const port = (id: string, specials: [GoodId, GoodId]): PortText => ({ id, region: "far", name: `먼${id}`, dim: `먼 불빛${id}`, text: "먼 바다의 항구다.", specials, again: ["또 왔다."], person: { name: `f${id}`, hello: "어서 오게." } });
const isle = (id: string, gift: DiscoveryText["gift"]): DiscoveryText => ({ id, region: "far", name: `먼섬${id}`, tale: `이야기${id}`, text: "찾았다.", again: "또 찾았다.", gift });

export const farCatalog: Catalog = {
  ...testCatalog,
  ports: [...testCatalog.ports, port("z1", ["cotton", "wind"]), port("z2", ["sand", "amber"]), port("z3", ["amber", "cotton"]), port("z4", ["wind", "sand"]), port("z5", ["amber", "wind"]), port("z6", ["sand", "cotton"])],
  discoveries: [
    ...testCatalog.discoveries,
    isle("y1", { kind: "money", size: "l" }), isle("y2", { kind: "goods", good: "sand", size: "m" }), isle("y3", { kind: "part", part: "gun-star" }),
    ...["y4", "y5", "y6", "y7", "y8", "y9", "y10"].map((id) => isle(id, { kind: "money", size: "m" })),
  ],
  events: [
    ...testCatalog.events,
    ...["u1", "u2", "u3"].map((id): EventText => ({
      id, region: "far", kind: "horizon", pill: "고래의 노래!", text: "노래가 들린다.",
      choices: [
        { label: "듣는다", cost: { ms: "m" }, outcomes: [{ chance: 0.75, text: "섬 이야기다.", clue: true }, { chance: 0.25, text: "졸았다." }] },
        { label: "지나친다", cost: {}, pass: true, outcomes: [{ chance: 1, text: "갈 길을 간다." }] },
        { label: "항해사가 읽는다", cost: {}, role: "pilot", outcomes: [{ chance: 1, text: "섬 이야기다.", clue: true }] },
      ],
    })),
    ...["v1", "v2", "v3", "v4", "v5"].map((id): EventText => ({
      id, region: "far", kind: "drift", pill: "궤짝이 떴다!", text: "궤짝이 떠 있다.",
      choices: [
        { label: "연다", cost: { money: "s" }, outcomes: [{ chance: 0.5, text: "짐이다.", goods: { good: "any", size: "m" } }, { chance: 0.5, text: "돈이다.", money: "m" }] },
        { label: "지나친다", cost: {}, pass: true, outcomes: [{ chance: 1, text: "떠내려갔다." }] },
      ],
    })),
    ...(["shell", "twin"] as const).map((foe): EventText => ({
      id: `b-${foe}`, region: "far", kind: "ship", pill: "수상한 배다!", text: "배가 다가온다.",
      choices: [
        { label: "맞선다", cost: {}, fight: foe, outcomes: [] },
        { label: "돈을 준다", cost: { money: "m" }, outcomes: [{ chance: 1, text: "받고 떠났다." }] },
        { label: "달아난다", cost: { ms: "m" }, outcomes: [{ chance: 1, text: "멀어졌다." }] },
      ],
    })),
    {
      id: "x-land", region: "far", kind: "land", pill: "찍은 자리다!", text: "찍은 자리에 왔다.",
      choices: [
        { label: "샅샅이", cost: { ms: "s" }, outcomes: [{ chance: 0, text: "섬이다.", find: true }, { chance: 0.5, text: "짐뿐이다.", goods: { good: "any", size: "m" } }, { chance: 0.5, text: "또 짐이다.", goods: { good: "any", size: "m" } }] },
        { label: "한 바퀴", cost: {}, outcomes: [{ chance: 0, text: "섬이다.", find: true }, { chance: 0.5, text: "돈뿐이다.", money: "s" }, { chance: 0.5, text: "또 돈이다.", money: "s" }] },
        { label: "돛대에서", cost: {}, outcomes: [{ chance: 0, text: "섬이다.", find: true }, { chance: 1, text: "둘레도 비었다.", look: true }, { chance: 0, text: "가까이에 있다.", look: true, near: true }] },
      ],
    },
  ],
  jobs: [
    ...testCatalog.jobs,
    { id: "zc", region: "far", kind: "carry", ask: "날라 주게.", thanks: "고맙네." }, { id: "zg", region: "far", kind: "fetch", ask: "구해 주게.", thanks: "고맙네." }, { id: "zr", region: "far", kind: "ride", ask: "태워 주게.", thanks: "고맙네." },
    ...(["shell", "twin"] as const).map((foe): JobText => ({ id: `h-${foe}`, region: "far", kind: "hunt", foe, ask: "잡아 주게.", thanks: "고맙네." })),
  ],
  foes: [...testCatalog.foes, ...(["shell", "twin"] as const).map((id) => ({ ...testCatalog.foes[0], id, name: `적-${id}` }))],
};

const DEALS: GoodId[] = ["wax", "bell", "pearl", "mirror", "cotton", "amber", "sand", "wind"];
const ports: SeaPort[] = [
  { id: "z1", region: "far", cell: [1, 1], specials: ["cotton", "wind"], wants: ["sand", "amber", "wax"], deals: DEALS, yard: ["sail-big", "plate-iron", "gun-long"], owner: "lamp", crew: null, ships: ["trade", "war"] },
  { id: "z2", region: "far", cell: [6, 1], specials: ["sand", "amber"], wants: ["cotton", "bell", "mirror"], deals: DEALS, yard: ["hold-wide", "plate-oak", "gun-chain"], owner: "blue", crew: null, ships: ["swift", "plain"] },
  { id: "z3", region: "far", cell: [6, 4], specials: ["amber", "cotton"], wants: ["wind", "pearl", "sand"], deals: DEALS, yard: ["sail-storm", "hold-tough", "gun-swivel"], owner: "lamp", crew: null, ships: ["plain", "trade"] },
  { id: "z4", region: "far", cell: [1, 4], specials: ["wind", "sand"], wants: ["cotton", "mirror", "bell"], deals: DEALS, yard: ["sail-patch", "hold-shelf", "plate-cork"], owner: "red", crew: null, ships: ["war", "swift"] },
];
/** 섬마다의 칸과 이야기. 표시는 섬 칸과 몇 칸에만 있다. */
const isles: { id: string; cell: [number, number]; hint: Hint }[] = [
  { id: "y1", cell: [3, 0], hint: { dir: { port: "z1", side: "ne" }, dist: { port: "z1", band: 0 }, mark: "birds" } },
  { id: "y2", cell: [4, 2], hint: { dir: { port: "z3", side: "nw" }, dist: { port: "z2", band: 0 }, mark: "whirl" } },
  { id: "y3", cell: [0, 3], hint: { dir: { port: "z1", side: "sw" }, dist: { port: "z4", band: 0 }, mark: "reef" } },
  { id: "y4", cell: [7, 2], hint: { dir: { port: "z2", side: "se" }, dist: { port: "z3", band: 0 }, mark: "weed" } },
  { id: "y5", cell: [3, 5], hint: { dir: { port: "z4", side: "se" }, dist: { port: "z3", band: 1 }, mark: "mist" } },
  { id: "y6", cell: [5, 5], hint: { dir: { port: "z4", side: "se" }, dist: { port: "z3", band: 0 }, mark: "birds" } },
];
const marks: (Mark | null)[] = Array.from({ length: 48 }, (_, i) => isles.find((d) => d.cell[0] + d.cell[1] * 8 === i)?.hint.mark ?? null);

/** 등급 3으로 열두 항구가 있는 고정 상태. 먼 항구 z1~z4, 고리는 z1-z2-z3-z4, 다리는 q2-z1과 q4-z3. 안개 항구에는 먼 물건이 하나씩 붙었다. */
export function farGame(over: Partial<Game> = {}): Game {
  const base = fogGame();
  const extra: Record<string, GoodId> = { q1: "cotton", q2: "amber", q3: "sand", q4: "wind" };
  const all = [...base.sea.ports.map((p) => (p.id in extra ? { ...p, wants: [...p.wants, extra[p.id]], deals: [...p.deals, extra[p.id]] } : p)), ...ports];
  return {
    ...base, grade: 3, money: 20_000, supply: 10, far: "seen", fog: "seen",
    sea: {
      ports: all, marks,
      routes: [...base.sea.routes, ["z1", "z2"], ["z2", "z3"], ["z3", "z4"], ["z1", "z4"], ["q2", "z1"], ["q4", "z3"]],
      discoveries: [...base.sea.discoveries, ...isles.map((d) => ({ ...d, region: "far" as const }))],
    },
    market: Object.fromEntries(all.map((p) => [p.id, Object.fromEntries(p.deals.map((g) => [g, { flow: 1, steps: 0 }]))])),
    offers: Object.fromEntries(all.map((p) => [p.id, []])),
    ...over,
  };
}

/** 그 항구에 정박한 등급 3의 고정 상태. */
export const atFar = (port: string, over: Partial<Game> = {}): Game => farGame({ place: { at: "port", port, bought: {}, errandTaken: false }, ...over });
/** z1에서 z2로 가는 28분짜리 항해. 열린 사건 하나. */
export const farSea = (id: string, voyage: Partial<Voyage> = {}, over: Partial<Game> = {}): Game =>
  farGame({ place: { at: "sea", voyage: { from: "z1", to: "z2", lengthMs: 1_680_000, sailedMs: 700_000, short: false, fight: null, events: [event({ id, state: "open" })], ...voyage } }, ...over });
