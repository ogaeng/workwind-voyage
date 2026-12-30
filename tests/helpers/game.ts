import type { Choice } from "../../shared/content/types";
import { choiceNotes } from "../../shared/game/events";
import type { Captain, Game, GoodId, Mate, Region, Voyage, VoyageEvent } from "../../shared/schema";
import { T } from "../../shared/text";

const GOOD_IDS: GoodId[] = ["salt", "fish", "rope", "glass", "tea", "oil"];
const FOG: GoodId[] = ["wax", "bell", "pearl", "mirror"];

/** 이름도 꿈도 없는 첫 선장. */
export const captain = (over: Partial<Captain> = {}): Captain =>
  ({ n: 1, name: null, dream: null, ask: "no", changed: false, done: null, best: 120, since: null, fought: false, kin: [], names: [], ...over });

/** p1에 정박한 고정 상태. 뱃길: p1-p2, p2-p3, p3-p4, p1-p4, p2-p4. 모든 시세의 flow는 1, steps는 0이다. */
export function game(over: Partial<Game> = {}): Game {
  const market: Game["market"] = {};
  for (const p of ["p1", "p2", "p3", "p4"]) {
    market[p] = Object.fromEntries(GOOD_IDS.map((g) => [g, { flow: 1, steps: 0 }]));
  }
  return {
    seed: 7, rolls: 0, revision: 0,
    sea: {
      ports: [
        { id: "p1", region: "near", cell: [1, 1], specials: ["salt", "fish"], wants: ["tea", "oil", "rope"], deals: [...GOOD_IDS], yard: ["sail-patch", "sail-big", "hold-shelf"], owner: "blue", crew: "star", ships: [] },
        { id: "p2", region: "near", cell: [3, 2], specials: ["glass", "salt"], wants: ["fish", "tea", "oil"], deals: [...GOOD_IDS], yard: ["sail-storm", "hold-wide", "hold-tough"], owner: "lamp", crew: "scope", ships: [] },
        { id: "p3", region: "near", cell: [5, 4], specials: ["rope", "oil"], wants: ["salt", "glass", "fish"], deals: [...GOOD_IDS], yard: ["sail-patch", "hold-shelf", "hold-wide"], owner: "blue", crew: "ladle", ships: [] },
        { id: "p4", region: "near", cell: [6, 1], specials: ["tea", "fish"], wants: ["salt", "glass", "rope"], deals: [...GOOD_IDS], yard: ["sail-big", "sail-storm", "hold-tough"], owner: "lamp", crew: "coin", ships: [] },
      ],
      routes: [["p1", "p2"], ["p2", "p3"], ["p3", "p4"], ["p1", "p4"], ["p2", "p4"]],
      discoveries: [{ id: "f1", region: "near", cell: [0, 5] }, { id: "f2", region: "near", cell: [2, 4] }, { id: "f3", region: "near", cell: [7, 0] }, { id: "f4", region: "near", cell: [4, 0] }],
      marks: [],
    },
    place: { at: "port", port: "p1", bought: {}, errandTaken: false },
    money: 120, goods: {}, supply: 2, hull: 10, grade: 1, ship: "plain", crew: [], rep: { blue: 0, lamp: 0, red: 0 },
    parts: { sail: "sail-plain", hold: "hold-plain", plate: "plate-plain", gun: "gun-plain", owned: ["sail-plain", "hold-plain", "plate-plain", "gun-plain"] },
    tailwindMs: 0, arrivals: 0, market, memo: {}, rumors: [],
    offers: { p1: [], p2: [], p3: [], p4: [] }, jobs: [], errand: null,
    found: [], beaten: [], met: [], helpers: [], log: [], fog: "no", far: "no", off: "no", drawn: [], glow: null, clues: {}, tried: [], invested: {}, dyes: { on: null, owned: [] },
    captain: captain(),
    ...over,
  };
}

export const event = (over: Partial<VoyageEvent> = {}): VoyageEvent =>
  ({ id: "h1", atMs: 300_000, state: "ahead", choice: null, outcome: null, ...over });

