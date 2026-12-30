import { beforeAll, describe, expect, it } from "vitest";
import { CATALOG as cat } from "../../shared/content/index";
import { applyAction } from "../../shared/game/act";
import { readFileSync } from "node:fs";
import { migrate } from "../../shared/game/migrate";
import { habitOf, startFight, strike } from "../../shared/game/fight";
import { lastNeeds, lastOf, lastPays, sceneOf, startLast } from "../../shared/game/last";
import { koreanPlaceCopy, namesFor } from "../../shared/copy/place";
import { createCopy } from "../../frame/copy";
import { readBundle } from "../../shared/copy/bundle";
import { LOCALES } from "../../shared/copy/locale";
import { locales } from "../../server/generated/locales";
import { LAST_ISLE } from "../../shared/game/names";
import { rng } from "../../shared/game/rng";
import { FOES, RULES, TRIPS } from "../../shared/game/rules";
import { makeView } from "../../shared/game/view";
import { addWork, arrived } from "../../shared/game/voyage";
import { gameSchema, savedStateSchema, viewSchema, type Action, type Captain, type CrewId, type DreamId, type Fight, type FoeId, type Game, type Job, type Named, type Voyage } from "../../shared/schema";
import { atFar } from "../helpers/far";
import { MIN, captain, game, mate } from "../helpers/game";
import { atOff, offCatalog } from "../helpers/off";

const NOW = 9, L = RULES.last;
const act = (g: Game, a: Action): Game => applyAction(g, a, g.revision, { cat, now: NOW });
const EIGHT: CrewId[] = ["star", "scope", "ladle", "coin", "gull", "boom", "needle", "ledger"];
const crew = (mood = 5): Game["crew"] => EIGHT.map((id, i) => mate(id, { aboard: i < 4, sailed: 12, mood: i < 4 ? mood : 1 }));
const c = (dream: DreamId, over: Partial<Captain> = {}): Captain => captain({ ask: "seen", dream, best: 40_000, ...over });
/** 이름 셋. */
const THREE: Named[] = [{ id: "rapids", cell: [4, 0], name: "늦잠 여울" }, { id: "sandbar", cell: [7, 1], name: "연필 모래톱" }, { id: "shadow", cell: [3, 3], name: "하품 섬" }];
/** 두 걸음을 채우고 채비까지 갖춘 선장. */
const ready: Record<DreamId, (over?: Partial<Game>) => Game> = {
  trade: (over = {}) => atFar("z1", { captain: c("trade"), money: 12_000, invested: { p1: 3, q1: 3, z2: 3 }, supply: 0, goods: { salt: 2, tea: 1, wax: 1, mirror: 2, cotton: 3 }, ...over }),
  promise: (over = {}) => atFar("z1", { captain: c("promise"), crew: crew(), goods: { wax: 1, pearl: 2, bell: 1, mirror: 1 }, ...over }),
  fleet: (over = {}) => atFar("z1", { captain: c("fleet"), beaten: ["red", "redfox", "redhook", "reddrum"], parts: { ...game().parts, plate: "plate-oak", gun: "gun-long" }, ...over }),
  chart: (over = {}) => atOff("starnet", { captain: c("chart", { names: THREE }), found: ["y1", "y2", "x1", "rapids", "sandbar", "shadow"], supply: 12, ...over }),
};
const DREAMS = ["trade", "promise", "fleet"] as const;
const lacks = (g: Game): string[] => lastNeeds(g).filter((n) => n.n < n.max).map((n) => n.k);
const v = (g: Game): Voyage => { if (g.place.at !== "sea") throw new Error("바다가 아니다"); return g.place.voyage; };
const scene = (g: Game) => sceneOf(v(g), g.captain.names);
const work = (g: Game, min: number): Game => addWork(g, [{ ms: min * MIN, agents: ["a"] }]);
/** 떠나서 도착까지 한꺼번에 간다. */
const gone = (g: Game): Game => { const n = work(act(g, { type: "last" }), 200); expect(arrived(n)).toBe(true); return n; };
const same = (g: Game, ...acts: Action[]): void => { for (const a of acts) expect(act(g, a), a.type).toBe(g); };

