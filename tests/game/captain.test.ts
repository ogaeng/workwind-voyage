import { describe, expect, it } from "vitest";
import { applyAction, freshGame } from "../../shared/game/act";
import { askDream, chooseDream, dreamSteps, keepRecord, laterDream, newCaptain } from "../../shared/game/captain";
import type { Action, Captain, CrewId, Game, LogEntry } from "../../shared/schema";
import { testCatalog as cat } from "../helpers/catalog";
import { atFar } from "../helpers/far";
import { offGame } from "../helpers/off";
import { MIN, atSea, captain, event, fogGame, game, mate } from "../helpers/game";

const NOW = 5_000;
const act = (g: Game, a: Action, now = NOW): Game => applyAction(g, a, g.revision, { cat, now });
const port = (id: string, over: Partial<Game> = {}, c: Partial<Captain> = {}): Game =>
  fogGame({ place: { at: "port", port: id, bought: {}, errandTaken: false }, captain: captain(c), ...over });
const steps = (g: Game): LogEntry[] => g.log.filter((e) => e.k === "step");
const EIGHT: CrewId[] = ["star", "gull", "scope", "boom", "ladle", "needle", "coin", "ledger"];

it("새 선장은 이름만 받고 나머지는 처음 값이다", () => {
  expect(newCaptain(3, "보라")).toEqual(captain({ n: 3, name: "보라" }));
  expect(freshGame(3, [], { cat, now: 1 }).captain).toEqual(captain());
});

describe("걸음", () => {
  it("상단 1: 가장 많이 쥔 돈으로 센다", () => {
    const at = (best: number, money = 0) => dreamSteps(game({ money, captain: captain({ best }) }), "trade")[0];
    expect([at(9_999), at(10_000), at(45_000)]).toEqual([{ n: 9_999, max: 10_000 }, { n: 10_000, max: 10_000 }, { n: 10_000, max: 10_000 }]);
  });
  it("상단 2: 끝까지 키운 항구가 있는 해역의 수다", () => {
    const at = (invested: Game["invested"]) => dreamSteps(atFar("z1", { invested }), "trade")[1];
    expect([at({}), at({ p1: 2, q1: 2, z1: 2 }), at({ p1: 3, p2: 3 }), at({ p1: 3, q2: 3 }), at({ p1: 3, q2: 3, z4: 3 })].map((s) => s.n)).toEqual([0, 0, 1, 2, 3]);
    expect(at({}).max).toBe(3);
  });
  it("약속 1: 탄 직책의 수다", () => {
    const at = (crew: Game["crew"]) => dreamSteps(game({ crew }), "promise")[0];
    expect(at([mate("star"), mate("gull", { aboard: false }), mate("scope"), mate("ladle")])).toEqual({ n: 3, max: 4 });
    expect(at([mate("star"), mate("scope"), mate("ladle"), mate("ledger")])).toEqual({ n: 4, max: 4 });
    expect(at([mate("star"), mate("scope"), mate("ladle"), mate("ledger", { aboard: false })]).n).toBe(3);
  });
  it("약속 2: 열 번을 채운 선원의 수다. 내린 사람도 센다", () => {
    const at = (sailed: number[]) => dreamSteps(game({ crew: sailed.map((n, i) => mate(EIGHT[i], { sailed: n, aboard: i % 2 === 0 })) }), "promise")[1];
    expect([at([9, 10]), at([10, 10, 25]), at(Array(8).fill(10))]).toEqual([{ n: 1, max: 8 }, { n: 3, max: 8 }, { n: 8, max: 8 }]);
  });
  it("붉은 돛: 1은 보통 붉은 돛, 2는 선장 셋이다", () => {
    const at = (beaten: Game["beaten"]) => dreamSteps(game({ beaten }), "fleet");
    expect(at([])).toEqual([{ n: 0, max: 1 }, { n: 0, max: 3 }]);
    expect(at(["red", "raider", "shell"])).toEqual([{ n: 1, max: 1 }, { n: 0, max: 3 }]);
    expect(at(["red", "redfox", "reddrum"])[1].n).toBe(2);
    expect(at(["red", "redfox", "redhook", "reddrum"])[1]).toEqual({ n: 3, max: 3 });
    expect(at(["redflag"])).toEqual([{ n: 0, max: 1 }, { n: 0, max: 3 }]);
  });
  it("새 이름 1: 옛 해도 조각의 수다. 셋에서 멈춘다", () => {
    const at = (found: string[], kin: Captain["kin"] = []) => dreamSteps(offGame({ found, captain: captain({ kin }) }), "chart")[0];
    expect([at([]), at(["y1", "y2"]), at(["y1", "y2", "y3"]), at(["y1", "y2", "x1"]), at(["y1", "y2", "x1"], ["blue"])].map((s) => s.n)).toEqual([0, 2, 2, 3, 3]);
    expect(at([]).max).toBe(3);
  });
  it("새 이름 2: 이름을 적은 곳의 수다. 찾기만 한 곳과 마지막 섬은 세지 않는다", () => {
    const names = ["rapids", "sandbar", "shadow", "last"].map((id, i) => ({ id, cell: id === "last" ? null : ([i, 0] as [number, number]), name: `이름${i}` }));
    const at = (n: typeof names) => dreamSteps(offGame({ found: ["rapids", "sandbar", "shadow", "paperbay"], captain: captain({ dream: "chart", names: n }) }), "chart")[1];
    expect([at([]), at(names.slice(0, 2)), at(names.slice(0, 3)), at(names.slice(1))]).toEqual([{ n: 0, max: 3 }, { n: 2, max: 3 }, { n: 3, max: 3 }, { n: 2, max: 3 }]);
  });
  it("셋째 이름을 적으면 둘째 걸음을 채운 것이 일지에 남는다", () => {
    const names = ["rapids", "sandbar"].map((id, i) => ({ id, cell: [i, 0] as [number, number], name: `이름${i}` }));
    const g = offGame({ place: { at: "port", port: "starnet", bought: {}, errandTaken: false }, found: ["y1", "rapids", "sandbar", "shadow"], captain: captain({ ask: "seen", dream: "chart", names }) });
    expect(steps(act(g, { type: "name", at: "shadow", name: "하품 섬" }))).toMatchObject([{ dream: "chart", step: 2 }]);
  });
});

