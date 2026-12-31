import { artRpc, localeRpc } from "../../shared/contracts";
import { LOCALES } from "../../shared/copy/locale";
import { locales } from "../../server/generated/locales";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { describe, expect, it, vi } from "vitest";
import { connect, registerLocale, toRunning } from "../../server/paseo";
import type { Engine } from "../../server/engine";
import type { Snapshot } from "../../shared/messages";
import type { RunningAgent, View } from "../../shared/schema";

const agent = (id: string, o: Record<string, unknown> = {}) => ({
  id, title: `${id} 제목`, workspaceId: "w", parentAgentId: null, background: false, status: "running",
  activeTurn: { turnId: `${id}-t1`, startedAt: "2026-12-24T03:00:00.000Z" }, pendingPermissions: [], ...o,
});
const entry = (id: string, o: Record<string, unknown> = {}) => ({ agent: agent(id, o), project: {} });
const hookAgent = (id: string, o: Record<string, unknown> = {}) => ({
  id, title: `${id} 제목`, workspaceId: "w", parentAgentId: null, background: false, provider: "x", cwd: "/", metadata: {}, ...o,
});
const tick = () => new Promise((r) => setImmediate(r));

describe("돌고 있는 에이전트 고르기", () => {
  it("일하는 것만 고른다", () => {
    expect(toRunning([
      entry("A"),
      entry("숨은", { background: true }),
      entry("쉬는", { status: "idle", activeTurn: null }),
      entry("턴 없는", { activeTurn: null }),
      entry("턴 모르는", { activeTurn: undefined }),
      entry("B", { parentAgentId: "A", title: null, workspaceId: null, activeTurn: { turnId: null, startedAt: "2026-12-24T03:00:01.000Z" }, pendingPermissions: [{ id: "r1", kind: "tool" }, { id: "r2" }] }),
    ])).toEqual([
      { agentId: "A", turnId: "A-t1", startedAt: Date.parse("2026-12-24T03:00:00Z"), title: "A 제목", workspaceId: "w", child: false, pending: [] },
      { agentId: "B", turnId: null, startedAt: Date.parse("2026-12-24T03:00:01Z"), title: null, workspaceId: null, child: true, pending: ["r1", "r2"] },
    ] satisfies RunningAgent[]);
  });
  it("모양이 다른 것은 건너뛴다", () => {
    expect(toRunning([null, 3, {}, { agent: null }, entry("시각", { activeTurn: { turnId: "t", startedAt: "언제" } }), { agent: { status: "running" } }])).toEqual([]);
  });
});