describe("채비", () => {
  it("꿈마다 갖출 것이 정해져 있고, 다 갖추면 떠날 수 있다", () => {
    expect(lastNeeds(ready.trade())).toEqual([{ k: "near", n: 3, max: 3 }, { k: "fog", n: 3, max: 3 }, { k: "far", n: 3, max: 3 }, { k: "money", n: 6_000, max: 6_000 }]);
    expect(lastNeeds(ready.promise()).map((n) => [n.k, n.n, n.max])).toEqual([["mates", 4, 4], ["mood", 4, 4], ["wax", 1, 1], ["pearl", 1, 1], ["bell", 1, 1], ["mirror", 1, 1], ["port", 1, 1]]);
    expect(lastNeeds(ready.fleet())).toEqual([{ k: "hull", n: 10, max: 10 }, { k: "gun", n: 1, max: 1 }, { k: "plate", n: 1, max: 1 }, { k: "port", n: 1, max: 1 }]);
    for (const d of DREAMS) expect(lastOf(ready[d]())?.ok, d).toBe(true);
    expect(lastNeeds(atFar("z1"))).toEqual([]);
  });
  it.each([
    ["trade", { goods: { salt: 2, wax: 1, mirror: 2, cotton: 3 } }, ["near"]],
    ["trade", { goods: { salt: 3, wax: 2, cotton: 3 } }, ["fog"]],
    ["trade", { goods: { salt: 3, wax: 3, wind: 2 } }, ["far"]],
    ["trade", { money: RULES.dream.feast - 1 }, ["money"]],
    ["promise", { crew: crew().map((m, i) => (i === 2 ? { ...m, mood: 4 } : m)) }, ["mood"]],
    ["promise", { goods: { wax: 1, pearl: 1, bell: 1 } }, ["mirror"]],
    ["promise", { place: { at: "port", port: "q1", bought: {}, errandTaken: false } }, ["port"]],
    ["fleet", { hull: 9 }, ["hull"]],
    ["fleet", { parts: { ...game().parts, plate: "plate-oak" } }, ["gun"]],
    ["fleet", { parts: { ...game().parts, gun: "gun-long" } }, ["plate"]],
    ["fleet", { place: { at: "port", port: "p2", bought: {}, errandTaken: false } }, ["port"]],
  ] as [keyof typeof ready, Partial<Game>, string[]][])("%s: 하나가 모자라면 떠나지 못한다 %#", (dream, over, want) => {
    const g = ready[dream](over);
    expect(lacks(g)).toEqual(want); expect(lastOf(g)?.ok).toBe(false);
    expect(startLast(g, cat)).toBe(g); same(g, { type: "last" });
  });
  it("직책이 비면 첫 걸음부터 덜 찬 것이다. 채비에도 모자란다고 나온다", () => {
    const g = ready.promise({ crew: crew().map((m, i) => (i === 3 ? { ...m, aboard: false } : m)) });
    expect(lacks(g)).toEqual(["mates", "mood"]); expect(lastOf(g)).toBeNull(); same(g, { type: "last" });
  });
  it("같은 해역 물건을 팔거나 다시 사면 마지막 항해의 준비 상태가 바뀐다", () => {
    const g = ready.trade({ place: { at: "port", port: "p1", bought: {}, errandTaken: false } });
    const sold = act(g, { type: "sell", good: "salt", count: 1 });
    expect(sold.goods.salt).toBe(1);
    expect(lastOf(sold)).toMatchObject({ ok: false });
    expect(lacks(sold)).toEqual(["near"]);
    const bought = act(sold, { type: "buy", good: "salt", count: 1 });
    expect(bought.goods.salt).toBe(2);
    expect(lastOf(bought)).toMatchObject({ ok: true });
  });
  it("상단은 어느 항구에서나 떠난다", () => {
    expect(v(act(ready.trade({ place: { at: "port", port: "p3", bought: {}, errandTaken: false } }), { type: "last" }))).toMatchObject({ from: "p3", to: "p3" });
  });
  it("두 걸음을 못 채웠거나, 이뤘거나, 바다거나, 꿈이 없으면 말하지 않는다", () => {
    for (const g of [
      ready.trade({ captain: c("trade", { best: 9_000 }) }), ready.trade({ invested: { p1: 3, q1: 3 } }),
      ready.fleet({ beaten: ["red", "redfox", "redhook"] }), ready.trade({ captain: c("trade", { done: { choice: 0 } }) }),
      ready.trade({ captain: captain({ best: 40_000 }) }), act(ready.trade(), { type: "last" }),
    ]) { expect(lastOf(g)).toBeNull(); same(g, { type: "last" }); }
  });
  it("길이와 순풍과 보급은 섬 찾기와 같다", () => {
    expect(lastOf(ready.fleet())).toMatchObject({ ms: L.ms, tailwindMs: 0, supply: L.supply });
    expect(lastOf(ready.fleet({ supply: L.supply - 1, tailwindMs: 60_000 }))).toMatchObject({ ms: Math.round(L.ms / RULES.shortSpeed), tailwindMs: 60_000, ok: true });
    expect(lastOf(ready.fleet({ crew: [mate("gull")] }))?.supply).toBe(L.supply - 1);
  });
});

