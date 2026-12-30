import { describe, expect, it } from "vitest";
import { CATALOG as cat } from "../../shared/content/index";
import { applyAction, freshGame } from "../../shared/game/act";
import { rng } from "../../shared/game/rng";
import { FOES, RULES } from "../../shared/game/rules";
import { reach } from "../../shared/game/sea";
import { makeView } from "../../shared/game/view";
import { dropWanted, isWanted, postWanted, wantedHere } from "../../shared/game/wanted";
import type { Action, Captain, Fight, FoeId, Game, Job, Voyage } from "../../shared/schema";
import { atFar } from "../helpers/far";
import { MIN, captain, event, fogGame } from "../helpers/game";
import { atOff } from "../helpers/off";

const NOW = 9;
const act = (g: Game, a: Action): Game => applyAction(g, a, g.revision, { cat, now: NOW });
const fleet = (over: Partial<Captain> = {}): Captain => captain({ ask: "seen", dream: "fleet", ...over });
const job = (over: Partial<Job> = {}): Job => ({ id: "q1-9-0", text: "c-candle", kind: "carry", foe: null, from: "q1", to: "q2", good: null, count: 0, cells: 1, pay: 50, gift: null, ...over });
const hunt = (foe: FoeId, over: Partial<Job> = {}): Job => job({ id: `q1-9-${foe}`, text: `h-${foe}`, kind: "hunt", foe, cells: 0, pay: FOES[foe].bounty, ...over });
/** 붉은 돛을 한 번 이긴, 붉은 돛의 꿈을 좇는 선장이 안개 항구에 있다. */
const dock = (over: Partial<Game> = {}, c: Partial<Captain> = {}): Game =>
  fogGame({ place: { at: "port", port: "q1", bought: {}, errandTaken: false }, arrivals: 9, beaten: ["red"], captain: fleet(c), ...over });
const at = (g: Game, port: string, offers: Job[]): Game => ({ ...g, offers: { ...g.offers, [port]: offers } });
const post = (g: Game): Game => postWanted(g, cat, rng(3));
const wantedOn = (g: Game, port = "q1"): FoeId[] => (g.offers[port] ?? []).flatMap((j) => (isWanted(j.foe) && j.foe !== null ? [j.foe] : []));
const sailing = (from: string, to: string, over: Partial<Game> = {}, v: Partial<Voyage> = {}): Game =>
  dock({ place: { at: "sea", voyage: { from, to, lengthMs: 9 * MIN, sailedMs: 9 * MIN, short: false, fight: null, events: [event({ id: "f-ghostnet", state: "passed" })], ...v } }, ...over });
const fight = (foe: FoeId, over: Partial<Fight> = {}): Fight =>
  ({ foe, event: 0, me: { hull: 10, sail: 4, crew: 4 }, them: { hull: 1, sail: 3, crew: 6 }, range: 1, wind: 0, turn: 0, mends: 2, aids: [], mine: null, last: null, next: "iron", shown: "iron", hits: null, end: null, ...over });

describe("누구의 수배인가", () => {
  it("선장 셋만이다", () => {
    expect((Object.keys(FOES) as FoeId[]).filter(isWanted)).toEqual(["redfox", "redhook", "reddrum"]);
    expect(isWanted(null)).toBe(false);
  });
  it("그 해역에서 아직 못 이긴 첫째다", () => {
    expect(wantedHere(dock())).toBe("redfox");
    expect(wantedHere(dock({ beaten: ["red", "redfox"] }))).toBe("redhook");
    expect(wantedHere(dock({ beaten: ["red", "redfox", "redhook"] }))).toBeNull();
    const far = atFar("z1", { captain: fleet(), beaten: ["red"] });
    expect(wantedHere(far)).toBe("reddrum");
    expect(wantedHere({ ...far, beaten: ["red", "reddrum"] })).toBeNull();
  });
  it("하나라도 어긋나면 없다: 꿈, 첫 걸음, 이룬 뒤, 맡은 현상금, 바다, 가까운 바다", () => {
    for (const g of [
      dock({}, { dream: null }), dock({}, { dream: "trade" }), dock({ beaten: ["raider"] }), dock({}, { done: { choice: 0 } }),
      dock({ jobs: [hunt("raider")] }), dock({ jobs: [hunt("redfox")] }), sailing("q1", "q2"),
      dock({ place: { at: "port", port: "p1", bought: {}, errandTaken: false } }),
    ]) { expect(wantedHere(g)).toBeNull(); expect(post(g)).toBe(g); }
  });
  it("지도 밖의 항구에는 수배가 없다", () => {
    const g = atOff("starnet", { captain: fleet(), beaten: ["red"] });
    expect(wantedHere(g)).toBeNull(); expect(post(g)).toBe(g); expect(wantedHere({ ...g, place: { at: "port", port: "z1", bought: {}, errandTaken: false } })).toBe("reddrum");
  });
});