function setup(o: { list?: (options?: any) => Promise<any>; open?: string[]; engine?: (e: Engine) => Engine | Promise<Engine>; actFails?: boolean } = {}) {
  const calls: unknown[][] = [];
  const log = (name: string) => (...args: unknown[]) => { calls.push([name, ...args]); };
  let open = o.open ?? [];
  let listeners = 0, order = 0;
  const epoch = crypto.randomUUID();
  const engine = {
    epoch,
    now: () => Date.parse("2026-12-24T03:02:00Z"),
    boundHooks: () => {},
    pendingForTurn: () => undefined,
    turnStarted: (a: { agentId: string }) => { calls.push(["turnStarted", a]); open = [...open, a.agentId]; },
    turnEnded: (id: string, turn: string | null, outcome: string) => log("turnEnded")(id, turn, outcome),
    permissionAsked: (id: string, request: string) => log("permissionAsked")(id, request),
    permissionAnswered: (id: string, request: string) => log("permissionAnswered")(id, request),
    reconcile: (r: RunningAgent[]) => { calls.push(["reconcile", r.map((x) => x.agentId)]); open = r.map((x) => x.agentId); },
    titled: log("titled"),
    act: (a: unknown, revision: number) => { calls.push(["act", a, revision]); if (o.actFails) throw new Error("터짐"); return { ok: true, ...engine.capture() }; },
    seen: log("seen"),
    busy: () => open.length > 0,
    view: () => ({ revision: 1 }) as unknown as View,
    capture: () => ({ epoch, order: ++order, view: engine.view() }),
    subscribe: (fn: (s: Snapshot) => void) => { listeners++; fn(engine.capture()); return () => { listeners--; }; },
    saveResult: log("saveResult"), dispose: log("dispose"),
  } as unknown as Engine;
  const list = vi.fn(o.list ?? (async () => ({ entries: [], pageInfo: { hasMore: false, nextCursor: null } })));
  const hooks = new Map<string, (p: any, c: any) => Promise<unknown>>();
  const handlers = new Map<string, (i: any, c: any) => any>();
  const removed: string[] = [];
  const server = {
    addHook: (name: string, fn: any) => { hooks.set(name, fn); return () => { removed.push(name); }; },
    handle: (contract: { name: string }, fn: any) => { handlers.set(contract.name, fn); },
  } as unknown as PluginServerContext;
  const timers: { fn: () => void; ms: number; live: boolean }[] = [];
  const paseo = { agents: { list } };
  const stop = connect(server, o.engine ? o.engine(engine) : engine, {
    art: { near: "가까운 그림", fog: "안개 그림", crew: "선원 그림", far: "먼 그림", off: "지도 밖 그림", dream: "꿈 그림" },
    setTimer: (fn, ms) => { const t = { fn, ms, live: true }; timers.push(t); return () => { t.live = false; }; },
  });
  registerLocale(server, locales);
  const fire = (name: string, payload: Record<string, unknown>) => {
    const h = hooks.get(name);
    if (!h) throw new Error(`${name} 훅이 없다`);
    return h(payload, { paseo, signal: new AbortController().signal });
  };
  return {
    epoch, calls, list, fire, stop, removed, timers, paseo, listeners: () => listeners,
    names: () => calls.map((c) => c[0]),
    before: (id: string, x: Record<string, unknown> = {}, turnId: string | null = null) => fire("agent.turn.before", { agent: hookAgent(id, x), turnId }),
    after: (id: string, x: Record<string, unknown> = {}, kind = "completed") => fire("agent.turn.after", { agent: hookAgent(id, x), turnId: null, outcome: { kind } }),
    call: (name: string, input: unknown, ctx: Record<string, unknown> = {}) => handlers.get(name)!(input, { paseo, signal: new AbortController().signal, ...ctx }),
    async elapse() { const live = timers.filter((t) => t.live); for (const t of live) { t.live = false; t.fn(); } await tick(); await tick(); },
  };
}
type Page = { entries: unknown[]; pageInfo: { hasMore: boolean; nextCursor: string | null } };
const page = (entries: unknown[], next: string | null = null): Page => ({ entries, pageInfo: { hasMore: next !== null, nextCursor: next } });