describe("꿈을 묻는다", () => {
  it("안개 항구에 들어가 봤을 때만 묻는다", () => {
    expect(askDream(port("q1")).captain.ask).toBe("new");
    expect(askDream(port("p1", { memo: { q2: { n: 3, sell: {} } } })).captain.ask).toBe("new");
    const never = port("p1", { fog: "seen", memo: { p2: { n: 3, sell: {} } } });
    expect(askDream(never)).toBe(never);
    const seen = port("q1", {}, { ask: "seen" });
    expect(askDream(seen)).toBe(seen);
  });
  it("안개 항구에 입항하면 묻는다. 가까운 항구에 입항하면 묻지 않는다", () => {
    const sail = (from: string, to: string) => fogGame({ place: { at: "sea", voyage: { from, to, lengthMs: 9, sailedMs: 9, short: false, fight: null, events: [event({ state: "passed" })] } } });
    expect(act(sail("p2", "q1"), { type: "enter" }).captain.ask).toBe("new");
    expect(act(sail("p1", "p2"), { type: "enter" }).captain.ask).toBe("no");
  });
});

describe("고르기와 바꾸기", () => {
  it("나중에 고르기로 닫아도 다음 항해의 난수가 그대로다", () => {
    const g = port("q1", { rolls: 5 }, { ask: "new" }), n = act(g, { type: "dreamLater" });
    expect(n).toMatchObject({ rolls: 5, revision: g.revision + 1, captain: { ask: "seen" } });
  });
  it("묻기 전에는 고를 수 없고, 고르면 이름도 함께 짓는다", () => {
    const early = port("q1");
    expect(chooseDream(early, "trade", "보라")).toBe(early);
    const g = act(port("q1", {}, { ask: "new" }), { type: "dream", dream: "promise", name: "보라" });
    expect(g.captain).toMatchObject({ dream: "promise", name: "보라", ask: "seen", changed: false });
  });
  it("이름은 없을 때만 짓는다. 짓지 않아도 고를 수 있다", () => {
    expect(chooseDream(port("q1", {}, { ask: "new", name: "하늘" }), "trade", "보라").captain.name).toBe("하늘");
    expect(chooseDream(port("q1", {}, { ask: "new" }), "trade").captain).toMatchObject({ name: null, dream: "trade" });
  });
  it("한 번만 바꾼다. 같은 꿈을 다시 고르는 것은 바꾼 것이 아니다", () => {
    const first = port("q1", {}, { ask: "seen", dream: "trade" });
    expect(chooseDream(first, "trade")).toBe(first);
    const second = chooseDream(first, "promise");
    expect(second.captain).toMatchObject({ dream: "promise", changed: true });
    expect(chooseDream(second, "trade")).toBe(second);
    expect(chooseDream(second, "fleet")).toBe(second);
  });
  it("바다에서는, 그리고 이룬 뒤에는 바꾸지 못한다", () => {
    const sea = atSea({}, { captain: captain({ ask: "seen", dream: "trade" }) });
    expect(chooseDream(sea, "fleet")).toBe(sea);
    const done = port("q1", {}, { ask: "seen", dream: "trade", done: { choice: 0 } });
    expect(chooseDream(done, "fleet")).toBe(done);
  });
  it("미룬 뒤에도 고를 수 있다. 미루기는 물었을 때만 된다", () => {
    const asked = port("q1", {}, { ask: "new" }), later = act(asked, { type: "dreamLater" });
    expect(later.captain).toMatchObject({ ask: "seen", dream: null });
    expect(laterDream(later)).toBe(later);
    expect(laterDream(port("q1")).captain.ask).toBe("no");
    expect(act(later, { type: "dream", dream: "fleet" }).captain).toMatchObject({ dream: "fleet", changed: false });
    const sea = atSea({}, { captain: captain({ ask: "new" }) });
    expect(laterDream(sea)).toBe(sea);
  });
  it("이룬 것을 봤다고 한 번 적는다", () => {
    const g = port("q1", {}, { ask: "seen", dream: "trade", done: { choice: 1 } }), seen = act(g, { type: "dreamSeen" });
    expect(seen.captain.done).toEqual({ choice: 1, seen: true });
    expect(act(seen, { type: "dreamSeen" })).toBe(seen);
    const none = port("q1");
    expect(act(none, { type: "dreamSeen" })).toBe(none);
  });
});

