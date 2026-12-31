import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createEngine } from "../../server/engine";
import { connect } from "../../server/paseo";
import { createSaver, loadState, putFile } from "../../server/store";
import { savedStateSchema, type Action, type Game, type SavedState, type View } from "../../shared/schema";
import { atFar, farCatalog as cat } from "../helpers/far";
import { MIN, captain, mate } from "../helpers/game";

const T0 = Date.parse("2026-12-27T12:00:00+09:00"), sec = (n: number) => n * 1000;
type Retire = Extract<Action, { type: "retire" }>;
const ASK: Retire = { type: "retire", captain: 1, heir: "star", name: "하늘" };
/** 꿈을 이루고 먼 바다의 항구에 있는 선장. */
const old = (over: Partial<Game> = {}): Game => atFar("z1", {
  revision: 40, money: 41_200, arrivals: 83, tailwindMs: 0, crew: [mate("star", { sailed: 30, tale: 4 }), mate("scope", { sailed: 11, tale: 3 })],
  captain: captain({ n: 1, name: "보라", ask: "seen", dream: "trade", done: { choice: 1 }, best: 52_000 }), ...over,
});
const stateOf = (g: Game): SavedState => ({ version: 5, game: g, codex: ["f1"], tales: { star: 4, scope: 3 }, captains: [], clock: { at: T0, agents: {}, titles: {} }, notices: [{ agentId: "z", at: 5 }] });

let dir: string;
beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), "wv-retire-")); });
afterEach(async () => { await rm(dir, { recursive: true, force: true, maxRetries: 5 }); });
const read = async (name = "voyage.json"): Promise<SavedState> => savedStateSchema.parse(JSON.parse(await readFile(join(dir, name), "utf8")));

it("잘못된 후계자 기록은 본 저장을 바꾸기 전에 거절한다", async () => {
  const prev = stateOf(old());
  await putFile(dir, "voyage.json", JSON.stringify(prev));
  const next = stateOf(old({ captain: captain({ done: { choice: 0 }, dream: null }) }));
  expect(await createSaver(dir, () => {}).handOver(prev, next)).toBe(false);
  expect(await read()).toEqual(prev);
});
it("같은 시각의 옛 선장 사본도 덮지 않는다", async () => {
  const now = vi.spyOn(Date, "now").mockReturnValue(777);
  try {
    const prev = stateOf(old());
    await putFile(dir, "voyage.captain-1.old-777.json", "먼저");
    await putFile(dir, "voyage.captain-1.json", "나중");
    expect(await createSaver(dir, () => {}).handOver(prev, stateOf(old({ seed: 24 })))).toBe(true);
    const texts = await Promise.all((await readdir(dir)).filter(n => n.includes(".old-")).map(n => readFile(join(dir, n), "utf8")));
    expect(texts).toEqual(expect.arrayContaining(["먼저", "나중"]));
  } finally { now.mockRestore(); }
});
const BACK = "voyage.captain-1.json", MAIN = "voyage.json";
const breathe = async () => { for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 1)); };

/** 진짜 폴더에 쓰는 엔진. 이름별로 쓰기를 붙잡거나 실패시킬 수 있다. */
async function setup(o: { game?: Game; readOnly?: boolean } = {}) {
  await writeFile(join(dir, MAIN), JSON.stringify(stateOf(o.game ?? old())));
  let now = T0, timers: { due: number; fn: () => void }[] = [];
  const held = new Map<string, { reached: () => void; go: Promise<void> }>(), broken = new Set<string>(), wrote: string[] = [];
  const saver = createSaver(dir, (ok) => engine.saveResult(ok), async (d, name, text) => {
    const h = held.get(name);
    if (h !== undefined) { held.delete(name); h.reached(); await h.go; }
    if (broken.has(name)) throw new Error("디스크가 가득 찼다");
    await putFile(d, name, text);
    wrote.push(name);
  });
  const loaded = await loadState(dir, now, cat);
  const engine = createEngine({ ...loaded, readOnly: o.readOnly ?? false }, {
    saver, cat, now: () => now, seed: () => 77,
    setTimer: (fn, ms) => { const t = { due: now + ms, fn }; timers.push(t); return () => { timers = timers.filter((x) => x !== t); }; },
  });
  engine.reconcile([]);
  await saver.flush(); wrote.length = 0;
  return {
    engine, saver, broken, wrote,
    /** 다음 그 이름의 쓰기를 붙잡는다. reached는 거기 닿았을 때, go는 놓아 줄 때. */
    hold(name: string) {
      let reached: () => void = () => {}, go: () => void = () => {};
      const at = new Promise<void>((r) => { reached = r; });
      held.set(name, { reached, go: new Promise<void>((r) => { go = r; }) });
      return { at, go: () => go() };
    },
    start: (agentId: string) => engine.turnStarted({ agentId, turnId: null, title: `${agentId}의 일`, workspaceId: "w", child: false }),
    act: (a: Action) => engine.act(a, engine.view().revision),
    retire: (a: Retire = ASK) => engine.retire(a, engine.view().revision),
    timers: () => timers.length,
    run(ms: number) {
      const end = now + ms;
      for (;;) { const t = timers.filter((x) => x.due <= end).sort((a, b) => a.due - b.due)[0]; if (!t) break; timers = timers.filter((x) => x !== t); now = t.due; t.fn(); }
      now = end;
    },
    /** 내려갔다 다시 켠 뒤의 저장. */
    async down() { await engine.dispose(); await saver.flush(); return read(); },
  };
}