describe("떠나기", () => {
  it("상단은 해역마다 싼 것부터 셋과 잔치 비용을 쓴다. 남는 것은 그대로다", () => {
    const g = ready.trade({ goods: { salt: 2, tea: 4, wax: 1, mirror: 5, cotton: 1, wind: 3 } });
    expect(lastPays(g)).toEqual({ money: 6_000, goods: { salt: 2, tea: 1, wax: 1, mirror: 2, cotton: 1, wind: 2 } });
    expect(act(g, { type: "last" })).toMatchObject({ money: 6_000, goods: { tea: 3, mirror: 3, wind: 1 } });
    expect(act(g, { type: "last" }).goods).toEqual({ tea: 3, mirror: 3, wind: 1 });
  });
  it("약속은 간직하던 물건을 하나씩, 붉은 돛은 아무것도 쓰지 않는다", () => {
    expect(lastPays(ready.promise())).toEqual({ money: 0, goods: { wax: 1, pearl: 1, bell: 1, mirror: 1 } });
    expect(act(ready.promise(), { type: "last" }).goods).toEqual({ pearl: 1 });
    const g = ready.fleet({ goods: { salt: 3 } });
    expect(lastPays(g)).toEqual({ money: 0, goods: {} }); expect(act(g, { type: "last" })).toMatchObject({ goods: { salt: 3 }, money: g.money });
  });
  it("구해 오기 의뢰에 쓸 물건이 빠져도 의뢰는 남는다", () => {
    const fetch: Job = { id: "f", text: "g-lantern", kind: "fetch", foe: null, from: "q1", to: "q1", good: "mirror", count: 1, cells: 0, pay: 500, gift: null };
    const g = act(ready.promise({ jobs: [fetch] }), { type: "last" });
    expect(g.goods.mirror).toBeUndefined(); expect(g.jobs).toEqual([fetch]);
  });
  it.each(DREAMS)("%s: 떠난 항구로 돌아오는 항해고, 사건은 그 장면 하나다", (dream) => {
    const g = ready[dream]({ supply: 6, met: ["f-red"], ...(dream === "trade" ? { goods: { salt: 3, wax: 3, cotton: 3 } } : {}) }), n = act(g, { type: "last" });
    const ms = dream === "promise" ? Math.round(L.ms / (1 + TRIPS.speed[1])) : L.ms; // 약속에는 빠르기 재주의 선원이 탔다
    expect(lastOf(g)?.ms).toBe(ms);
    expect(v(n)).toEqual({ from: "z1", to: "z1", lengthMs: ms, sailedMs: 0, short: false, fight: null, last: { dream, won: false, seen: false }, events: [{ id: `last-${dream}`, atMs: Math.round(ms * L.at), state: "ahead", choice: null, outcome: null }] });
    expect(n).toMatchObject({ supply: 1, helpers: [], met: ["f-red"] }); expect(n.memo.z1.n).toBe(g.arrivals);
    expect(scene(n)).toBe("ahead"); expect(gameSchema.parse(n)).toEqual(n);
  });
  it("맡은 현상금이 있어도 상대가 나오지 않는다", () => {
    const hunt: Job = { id: "h", text: "h-twin", kind: "hunt", foe: "twin", from: "z2", to: "z1", good: null, count: 0, cells: 0, pay: 900, gift: null };
    expect(v(act(ready.fleet({ jobs: [hunt] }), { type: "last" })).events.map((e) => e.id)).toEqual(["last-fleet"]);
  });
  it("보급이 하나도 없어도 떠난다. 느리고, 모자란 만큼 사기가 내려간다", () => {
    const g = act(ready.promise({ supply: 0 }), { type: "last" });
    expect(v(g)).toMatchObject({ short: true }); expect(v(g).lengthMs).toBeGreaterThan(L.ms); expect(g.crew[0].mood).toBeLessThan(5);
  });
});