describe("훅", () => {
  it("첫 훅에서 목록을 맞춘 뒤 전달하고, 그 뒤로는 다시 읽지 않는다", async () => {
    const g = setup({ list: async () => page([entry("Z")]) });
    await g.before("A", {}, "t1");
    expect(g.calls).toEqual([
      ["reconcile", ["Z"]],
      ["turnStarted", { agentId: "A", turnId: "t1", title: "A 제목", workspaceId: "w", child: false }],
    ]);
    await g.after("A");
    expect(g.calls.at(-1)).toEqual(["turnEnded", "A", null, "completed"]);
    expect(g.list).toHaveBeenCalledTimes(1);
  });
  it("목록이 여러 쪽이면 끝까지 읽는다", async () => {
    const g = setup({ list: async (o) => (o?.page?.cursor === "next" ? page([entry("B")]) : page([entry("A")], "next")) });
    await g.before("C");
    expect(g.calls[0]).toEqual(["reconcile", ["A", "B"]]);
  });
  it("목록을 읽는 동안 온 것도 순서대로 전달한다", async () => {
    let done: (v: unknown) => void = () => {};
    const g = setup({ list: () => new Promise((r) => { done = r; }) });
    const all = [g.before("A"), g.fire("agent.permission.before", { agent: hookAgent("A"), request: { id: "r1" } }),
      g.fire("agent.permission.after", { agent: hookAgent("A"), requestId: "r1", resolution: { behavior: "allow" } }), g.after("A", {}, "failed")];
    await tick();
    expect(g.calls).toEqual([]);
    done(page([]));
    await Promise.all(all);
    expect(g.names()).toEqual(["reconcile", "turnStarted", "permissionAsked", "permissionAnswered", "turnEnded"]);
    expect(g.calls[2]).toEqual(["permissionAsked", "A", "r1"]);
    expect(g.calls[3]).toEqual(["permissionAnswered", "A", "r1"]);
    expect(g.calls[4]).toEqual(["turnEnded", "A", null, "failed"]);
  });
  it("목록이 실패해도 전달하고 다음 기회에 다시 읽는다", async () => {
    let fail = true;
    const g = setup({ list: async () => { if (fail) throw new Error("끊김"); return page([]); } });
    await g.before("A");
    expect(g.names()).toEqual(["turnStarted"]);
    fail = false;
    await g.after("A");
    expect(g.names()).toEqual(["turnStarted", "reconcile", "turnEnded"]);
  });
  it("닫히거나 보관되면 끝난 것으로 친다", async () => {
    const g = setup();
    await g.fire("agent.close.after", { agent: hookAgent("A") });
    await g.fire("agent.archive.after", { agent: hookAgent("B"), archivedAt: "" });
    expect(g.calls.slice(-2)).toEqual([["turnEnded", "A", null, "canceled"], ["turnEnded", "B", null, "canceled"]]);
  });
  it("숨은 에이전트는 무시하고, 하위 에이전트는 표시한다", async () => {
    const g = setup();
    await g.before("숨은", { background: true });
    await g.after("숨은", { background: true });
    await g.fire("agent.close.after", { agent: hookAgent("숨은", { background: true }) });
    expect(g.names().filter((n) => n !== "reconcile")).toEqual([]);
    await g.before("A", { parentAgentId: "P" });
    expect(g.calls.at(-1)).toMatchObject(["turnStarted", { child: true }]);
  });
  it("엔진이 준비될 때까지 기다린다", async () => {
    let ready: () => void = () => {};
    const g = setup({ engine: (e) => new Promise((r) => { ready = () => r(e); }) });
    const p = g.before("A");
    await tick();
    expect(g.calls).toEqual([]);
    ready();
    await p;
    expect(g.names()).toEqual(["reconcile", "turnStarted"]);
  });
});

describe("제목", () => {
  it("훅의 제목이 없으면 목록에서 읽는다", async () => {
    const g = setup({ list: async () => page([entry("A", { status: "idle", activeTurn: null, title: "목록의 제목" })]) });
    await g.before("A", { title: null });
    await tick();
    expect(g.calls.at(-1)).toEqual(["titled", { A: "목록의 제목" }]);
  });
  it("제목 조회가 늦어도 다음 훅을 처리하며 새 훅의 제목을 덮지 않는다", async () => {
    const g = setup({ list: async () => page([]) });
    let release!: (value: Page) => void;
    const held = new Promise<Page>((resolve) => { release = resolve; });
    g.list.mockImplementationOnce(async () => page([]))
      .mockImplementationOnce(() => held);
    const first = g.before("A", { title: null }, "t1");
    await tick();
    const next = g.before("A", { title: "새 제목" }, "t2");
    const asked = g.fire("agent.permission.before", { agent: hookAgent("B"), request: { id: "r1" } });
    await tick();
    const beforeRelease = g.calls.slice();
    release(page([entry("A", { title: "낡은 제목" })]));
    await Promise.all([first, next, asked]);
    await tick();
    expect(beforeRelease.slice(-2)).toMatchObject([
      ["turnStarted", { turnId: "t2", title: "새 제목" }], ["permissionAsked", "B", "r1"],
    ]);
    expect(g.calls.filter(([name]) => name === "titled")).toEqual([]);
  });
  it("제목 응답 순서가 뒤집혀도 마지막 조회의 제목만 반영한다", async () => {
    const g = setup();
    await g.before("A");
    let release!: (value: Page) => void;
    const held = new Promise<Page>((resolve) => { release = resolve; });
    g.list.mockImplementationOnce(() => held)
      .mockResolvedValueOnce(page([entry("A", { title: "새 제목" })]));
    const first = g.after("A", { title: null });
    await tick();
    const next = g.before("A", { title: null });
    await tick();
    release(page([entry("A", { title: "낡은 제목" })]));
    await Promise.all([first, next]);
    await tick();
    expect(g.calls.filter(([name]) => name === "titled")).toEqual([["titled", { A: "새 제목" }]]);
  });
});