describe("부두에 붙이기", () => {
  it("빈자리에 붙는다. 꼴은 현상금과 같다", () => {
    const g = post(at(dock(), "q1", [job()])), [first, wanted] = g.offers.q1;
    expect(first).toEqual(job());
    expect(wanted).toMatchObject({ text: "h-redfox", kind: "hunt", foe: "redfox", from: "q1", good: null, count: 0, cells: 0, pay: FOES.redfox.bounty, gift: null });
    expect(["q2", "q3", "q4"]).toContain(wanted.to);
    expect(wanted.id).not.toBe(first.id);
  });
  it("보통 현상금이 붙어 있으면 그 자리를 바꾼다", () => {
    const g = post(at(dock(), "q1", [job(), hunt("ghost", { id: "q1-9-1" })]));
    expect(g.offers.q1.map((j) => j.foe)).toEqual([null, "redfox"]);
    expect(g.offers.q1[0]).toEqual(job());
    expect(post(at(dock(), "q1", [hunt("ghost", { id: "q1-9-1" }), job()])).offers.q1.map((j) => j.foe)).toEqual(["redfox", null]);
  });
  it("글 둘이 차 있으면 가장 오래된 것을 바꾼다", () => {
    const old = job({ id: "q1-4-1", text: "c-fogjar" }), young = job({ id: "q1-9-0" });
    for (const offers of [[old, young], [young, old]]) {
      const now = post(at(dock(), "q1", offers)).offers.q1;
      expect(now).toHaveLength(2); expect(now).toContainEqual(young); expect(now.map((j) => j.foe)).toContain("redfox");
    }
  });
  it("이미 그 수배가 있으면 그대로다", () => {
    const g = at(dock(), "q1", [job(), hunt("redfox")]);
    expect(post(g)).toBe(g);
  });
  it("그만둔 일반 의뢰의 번호로 수배를 맡지 않는다", () => {
    const busy = at(dock({ jobs: [hunt("raider", { id: "h" })] }), "q1", [job()]);
    const taken = act(busy, { type: "accept", job: job().id });
    const left = act(taken, { type: "abandon", job: job().id });
    const posted = act(left, { type: "abandon", job: "h" });
    const wanted = posted.offers.q1.find(j => isWanted(j.foe))!;
    expect(wanted.id).not.toBe(job().id);
    expect(act(posted, { type: "accept", job: job().id })).toBe(posted);
    expect(act(posted, { type: "accept", job: wanted.id }).jobs[0].foe).toBe("redfox");
  });
  it("id는 맡은 의뢰와도 겹치지 않는다", () => {
    const g = post(at(dock({ jobs: [job({ id: "q1-9-1" })] }), "q1", [job({ id: "q1-9-0" })]));
    expect(new Set([...g.offers.q1, ...g.jobs].map((j) => j.id)).size).toBe(3);
  });
  it("입항하면 붙고, 시세와 소문은 붙지 않을 때와 같다", () => {
    for (let seed = 0; seed < 60; seed++) {
      const g = sailing("q2", "q1", { seed }), other: Game = { ...g, captain: { ...g.captain, dream: "trade" } };
      const a = act(g, { type: "enter" }), b = act(other, { type: "enter" });
      expect(wantedOn(a)).toEqual(["redfox"]); expect(wantedOn(b)).toEqual([]);
      expect([a.market, a.rumors, a.money]).toEqual([b.market, b.rumors, b.money]);
      expect(a.offers.q1.filter((j) => !isWanted(j.foe)).every((j) => b.offers.q1.some((x) => x.id === j.id))).toBe(true);
      expect(a.offers.q1.length).toBeLessThanOrEqual(RULES.offersPerPort);
    }
  });
  it("정박 중에 꿈을 고르거나 맡은 현상금을 그만두면 바로 붙는다", () => {
    expect(wantedOn(act(dock({}, { dream: null }), { type: "dream", dream: "fleet" }))).toEqual(["redfox"]);
    const busy = dock({ jobs: [hunt("raider", { id: "h" })] });
    expect(wantedOn(act(busy, { type: "abandon", job: "h" }))).toEqual(["redfox"]);
    const sea = sailing("q1", "q2", { jobs: [hunt("raider", { id: "h" })] });
    expect(Object.values(act(sea, { type: "abandon", job: "h" }).offers).flat()).toEqual([]);
  });
  it("맡은 보통 현상금이 있으면 입항해도 붙지 않는다", () => {
    expect(wantedOn(act(sailing("q2", "q1", { jobs: [hunt("raider", { id: "h", to: "q4" })] }), { type: "enter" }))).toEqual([]);
  });
});