describe("저장이 되면", () => {
  it("지난 선장을 따로 남기고 다음 선장으로 바꾼다. 파일도 그렇다", async () => {
    const g = await setup(), r = await g.retire();
    expect(r).toMatchObject({ ok: true, view: { money: 120, revision: 41 } }); expect(r.view.problem).toBeNull();
    await g.saver.flush();
    expect(g.wrote.slice(0, 2)).toEqual([BACK, MAIN]);
    expect(await read(BACK)).toMatchObject({ captains: [], game: { money: 41_200, captain: { n: 1, name: "보라" } } });
    expect(await read()).toMatchObject({ codex: ["f1"], tales: { star: 4, scope: 3 }, notices: [{ agentId: "z", at: 5 }], captains: [{ n: 1, name: "보라", heir: "star", until: T0 }], game: { seed: 77, money: 120, captain: { n: 2, name: "하늘" }, crew: [{ id: "star", tale: 4 }] } });
    expect((await readdir(dir)).sort()).toEqual([BACK, MAIN]);
  });
  it("같은 선장이 남긴 낡은 파일은 새것으로 바뀐다", async () => {
    await writeFile(join(dir, BACK), JSON.stringify(stateOf(old({ money: 7 }))));
    const g = await setup(); await g.retire(); await g.saver.flush();
    expect((await read(BACK)).game.money).toBe(41_200); expect((await readdir(dir)).sort()).toEqual([BACK, MAIN]);
  });
  it.each([["다른 바다의 선장", JSON.stringify(stateOf(old({ seed: 99, money: 7 })))], ["읽을 수 없는 것", "낡은 것"]])("%s이 남긴 파일은 이름을 바꿔 남긴다", async (_n, text) => {
    await writeFile(join(dir, BACK), text);
    const g = await setup(); expect((await g.retire()).ok).toBe(true);
    expect((await read(BACK)).game.money).toBe(41_200);
    const kept = (await readdir(dir)).filter((f) => f.startsWith("voyage.captain-1.old-")); expect(kept).toHaveLength(1);
    expect(await readFile(join(dir, kept[0]), "utf8")).toBe(text);
  });
  it("같은 이름의 것을 읽을 수 없어도 남겨 두고 은퇴한다", async () => {
    await mkdir(join(dir, BACK)); // 폴더는 누구에게나 읽기가 실패한다
    const g = await setup(); expect((await g.retire()).ok).toBe(true);
    expect((await read(BACK)).game.money).toBe(41_200); expect((await readdir(dir)).filter((f) => f.startsWith("voyage.captain-1.old-"))).toHaveLength(1);
  });
  it("은퇴한 뒤의 행동은 새 선장의 저장에 이어진다. 앞서 쌓인 저장이 뒤따라 덮지 않는다", async () => {
    const g = await setup(), h = g.hold(MAIN);
    g.start("A"); await h.at; // 보통 저장이 걸려 있는 동안 은퇴한다
    g.start("B"); const p = g.retire(); h.go(); await p;
    const to = g.engine.view().port?.departs[0].to ?? ""; expect(g.act({ type: "depart", to }).ok).toBe(true);
    expect(await g.down()).toMatchObject({ captains: [{ n: 1 }], game: { captain: { n: 2 }, place: { at: "sea" } } });
  });
  it("다시 켜서 데려가지 않은 선원을 태우면 들은 토막에서 이어진다", async () => {
    const g = await setup(); await g.retire();
    const s = await g.down();
    await writeFile(join(dir, "voyage.json"), JSON.stringify({ ...s, game: { ...s.game, ...pick(atFar("p2", { crew: s.game.crew })) } }));
    const again = createEngine(await loadState(dir, T0, cat), { saver: g.saver, cat, now: () => T0, seed: () => 1, setTimer: () => () => {} });
    expect(again.act({ type: "hire", crew: "scope" }, again.view().revision).ok).toBe(true);
    await g.saver.flush();
    expect((await read()).game.crew).toEqual([expect.objectContaining({ id: "star" }), { id: "scope", aboard: true, mood: 3, sailed: 0, tale: 3 }]);
  });
  it("들은 사연은 듣는 대로 옮겨 적는다", async () => {
    const g = await setup({ game: atFar("p1", { crew: [mate("ledger", { sailed: 40 })] }) });
    const tale = g.engine.view().port?.tale; expect(tale).toMatchObject({ crew: "ledger" });
    expect(g.act({ type: "tale", crew: "ledger" }).ok).toBe(true);
    expect((await g.down()).tales).toEqual({ star: 4, scope: 3, ledger: 1 });
  });
});
const pick = (g: Game) => ({ sea: g.sea, place: g.place, grade: g.grade, money: g.money, market: g.market });