describe("기록", () => {
  it("돈은 가장 많이 쥔 때로 남는다", () => {
    const poor = game({ captain: captain({ best: 500 }) });
    expect(keepRecord(poor, { ...poor, money: 800 }, NOW).captain.best).toBe(800);
    const g = act(game({ money: 700, captain: captain({ best: 700 }) }), { type: "buy", good: "salt", count: 3 });
    expect(g.money).toBeLessThan(700); expect(g.captain.best).toBe(700);
  });
  it("첫 출항의 때는 한 번만, 정말 처음일 때만 적는다", () => {
    const g = act(game(), { type: "depart", to: "p2" }, 77);
    expect(g.captain.since).toBe(77);
    expect(act(game({ captain: captain({ since: 5 }) }), { type: "depart", to: "p2" }, 77).captain.since).toBe(5);
    expect(act(game({ arrivals: 4 }), { type: "depart", to: "p2" }, 77).captain.since).toBeNull(); // 옮겨 온 저장은 모른다
    expect(act(game({ money: 700 }), { type: "buy", good: "salt", count: 1 }, 77).captain.since).toBeNull();
  });
  it("싸움이 열리면 싸운 적이 있다", () => {
    const g = fogGame({ captain: captain({ fought: null }), place: { at: "sea", voyage: { from: "q1", to: "q2", lengthMs: 9, sailedMs: 5, short: false, fight: null, events: [event({ id: "b-red", state: "open" })] } } });
    const n = cat.events.find((e) => e.id === "b-red")!.choices.findIndex((c) => c.fight === "red");
    expect(act(g, { type: "choose", event: 0, choice: n }).captain.fought).toBe(true);
    expect(act(game({ captain: captain({ fought: null }) }), { type: "depart", to: "p2" }).captain.fought).toBeNull();
  });
  it("한식구가 된 세력은 사이가 나빠져도 남는다", () => {
    const g = fogGame({ rep: { blue: 59, lamp: 0, red: 0 } });
    const kin = keepRecord(g, { ...g, rep: { ...g.rep, blue: 60 } }, NOW);
    expect(kin.captain.kin).toEqual(["blue"]);
    expect(keepRecord(kin, { ...kin, rep: { blue: -20, lamp: 70, red: 0 } }, NOW).captain.kin).toEqual(["blue", "lamp"]);
  });
  it("달라진 기록이 없으면 받은 것을 그대로 돌려준다", () => {
    const g = game();
    expect(keepRecord(g, g, NOW)).toBe(g);
  });
});