describe("상단과 약속의 장면", () => {
  it("순풍과 일한 시간이 한꺼번에 들어와 도착까지 가도 장면이 기다린다", () => {
    const g = gone(ready.trade({ tailwindMs: 20 * MIN }));
    expect([scene(g), v(g).events[0].state]).toEqual(["open", "open"]);
  });
  it("고르고, 결과를 보고, 입항하면 이룬다", () => {
    const open = gone(ready.promise()); same(open, { type: "lastSeen" }, { type: "fightSeen" });
    const result = act(open, { type: "choose", event: 0, choice: 2 });
    expect(scene(result)).toBe("result"); expect(v(result).last).toEqual({ dream: "promise", won: true, seen: false });
    same(result, { type: "enter" }, { type: "choose", event: 0, choice: 1 }, { type: "fightSeen" }, { type: "mate" });
    const seen = act(result, { type: "lastSeen" });
    expect(scene(seen)).toBe("seen"); same(seen, { type: "lastSeen" }, { type: "choose", event: 0, choice: 0 });
    const home = act(seen, { type: "enter" });
    expect(home.place).toMatchObject({ at: "port", port: "z1" });
    expect(home.captain.done).toEqual({ choice: 2 }); expect(home.arrivals).toBe(1);
    expect(home.crew.filter((m) => m.aboard).every((m) => m.sailed === 13)).toBe(true);
    expect(home.log.filter((e) => e.k === "voyage" || e.k === "dream")).toEqual([
      { k: "voyage", from: "z1", to: "z1", events: [{ id: "last-promise", choice: 2, outcome: 0 }], last: { dream: "promise", won: true }, n: 1, at: NOW },
      { k: "dream", dream: "promise", n: 1, at: NOW },
    ]);
    expect(lastOf(home)).toBeNull(); expect(gameSchema.parse(home)).toEqual(home);
  });
  it("도착 전에 골라도 되고, 다 본 뒤에 마저 간다", () => {
    let g = work(act(ready.trade({ supply: 5, goods: { salt: 3, wax: 3, cotton: 3 } }), { type: "last" }), 15);
    expect([scene(g), arrived(g)]).toEqual(["open", false]); same(g, { type: "enter" });
    g = act(act(g, { type: "choose", event: 0, choice: 1 }), { type: "lastSeen" });
    same(g, { type: "enter" });
    expect(act(work(g, 20), { type: "enter" }).captain.done).toEqual({ choice: 1 });
  });
  it("고르지 않고 입항하면 첫째를 고른 것으로 치고 결과부터 보인다", () => {
    const g = act(gone(ready.trade()), { type: "enter" });
    expect(g.place.at).toBe("sea"); expect(scene(g)).toBe("result"); expect(v(g).events[0]).toMatchObject({ state: "done", choice: 0 });
    same(g, { type: "enter" });
    expect(act(act(g, { type: "lastSeen" }), { type: "enter" }).captain.done).toEqual({ choice: 0 });
  });
  it("장면이 열리기 전에는 아무것도 받지 않는다", () => {
    same(act(ready.trade(), { type: "last" }), { type: "enter" }, { type: "choose", event: 0, choice: 0 }, { type: "lastSeen" }, { type: "fightSeen" });
  });
  it("결과를 보던 중에 저장했다 열어도 이어진다", () => {
    const g = act(gone(ready.trade()), { type: "enter" }), back = gameSchema.parse(JSON.parse(JSON.stringify(g)));
    expect(back).toEqual(g); expect(scene(act(back, { type: "lastSeen" }))).toBe("seen");
  });
  it("마지막 항해가 아니면 형편이 없다. 보통 항해에서는 lastSeen이 먹지 않는다", () => {
    const g = act(atFar("z1"), { type: "depart", to: "z2" });
    expect(scene(g)).toBeNull(); same(g, { type: "lastSeen" });
  });
});