describe("맡기", () => {
  const posted = (over: Partial<Game> = {}, c: Partial<Captain> = {}): Game => at(dock(over, c), "q1", [hunt("redfox", { id: "w" })]);
  const take = (g: Game) => act(g, { type: "accept", job: "w" });
  it("자격을 다시 본다: 꿈, 첫 걸음, 아직 못 이긴 선장", () => {
    expect(take(posted()).jobs.map((j) => j.id)).toEqual(["w"]);
    for (const g of [posted({}, { dream: null }), posted({}, { dream: "promise" }), posted({ beaten: [] }), posted({ beaten: ["red", "redfox"] })]) expect(take(g)).toBe(g);
  });
  it("보통 현상금은 꿈이 없어도 맡는다", () => {
    const g = at(dock({ beaten: [] }, { dream: null }), "q1", [hunt("raider", { id: "w" })]);
    expect(take(g).jobs).toHaveLength(1);
  });
  it("의뢰 셋을 맡았으면 못 맡고, 하나를 그만두면 맡는다. 그동안 수배는 붙어 있다", () => {
    const three = [0, 1, 2].map((i) => job({ id: `m${i}` })), g = posted({ jobs: three });
    expect(take(g)).toBe(g); expect(wantedOn(g)).toEqual(["redfox"]);
    const freed = act(g, { type: "abandon", job: "m1" });
    expect(freed.offers.q1).toEqual(g.offers.q1);
    expect(take(freed).jobs.map((j) => j.id)).toEqual(["m0", "m2", "w"]);
  });
  it("적대인 부두에도 붙지만 보이지 않고 맡을 수 없다. 평판이 풀리면 보이고 맡는다", () => {
    const view = (g: Game) => makeView(g, { cat, blowing: false, codex: [], notices: [], problem: null }).port?.offers ?? [];
    const hostile = post(dock({ rep: { blue: 0, lamp: 0, red: -80 } }));
    expect(wantedOn(hostile)).toEqual(["redfox"]); expect(view(hostile)).toEqual([]);
    const id = hostile.offers.q1[0].id;
    expect(act(hostile, { type: "accept", job: id })).toBe(hostile);
    const eased: Game = { ...hostile, rep: { ...hostile.rep, red: -40 } };
    expect(view(eased).map((j) => j.foe)).toEqual(["redfox"]);
    expect(act(eased, { type: "accept", job: id }).jobs).toHaveLength(1);
  });
});