describe("요청", () => {
  const errand = { action: { type: "errand" }, revision: 3 };
  it("행동과 번호를 엔진에 넘기고 새 상태를 돌려준다", async () => {
    const g = setup();
    expect(await g.call("voyage.act.v2", { ...errand, epoch: g.epoch })).toMatchObject({ ok: true, epoch: g.epoch, view: { revision: 1 } });
    expect(g.calls).toEqual([["reconcile", []], ["act", { type: "errand" }, 3]]);
    expect(await g.call("voyage.seen", { agentId: "A" })).toEqual({});
    expect(g.calls.at(-1)).toEqual(["seen", "A"]);
  });
  it("목록을 못 읽어도, 엔진이 터져도, 끝난 뒤에도 지금 상태를 돌려준다", async () => {
    const g = setup({ list: async () => { throw new Error("끊김"); } });
    expect(await g.call("voyage.act.v2", { ...errand, epoch: g.epoch })).toMatchObject({ ok: true });
    const bad = setup({ actFails: true });
    expect(await bad.call("voyage.act.v2", { ...errand, epoch: bad.epoch })).toMatchObject({ ok: false, epoch: bad.epoch, view: { revision: 1 } });
    g.stop();
    expect(await g.call("voyage.act.v2", { ...errand, epoch: g.epoch })).toMatchObject({ ok: false, epoch: g.epoch, view: { revision: 1 } });
  });
  it("그림 묶음은 줄을 서지 않고 준다", async () => {
    const g = setup({ engine: () => new Promise(() => {}) });
    expect(await g.call("voyage.art", { pack: "near" })).toEqual({ json: "가까운 그림" }); for (const [pack, json] of [["fog", "안개 그림"], ["crew", "선원 그림"], ["far", "먼 그림"], ["off", "지도 밖 그림"], ["dream", "꿈 그림"]]) expect(await g.call("voyage.art", { pack })).toEqual({ json });
    expect(artRpc.input.safeParse({ pack: "fog" }).success).toBe(true); expect(artRpc.input.safeParse({ pack: "deep" }).success).toBe(false);
  });
});

it("언어 RPC는 선택한 한 벌만 돌려주고 엔진이나 작업 목록을 기다리지 않는다", async () => {
  const g = setup({ engine: () => new Promise(() => {}) });
  for (const locale of LOCALES) {
    const input = localeRpc.input.parse({ locale });
    const result = await g.call("voyage.locale", input);
    expect(localeRpc.output.parse(result)).toEqual({ json: locales[locale] });
  }
  for (const input of [{}, { locale: null }, { locale: "zh-CN" }, { locale: "ja-JP" }, { locale: "ja_JP" }, { locale: "../ko" }, { locale: "en", path: "ko" }]) {
    expect(localeRpc.input.safeParse(input).success).toBe(false);
  }
  expect(g.list).not.toHaveBeenCalled();
  expect(g.calls).toEqual([]);
  g.stop();
});