describe("기함", () => {
  /** 기함과 맞서는 중. 다음 수에 end가 되게 형편을 맞춘다. */
  const versus = (end: "win" | "lose" | "part" | null): Game => {
    const g = act(gone(ready.fleet({ goods: { salt: 6 } })), { type: "choose", event: 0, choice: 0 }), x = v(g), f = x.fight!;
    const set: Partial<Fight> = end === "win" ? { them: { hull: 1, sail: 4, crew: 9 }, turn: 4 } : end === "lose" ? { me: { hull: 1, sail: 4, crew: 4 }, turn: 2 } : end === "part" ? { turn: 7 } : {};
    return { ...g, place: { at: "sea", voyage: { ...x, fight: { ...f, next: "iron", shown: "iron", ...set } } } };
  };
  it("맞서면 싸움이 열린다. 고르지 않고 입항해도 싸움이다", () => {
    const g = versus(null);
    expect(v(g).fight).toMatchObject({ foe: "redflag", end: null }); expect(scene(g)).toBe("open");
    same(g, { type: "enter" }, { type: "lastSeen" }, { type: "fightSeen" }, { type: "choose", event: 0, choice: 0 });
    const entered = act(gone(ready.fleet()), { type: "enter" });
    expect(entered.place.at).toBe("sea"); expect(v(entered).fight?.foe).toBe("redflag");
  });
  it("이기면 결과를 보고 들어와 이룬다. 몇 수였는지 남는다", () => {
    const won = act(versus("win"), { type: "fight", move: "iron" });
    expect(v(won).last).toEqual({ dream: "fleet", won: true, seen: false, turns: 5 });
    expect(scene(won)).toBe("open"); same(won, { type: "enter" }, { type: "lastSeen" }); // 전투의 결과부터 본다
    const result = act(won, { type: "fightSeen" });
    expect(scene(result)).toBe("result"); same(result, { type: "enter" });
    const home = act(act(result, { type: "lastSeen" }), { type: "enter" });
    expect(home.captain.done).toEqual({ choice: 0, turns: 5 });
    expect(home.log.find((e) => e.k === "voyage")).toMatchObject({ events: [], last: { dream: "fleet", won: true } });
    expect(home.beaten).toContain("redflag"); expect(home.parts.owned).not.toContain("gun-red");
  });
  it("부선장에게 맡겨 이기면 그것도 남는다. 맡겨서 지면 남지 않는다", () => {
    const wins: Game[] = [], loses: Game[] = [], open = versus(null), x = v(open);
    // 이기는 판과 지는 판이 다 나오게 상한 기함과 붙인다. 온전한 기함과의 승률은 균형 시험이 본다.
    const hurt: Game = { ...open, place: { at: "sea", voyage: { ...x, fight: { ...x.fight!, them: { hull: 5, sail: 4, crew: 9 } } } } };
    for (let seed = 0; seed < 60; seed++) { const g = act({ ...hurt, seed }, { type: "mate" }); (v(g).last?.won ? wins : loses).push(g); }
    expect(wins.length).toBeGreaterThan(0); expect(loses.length).toBeGreaterThan(0);
    for (const g of wins) expect(v(g).last).toEqual({ dream: "fleet", won: true, seen: false, turns: v(g).fight?.turn, mate: true });
    for (const g of loses) expect(v(g).last).toEqual({ dream: "fleet", won: false, seen: false });
    expect(act(act(act(wins[0], { type: "fightSeen" }), { type: "lastSeen" }), { type: "enter" }).captain.done).toMatchObject({ mate: true });
  });
  it.each(["lose", "part"] as const)("%s: 이룬 것이 아니고 바로 들어간다. 채비를 갖추면 다시 떠난다", (end) => {
    const over = act(versus(end), { type: "fight", move: "dodge" });
    expect(v(over).fight?.end).toBe(end);
    const seen = act(over, { type: "fightSeen" });
    expect(scene(seen)).toBe("seen");
    const home = act(seen, { type: "enter" });
    expect(home.place.at).toBe("port"); expect(home.captain.done).toBeNull();
    expect(home.log.filter((e) => e.k === "dream")).toEqual([]); expect(home.log.find((e) => e.k === "voyage")).toMatchObject({ last: { dream: "fleet", won: false } });
    if (end === "lose") { expect(home.hull).toBe(1); expect(home.goods.salt).toBe(4); expect(lastOf(home)?.ok).toBe(false); }
    const again = act({ ...home, hull: 10, tailwindMs: 0 }, { type: "last" });
    expect(scene(again)).toBe("ahead");
  });
});

