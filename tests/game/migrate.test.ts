import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CATALOG } from "../../shared/content";
import { freshGame, applyAction } from "../../shared/game/act";
import { migrate } from "../../shared/game/migrate";
import { startFight } from "../../shared/game/fight";
import { rng } from "../../shared/game/rng";
import { CREW, OFF_GOODS, ROLES } from "../../shared/game/rules";
import { newGame } from "../../shared/game/sea";
import { savedStateSchema, type Game, type Job, type SavedState } from "../../shared/schema";
import { testCatalog as cat } from "../helpers/catalog";
import { MIN, atSea, event, fogGame, game } from "../helpers/game";

const job = (o: Partial<Job>): Job => ({ id: "p1-3-0", text: "c1", kind: "carry", foe: null, from: "p1", to: "p2", good: null, count: 0, cells: 3, pay: 115, gift: null, ...o });
const rich: Partial<Game> = {
  money: 987, goods: { tea: 3, salt: 1 }, supply: 4, hull: 6, grade: 2, tailwindMs: 7 * MIN, arrivals: 9, rolls: 40, revision: 41,
  parts: { ...game().parts, sail: "sail-big", owned: ["sail-plain", "hold-plain", "sail-big"] },
  market: { ...game().market, p2: { ...game().market.p2, tea: { flow: 1.12, steps: -3.5 } } },
  memo: { p1: { n: 8, sell: { tea: 99 } } }, found: ["f1", "f2"], met: ["h1"], helpers: ["A"], bonds: { p1: 3 }, fog: "no",
  jobs: [job({ id: "a" }), job({ id: "b", kind: "fetch", to: "p1", good: "oil", count: 2, cells: 0 }), job({ id: "c", kind: "ride", cells: 1 })],
  errand: job({ id: "p1-9-errand", text: "errand", kind: "errand", cells: 4, pay: 45 }),
  offers: { p1: [job({ id: "p1-9-1", gift: { kind: "money", size: "m" } })], p2: [], p3: [], p4: [] },
  log: [{ k: "voyage", from: "p1", to: "p2", events: [], n: 1, at: 5 }, { k: "part", part: "sail-big", n: 2, at: 6 }],
};

type Raw = Record<string, any>;
/** 형식 5의 일지를 4의 모양으로 되돌린다. */
const oldLog = (log: Raw[]): Raw[] => log.map((e) => {
  if (e.k !== "voyage") return e;
  const { events: [event = null, also], ...rest } = e;
  return { ...rest, event, ...(also ? { also } : {}) };
});
/** 형식 5에서 더한 것이 처음 모양인지 보고 뺀다. 남은 것은 형식 4의 저장과 같아야 한다. */
function toV4(s: Raw): Raw {
  const x: Raw = JSON.parse(JSON.stringify(s)), g = x.game;
  expect(x.version).toBe(5); expect(g).toMatchObject({ off: "no", drawn: [], glow: null, captain: { names: [] } });
  x.version = 4; delete g.off; delete g.drawn; delete g.glow; delete g.captain.names; g.log = oldLog(g.log);
  for (const p of x.captains) { expect(p.names).toEqual([]); delete p.names; }
  const off: string[] = g.sea.ports.filter((p: Raw) => p.region === "off").map((p: Raw) => p.id);
  if (off.length === 0) return x; // 지도 밖의 글이 없는 시험용 글
  expect(off).toHaveLength(2); expect(g.sea.discoveries.filter((d: Raw) => d.region === "off")).toHaveLength(4);
  g.sea.ports = g.sea.ports.filter((p: Raw) => p.region !== "off"); g.sea.discoveries = g.sea.discoveries.filter((d: Raw) => d.region !== "off");
  g.sea.routes = g.sea.routes.filter((r: string[]) => !r.some((id) => off.includes(id)));
  for (const id of off) { expect(Object.keys(g.market[id])).toHaveLength(6); expect(g.offers[id]).toEqual([]); delete g.market[id]; delete g.offers[id]; }
  const extra = g.sea.ports.filter((p: Raw) => p.region === "far").map((p: Raw) => {
    const good = p.wants.pop(); expect(p.deals.pop()).toBe(good); expect(g.market[p.id][good]).toEqual({ flow: 1, steps: 0 }); delete g.market[p.id][good];
    return good;
  });
  expect(new Set(extra)).toEqual(new Set(OFF_GOODS));
  return x;
}
/** 형식 2의 모양으로 되돌린다: 3에서 더한 칸을 모두 뺀다. */
function toV2(g: Game): Raw {
  const s = wrap(2, g), x = s.game;
  for (const p of x.sea.ports) { delete p.owner; delete p.crew; delete p.ships; }
  if (x.place.voyage?.fight) delete x.place.voyage.fight.aids;
  for (const k of ["ship", "crew", "rep", "far", "clues", "tried", "invested", "dyes", "captain", "off", "drawn", "glow"]) delete x[k];
  x.log = oldLog(x.log);
  delete x.sea.marks; delete s.tales; delete s.captains;
  return s;
}
const wrap = (version: number, game: Game): Raw =>
  JSON.parse(JSON.stringify({ version, game, codex: ["f1", "f2"], clock: { at: 9, agents: {}, titles: { A: "일" } }, notices: [{ agentId: "A", at: 3 }] }));