describe.each([["지난 선장을 쓰는 중", BACK], ["새 선장을 쓰는 중", MAIN]])("%s", (_name, file) => {
  const holding = async (o: { broken?: boolean } = {}) => {
    const g = await setup(), h = g.hold(file);
    if (o.broken) g.broken.add(file);
    const p = g.retire(); await h.at;
    return { ...g, p, go: h.go };
  };
  it("다른 행동과 두 번째 은퇴는 거절한다. 화면은 아직 지난 선장이다", async () => {
    const g = await holding();
    expect(g.act({ type: "errand" }).ok).toBe(false); expect(g.engine.view().money).toBe(41_200);
    expect((await g.retire()).ok).toBe(false); expect((await g.retire({ ...ASK, name: "바람" })).ok).toBe(false);
    g.go(); expect((await g.p).ok).toBe(true);
    expect(await g.down()).toMatchObject({ captains: [{ n: 1 }], game: { captain: { n: 2, name: "하늘" } } });
  });
  it("에이전트의 시작과 끝, 본 알림을 잃지 않는다", async () => {
    const g = await holding();
    g.start("A"); g.engine.seen("z"); g.run(sec(5));
    g.go(); await g.p; await g.saver.flush();
    const s = await read(); expect(Object.keys(s.clock.agents)).toEqual(["A"]); expect(s.clock.titles).toEqual({ A: "A의 일" }); expect(s.notices).toEqual([]);
    g.engine.turnEnded("A", null, "completed"); await g.saver.flush(); expect((await read()).clock.agents).toEqual({});
  });
  it("기다리는 동안 보통 저장을 맡기지 않는다. 알람이 울려도 그렇다", async () => {
    const g = await holding(); g.start("A"); const n = g.wrote.length;
    g.run(3 * MIN); await breathe(); expect(g.wrote).toHaveLength(n);
    g.go(); await g.p; await g.saver.flush();
    expect(g.wrote.filter((x) => x === MAIN)).toHaveLength(2); expect((await read()).game.captain.n).toBe(2);
  });
  it.each([sec(2), 7 * MIN])("그동안의 순풍은 지난 선장의 것이라 새 선장은 0에서 시작한다 (%i)", async (ms) => {
    const g = await setup(); g.start("A"); g.run(MIN); await g.saver.flush();
    const h = g.hold(file), p = g.retire(); await h.at; g.run(ms); h.go();
    expect((await p).view).toMatchObject({ tailwindMs: 0, blowing: true });
    g.run(MIN); expect(g.engine.view().tailwindMs).toBe(MIN);
    expect((await g.down()).game.tailwindMs).toBe(MIN);
  });
  it.each([sec(2), 7 * MIN])("실패하면 지난 선장이 그동안의 순풍을 그대로 갖는다 (%i)", async (ms) => {
    const g = await setup(); g.start("A"); g.run(MIN); await g.saver.flush();
    const h = g.hold(file), p = g.retire(); g.broken.add(file); await h.at; g.run(ms); h.go();
    expect(await p).toMatchObject({ ok: false, view: { money: 41_200, tailwindMs: MIN + ms } });
    g.broken.clear(); expect((await g.down()).game).toMatchObject({ captain: { n: 1 }, tailwindMs: MIN + ms });
  });
  it("플러그인이 내려가면 끝나기를 기다린다. 다시 켜면 새 선장이고 시계와 알림도 있다", async () => {
    const g = await holding(); g.start("A");
    let gone = false; const down = g.down().then((s) => { gone = true; return s; });
    await breathe(); expect(gone).toBe(false);
    g.start("B"); // 내려가기 시작한 뒤에 온 것은 받지 않는다
    g.go(); const s = await down;
    expect(s).toMatchObject({ captains: [{ n: 1 }], game: { captain: { n: 2 } }, notices: [{ agentId: "z" }] }); expect(Object.keys(s.clock.agents)).toEqual(["A"]);
    expect(g.timers()).toBe(0); expect((await g.p).ok).toBe(true);
  });
  it("내려가는 중에 실패해도 지난 선장으로 온전하다", async () => {
    const g = await holding({ broken: true }); g.start("A");
    const down = g.engine.dispose(); g.broken.delete(file); g.broken.add(file); g.go();
    expect((await g.p).ok).toBe(false); g.broken.clear(); await down; await g.saver.flush();
    expect((await read())).toMatchObject({ captains: [], game: { money: 41_200, captain: { n: 1 } } });
  });
});