describe("상대의 버릇", () => {
  it("기함은 세 수마다 다음 버릇으로 바뀌고, 마지막 버릇에 머문다", () => {
    const { phases = [] } = FOES.redflag;
    expect(phases).toHaveLength(3);
    expect(Array.from({ length: 12 }, (_, turn) => phases.findIndex((p) => p.w === habitOf("redflag", turn).w))).toEqual([0, 0, 0, 1, 1, 1, 2, 2, 2, 2, 2, 2]);
  });
  it("다른 상대는 몇 수째든 제 버릇 그대로다", () => {
    for (const foe of (Object.keys(FOES) as FoeId[]).filter((id) => id !== "redflag")) for (const turn of [0, 3, 7]) expect(habitOf(foe, turn)).toEqual({ w: FOES[foe].w, feint: FOES[foe].feint });
  });
  it("셋째 수를 마친 뒤의 다음 행동은 둘째 버릇에서, 여섯째 뒤는 셋째 버릇에서 나온다", () => {
    const kit = { ship: "plain", parts: game().parts } as const;
    const nexts = (turn: number, range: 1 | 2): Set<string> => new Set(Array.from({ length: 400 }, (_, i) => {
      const f: Fight = { ...startFight(game(), "redflag", 0, rng(i)), turn, range, next: "iron", shown: "iron", them: { hull: 9, sail: 4, crew: 9 } };
      return strike(f, "dodge", kit, rng(i + 1)).next;
    }));
    expect(nexts(1, 2)).toEqual(new Set(["heavy", "iron", "brace", "chain"]));
    expect(nexts(2, 2)).toEqual(new Set(["board", "grape", "iron"]));
    expect(nexts(5, 1)).toEqual(new Set(["heavy", "iron", "close"]));
  });
  it("속임수도 그때의 버릇을 따른다", () => {
    const kit = { ship: "plain", parts: game().parts } as const;
    const base: Fight = { ...startFight(game(), "redflag", 0, rng(1)), next: "iron", shown: "iron" };
    const after = (turn: number) => { let fake = 0, heavy = 0; for (let i = 0; i < 400; i++) { const n = strike({ ...base, turn }, "dodge", kit, rng(i)); if (n.next === "heavy") { heavy++; if (n.shown === "brace") fake++; } } return [heavy > 0, fake > 0]; };
    expect(after(0)).toEqual([true, true]); expect(after(6)).toEqual([true, false]);
  });
});