describe("만나기와 이기기", () => {
  const metOn = (g: Game, to: string): string => { const n = act(g, { type: "depart", to }); if (n.place.at !== "sea") throw new Error("못 떠났다"); return n.place.voyage.events[0].id; };
  it("그 항구로 가는 어느 길에서든 만난다. 먼 바다에서 안개 항구로 갈 때도", () => {
    expect(metOn(dock({ jobs: [hunt("redhook", { to: "q2" })] }), "q2")).toBe("w-redhook");
    expect(metOn(dock({ jobs: [hunt("redfox", { to: "q1" })], place: { at: "port", port: "p2", bought: {}, errandTaken: false } }), "q1")).toBe("w-redfox");
    expect(metOn(atFar("z1", { captain: fleet(), beaten: ["red"], jobs: [hunt("redfox", { to: "q2" })] }), "q2")).toBe("w-redfox");
    expect(metOn(atFar("z1", { captain: fleet(), beaten: ["red"], jobs: [hunt("reddrum", { from: "z1", to: "z2" })] }), "z2")).toBe("w-reddrum");
  });
  const battle = (foe: FoeId, over: Partial<Game> = {}, f: Partial<Fight> = {}): Game =>
    sailing("q1", "q2", { jobs: [hunt(foe, { id: "w", to: "q2" })], ...over }, { sailedMs: 5 * MIN, events: [event({ id: `w-${foe}`, state: "done", choice: 0 })], fight: fight(foe, f) });
  it("지면 맡은 채로 남고, 이기면 모든 부두에서 그 수배가 사라진다", () => {
    const lost = act(battle("redfox", {}, { me: { hull: 1, sail: 4, crew: 4 }, them: { hull: 9, sail: 5, crew: 8 } }), { type: "fight", move: "iron" });
    expect([lost.beaten, lost.jobs.map((j) => j.id)]).toEqual([["red"], ["w"]]);
    let g = battle("redfox"); g = at(at(g, "q3", [hunt("redfox", { id: "x" }), job()]), "q4", [hunt("redhook", { id: "y" })]);
    const won = act(g, { type: "fight", move: "iron" });
    expect(won.beaten).toEqual(["red", "redfox"]); expect(won.jobs).toEqual([]);
    expect(won.money - g.money).toBe(FOES.redfox.loot + FOES.redfox.bounty);
    expect([wantedOn(won, "q3"), wantedOn(won, "q4"), won.offers.q3.length]).toEqual([[], ["redhook"], 1]);
    expect(won.parts.owned).not.toContain("gun-red"); // 붉은 포는 보통 붉은 돛만 준다
  });
  it("다른 꿈으로 바꾸면 맡은 수배와 붙은 수배가 모두 사라지고, 보통 현상금은 남는다", () => {
    let g = dock({ jobs: [job({ id: "m" }), hunt("redfox", { id: "w" })] });
    g = at(at(g, "q2", [hunt("redhook", { id: "x" }), hunt("ghost", { id: "z" })]), "q1", [hunt("redfox", { id: "y" })]);
    const next = act(g, { type: "dream", dream: "promise" });
    expect(next.jobs.map((j) => j.id)).toEqual(["m"]);
    expect(Object.values(next.offers).flat().map((j) => j.id)).toEqual(["z"]);
    expect(dropWanted(next)).toBe(next);
  });
});

it("꿈이 없는 선장과 상단을 좇는 선장은 오래 항해해도 수배도 상대도 보지 않는다", () => {
  const only = new Set([...cat.events.filter((e) => e.only || e.kind === "last"), ...cat.jobs.filter((j) => j.only)].map((x) => x.id));
  let seen = 0, voyages = 0;
  for (let seed = 0; seed < 200; seed++) {
    const r = rng(seed + 1), first = freshGame(seed, [], { cat, now: 0 });
    let g: Game = { ...first, grade: 3, money: 9_000, beaten: ["red"], captain: captain(seed % 2 ? { ask: "seen", dream: "trade" } : {}) };
    for (let i = 0; i < 100; i++) {
      if (g.place.at !== "port") throw new Error("정박이 아니다");
      const to = reach(g, g.place.port); g = act(g, { type: "depart", to: to[Math.floor(r() * to.length)] });
      if (g.place.at !== "sea") throw new Error("바다가 아니다");
      seen += g.place.voyage.events.filter((e) => only.has(e.id)).length;
      g = act({ ...g, place: { at: "sea", voyage: { ...g.place.voyage, sailedMs: g.place.voyage.lengthMs } } }, { type: "enter" });
      seen += Object.values(g.offers).flat().filter((j) => only.has(j.text)).length; voyages += 1;
    }
  }
  expect([seen, voyages]).toEqual([0, 20_000]);
});