describe("저장이 안 되면", () => {
  it.each([BACK, MAIN])("%s: 지난 선장 그대로 두고 알린다. 더 항해하고 다시 은퇴하면 남는 것도 최신이다", async (file) => {
    const g = await setup(); g.broken.add(file);
    const r = await g.retire(); expect(r.ok).toBe(false); expect(r.view).toMatchObject({ money: 41_200, revision: 40 });
    if (file === BACK) expect(r.view.problem).toEqual({ kind: "retire" });
    g.broken.clear(); g.start("A"); await g.saver.flush();
    expect(g.engine.view().problem).toEqual({ kind: "retire" }); // 저장이 다시 되면 은퇴를 미뤘다는 말만 남는다
    expect((await read()).game.captain.n).toBe(1);
    expect(g.act({ type: "buy", good: "wax", count: 1 }).ok).toBe(true); expect(g.engine.view().problem).toBeNull();
    const money = g.engine.view().money; expect(money).toBeLessThan(41_200);
    expect((await g.retire()).ok).toBe(true); expect(g.engine.view().problem).toBeNull();
    expect((await read(BACK)).game.money).toBe(money); expect((await g.down()).captains).toHaveLength(1);
  });
  it("보통 저장도 안 되면 은퇴가 안 됐다고 먼저 답하고, 다음 행동부터는 저장이 안 된다고 알린다", async () => {
    const g = await setup(); g.broken.add(MAIN); g.start("A"); await g.saver.flush(); expect(g.engine.view().problem).toEqual({ kind: "unsaved" });
    expect((await g.retire()).view.problem).toEqual({ kind: "retire" }); await g.saver.flush(); expect(g.engine.view().problem).toEqual({ kind: "retire" });
    expect(g.act({ type: "buy", good: "wax", count: 1 }).ok).toBe(true); expect(g.engine.view().problem).toEqual({ kind: "unsaved" });
  });
  it("앞의 저장이 실패했으면 지금 선장부터 다시 쓴다. 넘기는 도중에 꺼져도 옛 진행으로 돌아가지 않는다", async () => {
    const g = await setup(); g.broken.add(MAIN); expect(g.act({ type: "buy", good: "wax", count: 1 }).ok).toBe(true); await g.saver.flush();
    const money = g.engine.view().money; expect((await read()).game.money).toBe(41_200);
    g.broken.clear(); const h = g.hold(BACK), p = g.retire(); await h.at;
    expect((await read()).game).toMatchObject({ money, captain: { n: 1 } });
    h.go(); expect((await p).ok).toBe(true); expect((await g.down()).game.captain.n).toBe(2); expect((await read(BACK)).game.money).toBe(money);
  });
  it("임시 파일을 남기지 않는다", async () => {
    const g = await setup(); g.broken.add(MAIN); await g.retire(); await g.saver.flush();
    expect((await readdir(dir)).sort()).toEqual([BACK, MAIN]);
  });
});

describe("거절", () => {
  it("낡은 번호, 다른 선장 번호, 안 이룬 꿈, 읽기 전용이면 아무것도 쓰지 않는다", async () => {
    const g = await setup();
    expect((await g.engine.retire(ASK, 39)).ok).toBe(false); expect((await g.retire({ ...ASK, captain: 2 })).ok).toBe(false); expect((await g.retire({ ...ASK, heir: "gull" })).ok).toBe(false);
    await g.saver.flush(); expect(g.wrote).toEqual([]); expect(g.engine.view().problem).toBeNull();
    for (const o of [{ readOnly: true }, { game: old({ captain: captain({ dream: "trade", ask: "seen" }) }) }]) { const x = await setup(o); expect((await x.retire()).ok).toBe(false); await x.saver.flush(); expect(x.wrote).toEqual([]); }
    expect(await readdir(dir)).toEqual([MAIN]);
  });
  it("끈 뒤에는 받지 않는다", async () => {
    const g = await setup(); await g.engine.dispose(); expect((await g.retire()).ok).toBe(false);
    expect((await g.down()).game.captain.n).toBe(1);
  });
});