/** 형식 1의 모양으로 되돌린다: 2에서 더한 칸도 모두 뺀다. */
function toV1(g: Game): Raw {
  const s: Raw = { ...toV2(g), version: 1 };
  const x = s.game;
  for (const p of x.sea.ports) { delete p.region; delete p.deals; }
  for (const d of x.sea.discoveries) delete d.region;
  for (const j of [...x.jobs, ...Object.values(x.offers).flat() as Raw[], ...(x.errand ? [x.errand] : [])]) delete j.foe;
  if (x.place.voyage) delete x.place.voyage.fight;
  delete x.beaten; delete x.parts.plate; delete x.parts.gun;
  return s;
}
/** 옮긴 것에서 더한 것만 확인하고 뺀다. 남은 것은 옛것과 같아야 한다. */
function minusNew(s: SavedState): Raw {
  const x: Raw = JSON.parse(JSON.stringify(s));
  const near = new Set(s.game.sea.ports.filter((p) => p.region === "near").map((p) => p.id));
  const g = x.game;
  g.sea.ports = g.sea.ports.filter((p: Raw) => near.has(p.id));
  for (const p of g.sea.ports) {
    if (p.wants.length === 4) expect(["wax", "bell", "pearl", "mirror"]).toContain(p.wants.pop());
    for (const good of ["wax", "bell", "pearl", "mirror"]) if (g.market[p.id][good]) { expect(g.market[p.id][good]).toEqual({ flow: 1, steps: 0 }); delete g.market[p.id][good]; }
  }
  g.sea.routes = g.sea.routes.filter(([a, b]: string[]) => near.has(a) && near.has(b));
  g.sea.discoveries = g.sea.discoveries.filter((d: Raw) => d.region === "near");
  for (const id of Object.keys(g.market)) if (!near.has(id)) { delete g.market[id]; expect(g.offers[id]).toEqual([]); delete g.offers[id]; }
  expect(g.parts).toMatchObject({ plate: "plate-plain", gun: "gun-plain" });
  expect(g.parts.owned.splice(-2)).toEqual(["plate-plain", "gun-plain"]);
  expect(g.beaten).toEqual([]);
  if (g.place.voyage) expect(g.place.voyage.fight).toBeNull();
  for (const j of [...g.jobs, ...(g.errand ? [g.errand] : []), ...Object.values(g.offers).flat() as Raw[]]) expect(j.foe).toBeNull();
  return toV1(g as Game);
}

it.each([["fog", "fogSeen"], ["far", "farSeen"], ["off", "offSeen"]] as const)("%s 안내를 복원 직전에 읽거나 복원 후에 읽어도 다음 사건은 같다", (gate, type) => {
  const before = atSea({ sailedMs: 6 * MIN, events: [event({ state: "open" })] }, {
    grade: 4, fog: "seen", far: "seen", off: "seen", [gate]: "new", rolls: 40, revision: 41,
  });
  const ctx = { cat, now: 1 };
  const restore = (g: Game) => savedStateSchema.parse(migrate({ ...wrap(5, g), tales: {}, captains: [] }, cat)).game;
  const checked = applyAction(before, { type }, before.revision, ctx);
  const restored = restore(before);
  const expected = restore({ ...before, [gate]: "seen", revision: before.revision + 1 });
  const afterChoice = applyAction(expected, { type: "choose", event: 0, choice: 0 }, expected.revision, ctx);
  expect(afterChoice.place).toMatchObject({ voyage: { events: [{ state: "done", choice: 0 }] } });
  for (const g of [restore(checked), applyAction(restored, { type }, restored.revision, ctx)]) {
    expect(applyAction(g, { type }, before.revision, ctx)).toBe(g);
    expect(applyAction(g, { type }, g.revision, ctx)).toBe(g);
    expect(applyAction(g, { type: "choose", event: 0, choice: 0 }, g.revision, ctx)).toEqual(afterChoice);
  }
});