describe("걸음이 찬 순간", () => {
  const trade = (best: number, over: Partial<Game> = {}) => port("q1", { arrivals: 40, money: best, ...over }, { ask: "seen", dream: "trade", best });
  it("일지에 한 줄 남기고, 두 번 적지 않는다", () => {
    const g = trade(9_999, { goods: { salt: 5 } }), sold = act(g, { type: "sell", good: "salt", count: 1 });
    expect(steps(sold)).toEqual([{ k: "step", dream: "trade", step: 1, n: 40, at: NOW }]);
    const again = act(act(sold, { type: "buy", good: "pearl", count: 3 }), { type: "sell", good: "pearl", count: 3 });
    expect(steps(again)).toHaveLength(1);
  });
  it("꿈을 고르기 전에 찬 걸음과 바꾸면서 찬 걸음은 적지 않는다", () => {
    expect(steps(act(port("q1", {}, { ask: "seen", best: 20_000 }), { type: "dream", dream: "trade" }))).toEqual([]);
    expect(steps(act(port("q1", { beaten: ["red"] }, { ask: "seen", dream: "trade" }), { type: "dream", dream: "fleet" }))).toEqual([]);
  });
  it("두 걸음이 함께 차면 차례로 두 줄이다", () => {
    const g = port("q1", { crew: EIGHT.slice(1).map((id) => mate(id, { sailed: 10, aboard: ["scope", "ladle", "coin"].includes(id) })) }, { ask: "seen", dream: "promise" });
    const next = { ...g, crew: [...g.crew, mate("star", { sailed: 10 })] };
    expect(steps(keepRecord(g, next, NOW)).map((e) => e.k === "step" && e.step)).toEqual([1, 2]);
  });
  it("바다에서 차면 다음 입항의 번호로 적는다", () => {
    const side = { hull: 1, sail: 3, crew: 6 };
    const g = fogGame({
      arrivals: 21, captain: captain({ ask: "seen", dream: "fleet" }),
      place: { at: "sea", voyage: { from: "q1", to: "q2", lengthMs: 9 * MIN, sailedMs: 9 * MIN, short: false, events: [event({ id: "b-red", state: "done", choice: 0 })],
        fight: { foe: "red", event: 0, me: { hull: 10, sail: 4, crew: 4 }, them: side, range: 1, wind: 0, turn: 0, mends: 2, aids: [], mine: null, last: null, next: "mend", shown: "mend", hits: null, end: null } } },
    });
    const won = act(g, { type: "fight", move: "iron" });
    expect(steps(won)).toEqual([{ k: "step", dream: "fleet", step: 1, n: 22, at: NOW }]);
    expect(act(act(won, { type: "fightSeen" }), { type: "enter" }).arrivals).toBe(22);
  });
});