describe("연결을 거쳐서", () => {
  type Reply = { ok: boolean; view: View };
  const plug = async () => {
    const g = await setup();
    let list: () => Promise<unknown> = async () => ({ entries: [], pageInfo: { hasMore: false, nextCursor: null } });
    const hooks = new Map<string, (p: unknown, c: unknown) => Promise<unknown>>(), handlers = new Map<string, (i: unknown, c: unknown) => Promise<unknown>>();
    const server = { addHook: (n: string, fn: never) => { hooks.set(n, fn); return () => {}; }, handle: (c: { name: string }, fn: never) => { handlers.set(c.name, fn); } } as unknown as PluginServerContext;
    const stop = connect(server, g.engine, { art: { near: "", fog: "", crew: "", far: "", off: "", dream: "" }, setTimer: () => () => {} });
    const ctx = { paseo: { agents: { list: () => list() } }, signal: new AbortController().signal };
    const { actRpc } = await import("../../shared/contracts");
    const epoch = g.engine.capture().epoch;
    const send = (action: Action, revision = 40, source = epoch) => handlers.get(actRpc.name)!({ action, revision, epoch: source }, ctx) as Promise<Reply>;
    const begin = (id: string, title: string | null = "일") => hooks.get("agent.turn.before")!({ agent: { id, title, workspaceId: "w", parentAgentId: null, background: false }, turnId: null }, ctx);
    await begin("처음"); // 첫 맞추기를 끝내 둔다
    await g.saver.flush();
    return { ...g, stop, send, begin, setList: (f: typeof list) => { list = f; } };
  };
  it("같은 판이라도 재시작 전 창의 구매와 은퇴는 적용하지 않는다", async () => {
    const before = await plug();
    const oldEpoch = before.engine.capture().epoch;
    await before.down();
    const g = await plug();
    expect(g.engine.capture().epoch).not.toBe(oldEpoch);
    const { money, goods, revision } = g.engine.view();
    expect((await g.send({ type: "buy", good: "wax", count: 1 }, revision, oldEpoch)).ok).toBe(false);
    expect((await g.send(ASK, revision, oldEpoch)).ok).toBe(false);
    expect(g.engine.view()).toMatchObject({ money, goods, revision });
    expect((await g.down()).captains).toEqual([]);
  });
  it("두 창이 함께 은퇴해도 한 번이다", async () => {
    const g = await plug(), two = await Promise.all([g.send(ASK), g.send({ ...ASK, name: "바람" })]);
    expect(two.map((r) => r.ok)).toEqual([true, false]);
    expect(await g.down()).toMatchObject({ captains: [{ n: 1 }], game: { captain: { n: 2, name: "하늘" } } });
  });
  it("저장을 기다리는 동안에도 훅이 막히지 않고, 다른 행동은 바로 거절된다", async () => {
    const g = await plug(), h = g.hold(BACK), p = g.send(ASK); await h.at;
    await g.begin("B"); expect((await g.send({ type: "errand" })).ok).toBe(false);
    h.go(); expect((await p).ok).toBe(true);
    expect(Object.keys((await g.down()).clock.agents).sort()).toEqual(["B", "처음"].sort());
  });
  it("줄이 밀린 동안 첫 은퇴가 실패해도 둘째가 저절로 실행되지 않는다", async () => {
    const g = await plug(); let free: () => void = () => {};
    g.broken.add(BACK);
    const first = g.send(ASK); // 줄에 섰다
    g.setList(() => new Promise((r) => { free = () => r({ entries: [], pageInfo: { hasMore: false, nextCursor: null } }); }));
    const slow = g.begin("이름없음", null), second = g.send({ ...ASK, name: "바람" });
    expect((await second).ok).toBe(false); expect((await first).ok).toBe(false);
    await breathe(); g.broken.clear(); free(); await slow; await breathe();
    expect(g.engine.view()).toMatchObject({ money: 41_200, revision: 40 });
    expect((await g.send(ASK)).ok).toBe(true); // 다시 누르면 된다
    await g.saver.flush();
  });
  it("은퇴 중에 연결이 끊기고 내려가도 새 선장으로 온전하다", async () => {
    const g = await plug(), h = g.hold(MAIN), p = g.send(ASK); await h.at;
    g.stop(); const down = g.down(); h.go();
    expect((await down).game.captain).toMatchObject({ n: 2, name: "하늘" }); expect((await p).ok).toBe(true);
  });
});