describe("지도의 끝", () => {
  const O = RULES.offLast, at = (port: string): Partial<Game> => ({ place: { at: "port", port, bought: {}, errandTaken: false } });
  const choose = (choice: number): Action => ({ type: "choose", event: 0, choice }), name = (text: string): Action => ({ type: "name", at: LAST_ISLE, name: text });
  const isle = (g: Game) => g.captain.names.find((x) => x.id === LAST_ISLE);
  const view = (g: Game) => makeView(g, { cat: offCatalog, blowing: true, codex: [], notices: [], problem: null });
  /** 형편 다섯. 모두 도착까지 간 배다(ahead만 막 떠났다). */
  const STAGES = ["ahead", "open", "name", "result", "seen"] as const;
  let open: Game, naming: Game, result: Game, seen: Game, all: Record<(typeof STAGES)[number], Game>;
  beforeAll(() => {
    open = gone(ready.chart()); naming = act(open, choose(1)); result = act(naming, name("단짝 끝섬")); seen = act(result, { type: "lastSeen" });
    all = { ahead: act(ready.chart(), { type: "last" }), open, name: naming, result, seen };
  });

  it("선체와 지도 밖의 항구와 보급이 모두 차야 떠난다", () => {
    expect(lastNeeds(ready.chart())).toEqual([{ k: "hull", n: 10, max: 10 }, { k: "offPort", n: 1, max: 1 }, { k: "supply", n: 12, max: 12 }]);
    expect(lastOf(ready.chart())).toMatchObject({ ms: O.ms, supply: O.supply, pays: { money: 0, goods: {} }, ok: true });
    for (const [over, want] of [[{ hull: 9 }, "hull"], [at("z1"), "offPort"], [{ supply: 11 }, "supply"]] as [Partial<Game>, string][]) {
      const g = ready.chart(over); expect(lacks(g)).toEqual([want]); expect(lastOf(g)?.ok).toBe(false); expect(startLast(g, cat)).toBe(g); same(g, { type: "last" });
    }
    expect(lastOf(ready.chart(at("dewfall")))?.ok).toBe(true); expect(lastNeeds(ready.chart({ supply: 30 }))[2]).toEqual({ k: "supply", n: 12, max: 12 });
  });
  it("항해사가 있으면 보급이 하나 덜 든다", () => {
    const g = ready.chart({ crew: [mate("gull")], supply: 11 });
    expect(lastNeeds(g)[2]).toEqual({ k: "supply", n: 11, max: 11 }); expect(lastOf(g)).toMatchObject({ supply: 11, ok: true });
    expect(act(g, { type: "last" }).supply).toBe(0); same({ ...g, supply: 10 }, { type: "last" });
  });
  it("두 걸음을 못 채웠으면 말하지 않는다. 마지막 섬의 이름은 걸음에 들지 않는다", () => {
    for (const g of [ready.chart({ found: ["y1", "y2", "rapids", "sandbar", "shadow"] }), ready.chart({ captain: c("chart", { names: THREE.slice(1) }) }), ready.chart({ captain: c("chart", { names: [...THREE.slice(1), { id: LAST_ISLE, cell: null, name: "샛별 끝섬" }] }) })]) { expect(lastOf(g)).toBeNull(); same(g, { type: "last" }); }
  });
  it("40분을 가는 항해고, 사건은 그 장면 하나다. 쓰는 것은 보급뿐이다", () => {
    const g = ready.chart({ supply: 14, goods: { dew: 2 } }), n = act(g, { type: "last" });
    expect(v(n)).toEqual({ from: "starnet", to: "starnet", lengthMs: O.ms, sailedMs: 0, short: false, fight: null, last: { dream: "chart", won: false, seen: false }, events: [{ id: "last-chart", atMs: O.ms / 2, state: "ahead", choice: null, outcome: null }] });
    expect(n).toMatchObject({ supply: 2, goods: { dew: 2 }, money: g.money, hull: 10 });
  });
  it("고르고, 이름을 짓고, 결과를 보고, 들어간다. 형편마다 그 차례의 것만 받는다", () => {
    expect(Object.entries(all).map(([k, g]) => [k, scene(g)])).toEqual(STAGES.map((k) => [k, k]));
    same(all.ahead, { type: "enter" }, choose(0), name("단짝 끝섬"), { type: "lastSeen" });
    same(open, name("단짝 끝섬"), { type: "lastSeen" });
    same(naming, choose(0), { type: "lastSeen" }, { type: "fightSeen" });
    same(result, choose(0)); same(seen, choose(0), { type: "lastSeen" });
    // 결과를 보는 동안에도, 다 본 뒤에도 이름은 고친다. 형편은 그대로다
    for (const g of [result, seen]) { const n = act(g, name("샛별 끝섬")); expect(isle(n)?.name).toBe("샛별 끝섬"); expect(scene(n)).toBe(scene(g)); }
  });
  it("손대지 않고 입항하기만 눌러도 첫째를 고르고, 첫 후보를 적고, 결과를 지나 들어간다", () => {
    let g = act(open, { type: "enter" }); expect([scene(g), v(g).events[0].choice]).toEqual(["name", 0]);
    const shown = view(g);
    const first = namesFor(shown, shown.naming.find((e) => e.at === LAST_ISLE)!, koreanPlaceCopy(cat))[0];
    expect(first).toBe("은하수 끝섬");
    const next = act(g, { type: "enter" });
    expect([next.revision - g.revision, next.rolls - g.rolls]).toEqual([1, 1]);
    expect([scene(next), isle(next)]).toEqual(["result", { id: LAST_ISLE, cell: null, name: first }]);
    g = act(next, { type: "enter" }); expect([scene(g), g.place.at]).toEqual(["seen", "sea"]);
    expect(g.captain.names).toEqual(next.captain.names);
    g = act(g, { type: "enter" }); expect(g.place).toMatchObject({ at: "port", port: "starnet" }); expect(g.captain.done).toEqual({ choice: 0 });
  });
  it("입항에 실은 이름은 도착한 명명 장면에서만 한 번 받는다", () => {
    const a = { type: "enter", lastName: "첫 항구" } as const;
    const later = { ...naming, place: { at: "sea" as const, voyage: { ...v(naming), sailedMs: v(naming).lengthMs - 1 } } };
    const fight = { ...naming, place: { at: "sea" as const, voyage: { ...v(naming), fight: startFight(naming, "redflag", 0, rng(2)) } } };
    const invalidChoice = { ...naming, place: { at: "sea" as const, voyage: { ...v(naming), events: v(naming).events.map((e) => ({ ...e, choice: 3 })) } } };
    for (const g of [open, result, seen, later, fight, invalidChoice, ready.chart(), gone(ready.trade())]) same(g, a);
    expect(applyAction(naming, a, naming.revision - 1, { cat, now: NOW })).toBe(naming);
    same(naming, { type: "enter", lastName: "" }, { type: "enter", lastName: "123456789" }, { type: "enter", lastName: `x${"\u0301".repeat(32)}` });
    same(naming, { type: "enter", lastName: ` ${THREE[0].name.normalize("NFD")} ` });
    const after = act(naming, a);
    expect(isle(after)?.name).toBe(a.lastName);
    expect(applyAction(after, a, naming.revision, { cat, now: NOW })).toBe(after);
    same(after, a);
  });
  it("이미 붙인 섬 이름과 옛 저장의 선장 이름을 입항으로 바꾸지 않는다", () => {
    const raw = JSON.parse(readFileSync("tests/fixtures/saved-v4-heirs.json", "utf8"));
    const before = raw.captains.map(({ n, name }: { n: number; name: string | null }) => ({ n, name }));
    const { captains: past } = savedStateSchema.parse(migrate(raw, cat));
    const next = applyAction(result, { type: "enter" }, result.revision, { cat, now: NOW, past });
    expect(isle(next)?.name).toBe("단짝 끝섬");
    expect(next.captain.names).toEqual(result.captain.names);
    expect(past.map(({ n, name }) => ({ n, name }))).toEqual(before);
  });
  it("다섯 언어의 승인 후보로 마지막 섬에 입항해도 새 이름 외의 저장 결과는 같다", () => {
    const legacy = act(act(act(naming, { type: "enter" }), { type: "lastSeen" }), { type: "enter" });
    const shown = view(naming);
    const entry = shown.naming.find(({ at }) => at === LAST_ISLE)!;
    for (const locale of LOCALES) {
      const copy = createCopy(readBundle(locales[locale], locale));
      const [lastName] = namesFor(shown, entry, copy);
      const named = act(naming, { type: "enter", lastName });
      expect(isle(named)?.name, locale).toBe(lastName);
      expect(scene(named), locale).toBe("result");
      const game = act(act(named, { type: "lastSeen" }), { type: "enter" });
      const saved = savedStateSchema.parse({ version: 5, game, codex: [], tales: {}, captains: [], clock: { at: 0, agents: {}, titles: {} }, notices: [] });
      expect(saved.game.captain.names.filter(({ id }) => id !== LAST_ISLE), locale).toEqual(THREE);
      expect({ ...saved.game, captain: { ...saved.game.captain, names: legacy.captain.names } }, locale).toEqual(legacy);
    }
  });
  it("다 봤다고 적혀 있어도 이름이 없으면 들어가지 않는다", () => {
    const g: Game = { ...seen, captain: { ...seen.captain, names: THREE } };
    expect(scene(g)).toBe("name"); same(g, { type: "lastSeen" });
    const n = act(g, { type: "enter" }); expect(n.place.at).toBe("sea"); expect(isle(n)).toBeDefined(); expect(act(n, { type: "enter" }).place.at).toBe("port");
  });
  it("닿기 전에도 고르고 이름을 짓고 결과를 본다. 들어가는 것만 도착한 뒤다", () => {
    let g = work(all.ahead, 25); expect([scene(g), arrived(g)]).toEqual(["open", false]); same(g, { type: "enter" });
    g = act(g, choose(2)); same(g, { type: "enter" }); g = act(g, name("먼길 끝섬")); same(g, { type: "enter" }); g = act(g, { type: "lastSeen" }); same(g, { type: "enter" });
    expect(act(work(g, 30), { type: "enter" }).captain.done).toEqual({ choice: 2 });
  });
  it("들어가면 이룬다. 일지에 한 줄이고, 그 뒤에도 섬의 이름을 고친다", () => {
    const home = act(seen, { type: "enter" });
    expect(home.captain.done).toEqual({ choice: 1 }); expect(lastOf(home)).toBeNull();
    expect(home.log.filter((e) => e.k === "voyage" || e.k === "dream")).toEqual([
      { k: "voyage", from: "starnet", to: "starnet", events: [{ id: "last-chart", choice: 1, outcome: 0 }], last: { dream: "chart", won: true }, n: 1, at: NOW },
      { k: "dream", dream: "chart", n: 1, at: NOW },
    ]);
    const n = act(home, name("새벽 끝섬")); expect(isle(n)?.name).toBe("새벽 끝섬"); expect(n.captain.done).toEqual({ choice: 1 }); expect(n.log.filter((e) => e.k === "name")).toHaveLength(1);
  });
  it.each(STAGES)("%s: 저장했다 열어도, 화면에 보낸 자료도 그대로다", (k) => {
    const saved = { version: 5, game: all[k], codex: [], tales: {}, captains: [], clock: { at: 0, agents: {}, titles: {} }, notices: [] };
    expect(savedStateSchema.parse(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
    const x = view(all[k]); expect(x.sea?.last).toEqual({ dream: "chart", scene: k }); expect(viewSchema.parse(JSON.parse(JSON.stringify(x)))).toEqual(x);
  });
  it("보급이 모자란 채비도 화면에 그대로 간다", () => {
    const x = view(ready.chart({ supply: 5 })); expect(x.port?.last).toMatchObject({ ok: false, supply: 12, needs: [{ k: "hull" }, { k: "offPort" }, { k: "supply", n: 5, max: 12 }] });
    expect(viewSchema.parse(JSON.parse(JSON.stringify(x)))).toEqual(x);
  });
  it("다른 꿈에는 이름 짓기가 끼지 않는다", () => expect(scene(act(gone(ready.promise()), choose(0)))).toBe("result"));
});