/** p1에서 p2로 가는 10분짜리 항해. */
export function atSea(voyage: Partial<Voyage> = {}, over: Partial<Game> = {}): Game {
  return game({
    place: { at: "sea", voyage: { from: "p1", to: "p2", lengthMs: 600_000, sailedMs: 0, short: false, fight: null, events: [event()], ...voyage } },
    ...over,
  });
}

/** 정해 둔 난수를 차례로 낸다. 끝나면 마지막 것을 되풀이한다. */
export function seq(...n: number[]): () => number {
  let i = 0;
  return () => n[Math.min(i++, n.length - 1)];
}

export const MIN = 60_000;

/** 등급 2로 여덟 항구가 있는 고정 상태. 안개 항구 q1~q4, 다리는 p2-q1과 p4-q3, 고리는 q1-q2-q3-q4. */
export function fogGame(over: Partial<Game> = {}): Game {
  const base = game();
  const near = base.sea.ports.map((p, i) => ({ ...p, wants: [...p.wants, FOG[i]], deals: [...p.deals, FOG[i]] }));
  const fog: Game["sea"]["ports"] = [
    { id: "q1", region: "fog", cell: [1, 1], specials: ["wax", "bell"], wants: ["pearl", "mirror", "salt"], deals: ["wax", "bell", "pearl", "mirror", "salt", "fish", "rope", "tea"], yard: ["plate-oak", "plate-iron", "gun-long"], owner: "red", crew: "gull", ships: ["trade", "swift"] },
    { id: "q2", region: "fog", cell: [4, 1], specials: ["pearl", "mirror"], wants: ["wax", "bell", "oil"], deals: ["pearl", "mirror", "wax", "bell", "oil", "glass", "tea", "salt"], yard: ["plate-cork", "gun-chain", "gun-swivel"], owner: "lamp", crew: "boom", ships: ["swift", "war"] },
    { id: "q3", region: "fog", cell: [5, 4], specials: ["bell", "pearl"], wants: ["wax", "tea", "glass"], deals: ["bell", "pearl", "wax", "tea", "glass", "fish", "rope", "oil"], yard: ["plate-oak", "gun-long", "gun-swivel"], owner: "blue", crew: "needle", ships: ["war", "plain"] },
    { id: "q4", region: "fog", cell: [2, 4], specials: ["mirror", "wax"], wants: ["pearl", "rope", "fish"], deals: ["mirror", "wax", "pearl", "rope", "fish", "salt", "tea", "oil"], yard: ["plate-iron", "plate-cork", "gun-chain"], owner: "red", crew: "ledger", ships: ["plain", "trade"] },
  ];
  const ports = [...near, ...fog];
  return {
    ...base, grade: 2, money: 5_000, supply: 5,
    sea: {
      ...base.sea,
      ports,
      routes: [...base.sea.routes, ["q1", "q2"], ["q2", "q3"], ["q3", "q4"], ["q1", "q4"], ["p2", "q1"], ["p4", "q3"]],
      discoveries: [...base.sea.discoveries, ...["x1", "x2", "x3", "x4", "x5", "x6"].map((id, i) => ({ id, region: "fog" as const, cell: [i, 5] as [number, number] }))],
    },
    market: Object.fromEntries(ports.map((p) => [p.id, Object.fromEntries(p.deals.map((g) => [g, { flow: 1, steps: 0 }]))])),
    offers: Object.fromEntries(ports.map((p) => [p.id, []])),
    ...over,
  };
}

/** 탄 선원 하나. */
export const mate = (id: Mate["id"], over: Partial<Mate> = {}): Mate => ({ id, aboard: true, mood: 3, sailed: 0, tale: 0, ...over });

/** 선택지에 붙는 조건의 글만. */
export const choiceTags = (c: Choice, region: Region = "near", more = true, spots = true): string[] => choiceNotes(T.tag, c, region, more, spots).map((n) => n.text);