const cases: [string, Game][] = [
  ["처음 정박", game({ parts: { ...game().parts, owned: ["sail-plain", "hold-plain"] } })],
  ["의뢰 셋과 심부름을 맡은 정박", game({ ...rich, place: { at: "port", port: "p2", bought: { tea: 1 }, errandTaken: true } })],
  ["항해 중", atSea({ sailedMs: 4 * MIN, short: true, events: [event({ state: "open" })] }, rich)],
  ["사건을 고르고 도착 앞", atSea({ sailedMs: 10 * MIN, events: [event({ state: "done", choice: 0, outcome: 1, got: { paid: 25 } })] }, rich)],
];

describe("형식 1에서 지금까지", () => {
  it.each(cases)("%s: 더한 것 말고는 모든 값이 같다", (_name, g) => {
    const old = toV1(g), before = JSON.stringify(old);
    const now = savedStateSchema.parse(migrate(old, cat));
    expect(now.version).toBe(5);
    const { tales, captains, ...rest } = now;
    expect([tales, captains]).toEqual([{}, []]);
    expect({ ...rest, version: 1, game: minusNew(now).game }).toEqual(old);
    expect(JSON.stringify(old)).toBe(before); // 받은 것은 고치지 않는다
  });
  it.each(cases)("%s: 안개 해역이 붙는다", (_name, g) => {
    const { game: x } = savedStateSchema.parse(migrate(toV1(g), cat));
    expect(x.sea.ports.filter((p) => p.region === "fog")).toHaveLength(4);
    expect(x.sea.discoveries.filter((d) => d.region === "fog")).toHaveLength(6);
    for (const p of x.sea.ports) expect(Object.keys(x.market[p.id]).sort()).toEqual([...p.deals].sort());
  });
  it("여러 번 옮겨도 같은 결과다", () => {
    const once = migrate(toV1(cases[1][1]), cat);
    expect(migrate(toV1(cases[1][1]), cat)).toEqual(once);
    expect(migrate(once, cat)).toBe(once);
  });
  it("옮긴 항해는 그대로 입항하고 의뢰의 삯을 받는다", () => {
    const { game: g } = savedStateSchema.parse(migrate(toV1(cases[3][1]), cat));
    const next = applyAction(g, { type: "enter" }, g.revision, { cat, now: 1 });
    expect(next.place).toMatchObject({ at: "port", port: "p2" });
    expect(next.money).toBe(987 + 115 + 115 + 45);
  });
  it("모르는 것은 받은 그대로 돌려준다", () => {
    for (const x of [null, 3, {}, { version: 1, game: {} }, { version: 6 }]) expect(migrate(x, cat)).toBe(x);
    const broken = toV1(game()); broken.game.sea.ports = [{}];
    expect(savedStateSchema.safeParse(migrate(broken, cat)).success).toBe(false);
  });
});

const fighting: Game = (() => {
  const g = fogGame({ place: { at: "sea", voyage: { from: "q1", to: "q2", lengthMs: 18 * MIN, sailedMs: 5 * MIN, short: false, events: [event({ id: "b-red", state: "done", choice: 0 })], fight: null } }, beaten: ["raider"] });
  return g.place.at === "sea" ? { ...g, place: { at: "sea", voyage: { ...g.place.voyage, fight: startFight(g, "red", 0, rng(3)) } } } : g;
})();
const v2cases: [string, Game][] = [...cases, ["안개 항구에 정박", fogGame({ place: { at: "port", port: "q3", bought: { wax: 2 }, errandTaken: false } })], ["싸우는 중", fighting]];