describe("구독", () => {
  it("첫 구독과 응답은 같은 실행의 순번을 쓰며 다른 실행의 요청을 거부한다", async () => {
    const g = setup(), push = vi.fn(async (_s: Snapshot & { again: number }) => {});
    const off = await g.call("voyage.watch.v2", { again: 3 }, { push });
    const first = push.mock.calls[0][0];
    expect(first.again).toBe(3);
    const request = { epoch: first.epoch, revision: 1, action: { type: "enter" } };
    const reply = await g.call("voyage.act.v2", request);
    expect(reply).toMatchObject({ ok: true, epoch: first.epoch });
    expect(reply.order).toBeGreaterThan(first.order);
    off();
    g.stop();
    const next = setup();
    expect(await next.call("voyage.act.v2", request)).toMatchObject({ ok: false, epoch: next.epoch });
    expect(next.names()).not.toContain("act");
    next.stop();
  });
  it("두 창은 첫 조회 전에 상태와 그림을 받고 해지한 창만 빠진다", async () => {
    let release!: () => void;
    const pending = new Promise<void>((resolve) => { release = resolve; });
    const watchers = new Set<(s: Snapshot) => void>();
    const g = setup({ list: async () => { await pending; return page([entry("A")]); }, engine: (e) => ({
      ...e,
      subscribe(fn) {
        watchers.add(fn);
        fn(e.capture());
        return () => watchers.delete(fn);
      },
      reconcile(rows) {
        e.reconcile(rows);
        const snapshot = e.capture();
        for (const fn of watchers) fn({ ...snapshot, view: { ...snapshot.view, revision: 2 } });
      },
    }) });
    const left: number[] = [], right: number[] = [];
    const watch = (got: number[]) => g.call("voyage.watch.v2", { again: 0 }, { push: async ({ view }: Snapshot) => { got.push(view.revision); } });
    const [offLeft, offRight] = await Promise.all([watch(left), watch(right)]);
    expect(left).toEqual([1]);
    expect(right).toEqual([1]);
    expect(await g.call("voyage.art", { pack: "near" })).toEqual({ json: "가까운 그림" });
    offLeft();
    release();
    await g.before("B"); // 앞선 두 구독의 맞추기가 끝날 때까지 기다린다.
    expect(g.list).toHaveBeenCalledTimes(1);
    expect(left).toEqual([1]);
    expect(right).toEqual([1, 2]);
    offRight();
  });
  it("이미 취소된 구독은 조회도 전달도 하지 않는다", async () => {
    const g = setup(), push = vi.fn(async () => {});
    const controller = new AbortController();
    controller.abort();
    await g.call("voyage.watch.v2", { again: 0 }, { signal: controller.signal, push });
    await g.call("voyage.seen", { agentId: "A" });
    expect(push).not.toHaveBeenCalled();
    expect(g.list).not.toHaveBeenCalled();
    expect(g.listeners()).toBe(0);
  });
  it("바로 상태를 받고, 끝나면 거둔다", async () => {
    let done: (v: unknown) => void = () => {};
    const g = setup({ list: () => new Promise((r) => { done = r; }) });
    const got: unknown[] = [];
    const off = await g.call("voyage.watch.v2", { again: 0 }, { push: async (e: unknown) => { got.push(e); } });
    expect(got).toHaveLength(1); // 목록을 기다리지 않는다
    expect(g.listeners()).toBe(1);
    await tick();
    done(page([]));
    await tick(); await tick();
    expect(g.names()).toEqual(["reconcile"]); // 연결하면 목록도 맞춘다
    off();
    expect(g.listeners()).toBe(0);
  });
  it("보내기가 실패해도 터지지 않는다", async () => {
    const g = setup();
    const off = await g.call("voyage.watch.v2", { again: 0 }, { push: async () => { throw new Error("끊김"); } });
    await tick();
    off();
  });
});

describe("5분마다 다시 맞추기", () => {
  it("첫 종료 훅으로 보완한 턴은 다음 조회에서 되살리지 않는다", async () => {
    const g = setup({ list: async () => page([entry("B")]) });
    await g.after("A");
    expect(g.calls[0]).toEqual(["reconcile", ["B", "A"]]);
    await g.elapse();
    expect(g.calls.at(-1)).toEqual(["reconcile", ["B"]]);
  });
  it("일하는 에이전트가 있으면 목록을 다시 읽는다", async () => {
    let entries = [entry("A")];
    const g = setup({ list: async () => page(entries) });
    await g.before("A");
    expect(g.timers.filter((t) => t.live).map((t) => t.ms)).toEqual([300_000]);
    entries = [];
    await g.elapse();
    expect(g.calls.at(-1)).toEqual(["reconcile", []]);
    const n = g.calls.length;
    await g.elapse(); // 이제 일하는 에이전트가 없다
    expect(g.calls).toHaveLength(n);
    expect(g.timers.filter((t) => t.live)).toHaveLength(1);
  });
  it("Paseo를 아직 받지 못했으면 아무것도 하지 않는다", async () => {
    const g = setup({ open: ["A"] });
    await g.elapse();
    expect(g.list).not.toHaveBeenCalled();
  });
  it("멈추면 훅과 타이머를 거둔다", () => {
    const g = setup();
    g.stop();
    expect(g.removed.sort()).toEqual(["agent.archive.after", "agent.close.after", "agent.permission.after", "agent.permission.before", "agent.turn.after", "agent.turn.before"]);
    expect(g.timers.filter((t) => t.live)).toEqual([]);
  });
});