describe("형식 2에서 3으로", () => {
  it.each(v2cases)("%s: 더한 것 말고는 모든 값이 같다", (_name, g) => {
    const old = toV2(g), before = JSON.stringify(old);
    const now = savedStateSchema.parse(migrate(old, cat));
    expect(now).toMatchObject({ version: 5, game: { ship: "plain", crew: [], rep: { blue: 0, lamp: 0, red: 0 }, far: "no", clues: {}, tried: [], invested: {}, dyes: { on: null, owned: [] } } });
    expect(toV2(now.game)).toEqual({ ...old, version: 2 });
    expect(JSON.stringify(old)).toBe(before);
  });
  it("항구마다 주인이, 여덟 항구에 여덟 선원이, 안개 항구에 배 둘이 정해진다", () => {
    const { game: x } = savedStateSchema.parse(migrate(toV2(fogGame()), cat));
    expect(x.sea.ports.map((p) => p.crew).sort()).toEqual(Object.keys(CREW).sort());
    expect(x.sea.ports.filter((p) => p.region === "fog" && p.owner === "red")).toHaveLength(2);
    expect(migrate(toV2(fogGame()), cat)).toEqual(migrate(toV2(fogGame()), cat));
  });
  it("모양이 어긋난 것은 받은 그대로라 깨진 파일로 남는다", () => {
    const broken = toV2(fogGame()); broken.game.sea.ports = [{}];
    expect(savedStateSchema.safeParse(migrate(broken, cat)).success).toBe(false);
  });
});

describe("항구의 사람들", () => {
  it("씨앗 300개에서 직책이 겹치지 않게 나뉘고, 배 넷을 모두 어느 항구에선가 판다", () => {
    for (let seed = 0; seed < 300; seed++) {
      const { ports } = newGame(seed, cat, []).sea;
      for (const region of ["near", "fog"] as const) {
        const here = ports.filter((p) => p.region === region);
        expect(here.map((p) => CREW[p.crew!].role).sort(), `씨앗 ${seed}`).toEqual([...ROLES].sort());
        expect(new Set(here.flatMap((p) => p.ships)).size, `씨앗 ${seed}`).toBe(region === "fog" ? 4 : 0);
      }
      expect(ports.filter((p) => p.region === "near").every((p) => p.owner !== "red")).toBe(true);
    }
  });
  it("첫 항구의 손님은 씨앗마다 다르다", () => {
    expect(new Set(Array.from({ length: 60 }, (_, i) => newGame(i, cat, []).sea.ports[0].crew)).size).toBe(8);
  });
});

it("새 게임에도 안개 해역이 있다", () => {
  const g = freshGame(3, [], { cat, now: 0 });
  expect(g.sea.ports.map((p) => p.region)).toEqual(["near", "near", "near", "near", "fog", "fog", "fog", "fog"]);
});

describe("형식 2를 쓰던 판(main 878cbe4)이 남긴 진짜 저장", () => {
  const saves = JSON.parse(readFileSync("tests/fixtures/saved-v2.json", "utf8")) as Record<string, Raw>;
  it.each(Object.entries(saves))("%s: 하나도 잃지 않고 옮겨지고 이어서 할 수 있다", (_name, old) => {
    expect(old.version).toBe(2);
    const now = toV4(savedStateSchema.parse(migrate(old, CATALOG))), was = old.game, g = now.game;
    for (const k of Object.keys(old)) if (k !== "version" && k !== "game") expect(now[k], k).toEqual(old[k]);
    for (const k of Object.keys(was)) if (!["sea", "market", "offers", "place"].includes(k)) expect(g[k], k).toEqual(was[k]);
    expect(g).toMatchObject({ place: was.place, offers: was.offers, market: was.market, ship: "plain", crew: [], far: "no", clues: {}, tried: [], invested: {}, dyes: { on: null, owned: [] } });
    for (const p of was.sea.ports as Raw[]) {
      const q: Raw = g.sea.ports.find((x: Raw) => x.id === p.id), { wants, deals, ...rest } = p;
      expect(q).toMatchObject(rest); expect(q.wants.slice(0, wants.length)).toEqual(wants); expect(q.deals.slice(0, deals.length)).toEqual(deals);
    }
    for (const d of was.sea.discoveries as Raw[]) expect(g.sea.discoveries).toContainEqual(d);
    for (const r of was.sea.routes as string[][]) expect(g.sea.routes).toContainEqual(r);
  });
});

describe("형식 3을 쓰던 판(main 66d2172)이 남긴 진짜 저장", () => {
  const read = (name: string): Raw => JSON.parse(readFileSync(`tests/fixtures/saved-v3-${name}.json`, "utf8")) as Raw;
  const open = (name: string): SavedState => savedStateSchema.parse(migrate(read(name), CATALOG));
  it.each(["near", "far", "full"])("%s: 더한 것 말고는 모든 값이 같고, 두 번 옮겨도 같다", (name) => {
    const old = read(name), before = JSON.stringify(old), once = migrate(old, CATALOG);
    expect(savedStateSchema.safeParse(once).success).toBe(true);
    const { tales, captains, game: { captain, ...game }, ...rest } = toV4(once as Raw);
    expect({ ...rest, version: 3, game }).toEqual(old);
    expect(captains).toEqual([]);
    expect(captain).toMatchObject({ n: 1, name: null, dream: null, ask: "no", changed: false, done: null, best: old.game.money, since: null });
    expect(tales).toBeDefined();
    expect(migrate(once, CATALOG)).toBe(once);
    expect(JSON.stringify(old)).toBe(before);
  });
  it("내린 사람의 사연도 세고, 안 들은 사람은 적지 않는다", () => {
    expect(open("far").tales).toEqual({ star: 4, gull: 1, boom: 2 });
    expect(open("near").tales).toEqual({});
  });
  it("싸운 적은 이긴 상대나 일지에 있으면 있음, 아니면 모름이다", () => {
    expect([open("near"), open("far"), open("full")].map((s) => s.game.captain.fought)).toEqual([null, true, true]);
    const lost = read("near"); lost.game.log = [{ k: "fight", foe: "red", end: "lose", n: 1, at: 1 }];
    expect(savedStateSchema.parse(migrate(lost, CATALOG)).game.captain.fought).toBe(true);
  });
  it("한식구는 지금 평판과 일지의 평판 줄에서 안다", () => {
    expect([open("near"), open("far")].map((s) => s.game.captain.kin)).toEqual([[], ["blue"]]);
    const past = read("far"); past.game.log.push({ k: "rep", faction: "red", to: "kin", up: true, n: 3, at: 1 }, { k: "rep", faction: "lamp", to: "warm", up: true, n: 3, at: 1 });
    expect(savedStateSchema.parse(migrate(past, CATALOG)).game.captain.kin).toEqual(["blue", "red"]);
  });
  it("넘친 일지의 단골 점수가 남는다", () => {
    expect(read("full").game.log).toHaveLength(600);
    expect(open("full").game.bonds).toEqual(read("full").game.bonds);
  });
});

describe("형식 4를 쓰던 판(main e7ce217)이 남긴 진짜 저장", () => {
  const NAMES = ["near", "far", "last", "heirs", "trip-out", "trip-land", "trip-back"];
  const read = (name: string): Raw => JSON.parse(readFileSync(`tests/fixtures/saved-v4-${name}.json`, "utf8")) as Raw;
  it.each(NAMES)("%s: 더한 것 말고는 모든 값이 같고, 두 번 옮겨도 같다", (name) => {
    const old = read(name), before = JSON.stringify(old), once = migrate(old, CATALOG) as Raw;
    expect(old.version).toBe(4);
    expect(savedStateSchema.parse(once)).toEqual(once);
    expect(toV4(once)).toEqual(old);
    // 있던 항구는 차례까지 앞에 그대로 있다
    expect(once.game.sea.ports.slice(0, old.game.sea.ports.length).map((p: Raw) => p.id)).toEqual(old.game.sea.ports.map((p: Raw) => p.id));
    expect(migrate(once, CATALOG)).toBe(once);
    expect(migrate(old, CATALOG)).toEqual(once);
    expect(JSON.stringify(old)).toBe(before);
  });
  it("일지의 사건 둘은 배열 하나가 된다", () => {
    const old = read("far"), one = { id: "w-squall", choice: 0, outcome: 0 }, two = { id: "w-calm", choice: 1, outcome: 0 };
    const line = (o: Raw) => ({ k: "voyage", from: "p1", to: "p2", n: 1, at: 1, ...o });
    old.game.log = [line({ event: one, also: two }), line({ event: one }), line({ event: null })];
    expect((migrate(old, CATALOG) as Raw).game.log.map((e: Raw) => [e.events, "event" in e, "also" in e])).toEqual([[[one, two], false, false], [[one], false, false], [[], false, false]]);
  });
  it("앞 선장이 둘이면 둘 다 이름 없이 남는다", () => {
    expect((migrate(read("heirs"), CATALOG) as Raw).captains.map((p: Raw) => p.names)).toEqual([[], []]);
  });
  it("옮긴 바다의 지도 밖은 같은 씨앗의 새 바다와 같은 방식으로 정해진다", () => {
    const old = read("heirs"), sea = (migrate(old, CATALOG) as Raw).game.sea, off = (s: Raw) => s.ports.filter((p: Raw) => p.region === "off");
    expect(off(sea)).toEqual(off(newGame(old.game.seed, CATALOG, old.codex).sea));
  });
});
