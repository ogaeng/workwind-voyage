import type { PluginServerContext } from "@getpaseo/plugin/server";
import { describe, expect, it } from "vitest";
import { createEngine } from "../../server/engine";
import { connect } from "../../server/paseo";
import type { AgentClock, SavedState, View } from "../../shared/schema";
import { testCatalog as cat } from "../helpers/catalog";
import { MIN, atSea } from "../helpers/game";

/** 진짜 엔진과 연결을 붙여, 저장하고 1분 반 꺼져 있다가 다시 뜬 때를 본다. */
const T0 = Date.parse("2026-12-24T12:00:00+09:00");
const GAP = 90_000;
const open: AgentClock = { turnId: "t1", workspaceId: "w", child: false, workedMs: MIN, pending: [] };

const tick = () => new Promise((resolve) => setImmediate(resolve));

function restart(agents: Record<string, AgentClock>, list: Record<string, unknown>[], gap = GAP, game = atSea({ sailedMs: MIN })) {
  const state: SavedState = { version: 5, game: { ...game, helpers: Object.keys(agents) }, codex: [], tales: {}, captains: [], clock: { at: T0, agents, titles: { a: "일" } }, notices: [] };
  let saves = 0;
  let now = T0 + gap;
  let timer: (() => void) | undefined;
  let poll: (() => void) | undefined;
  const engine = createEngine({ state, problem: null, readOnly: false }, {
    saver: { save: () => { saves++; }, flush: async () => {}, handOver: async () => true }, cat, now: () => now, seed: () => 1,
    setTimer: (fn) => { timer = fn; return () => { timer = undefined; }; },
  });
  const hooks = new Map<string, (p: unknown, c: unknown) => Promise<unknown>>();
  const handlers = new Map<string, (i: unknown, c: unknown) => Promise<unknown>>();
  connect({
    addHook: (name: string, fn: never) => { hooks.set(name, fn); return () => {}; },
    handle: (c: { name: string }, fn: never) => { handlers.set(c.name, fn); },
  } as unknown as PluginServerContext, engine, {
    art: { near: "", fog: "", crew: "", far: "", off: "", dream: "" },
    setTimer: (fn) => { poll = fn; return () => { poll = undefined; }; },
  });
  let read = async () => list;
  const ctx = {
    paseo: { agents: { list: async () => ({ entries: (await read()).map((agent) => ({ agent })), pageInfo: { hasMore: false, nextCursor: null } }) } },
    signal: new AbortController().signal,
  };
  const agent = { id: "a", title: "일", workspaceId: "w", parentAgentId: null, background: false };
  return {
    view: () => engine.view(),
    advance: (ms: number) => { now += ms; },
    workTick: () => timer?.(),
    saves: () => saves,
    poll: () => poll?.(),
    failListOnce() {
      const next = read;
      read = async () => { read = next; throw new Error("목록을 읽지 못했다"); };
    },
    delayList() {
      let release!: (rows: Record<string, unknown>[]) => void;
      const held = new Promise<Record<string, unknown>[]>((resolve) => { release = resolve; });
      read = () => held;
      return release;
    },
    hook: (name: string, p: Record<string, unknown>) => hooks.get(name)!({ agent, ...p }, ctx),
    async watch() {
      const got: View[] = [];
      await handlers.get("voyage.watch.v2")!({ again: 0 }, { ...ctx, push: async ({ view }: { view: View }) => { got.push(view); } });
      await tick();
      return got;
    },
  };
}
const running = (startedAt: number, pending: string[] = []) => ({
  id: "a", status: "running", background: false, parentAgentId: null, title: "일", workspaceId: "w",
  activeTurn: { turnId: "t1", startedAt: new Date(startedAt).toISOString() }, pendingPermissions: pending.map((id) => ({ id })),
});

describe("다시 뜬 뒤", () => {
  it.each([
    { pending: [], sailed: 260_000 },
    { pending: ["r1"], sailed: MIN },
  ])("200초 뒤 같은 턴 복구: 저장 때 대기 $pending → $sailed 밀리초", async ({ pending, sailed }) => {
    const x = restart({ a: { ...open, pending } }, [running(T0 - MIN)], 200_000);
    await x.hook("agent.permission.after", { requestId: "r1" });
    expect(x.view().sea?.sailedMs).toBe(sailed);
  });
  it("쉬는 채로 저장됐어도, 화면이 먼저 연결돼도, 그동안 시작한 일을 센다", async () => {
    const x = restart({}, [running(T0 + 10_000)]);
    const got = await x.watch();
    expect(got.at(-1)?.sea?.sailedMs).toBe(MIN + GAP - 10_000);
  });
  it("첫 소식이 턴의 끝이면 끝날 때까지를 세고 알린다", async () => {
    const x = restart({ a: open }, []);
    await x.hook("agent.turn.after", { turnId: "t1", outcome: { kind: "completed" } });
    expect(x.view().sea?.sailedMs).toBe(MIN + GAP);
    expect(x.view().blowing).toBe(false);
    expect(x.view().notices).toMatchObject([{ agentId: "a", kind: "done" }]);
  });
  it("끝난 턴이 저장된 턴과 다르면 세지 않는다", async () => {
    const x = restart({ a: open }, []);
    await x.hook("agent.turn.after", { turnId: "t2", outcome: { kind: "completed" } });
    expect(x.view().sea?.sailedMs).toBe(MIN);
    expect(x.view().blowing).toBe(false);
  });
  it("번호가 없는 새 턴은 시작 이후만 센다", async () => {
    const next = running(T0 + 150_000);
    const x = restart({ a: { ...open, turnId: null } }, [
      { ...next, activeTurn: { ...next.activeTurn, turnId: null } },
    ], 200_000);
    const got = await x.watch();
    expect(got.at(-1)?.sea?.sailedMs).toBe(MIN + 50_000);
  });
  it("시작 시각과 번호를 모르는 첫 종료 훅은 저장 뒤의 공백을 세지 않는다", async () => {
    const x = restart({ a: { ...open, turnId: null } }, []);
    await x.hook("agent.turn.after", { turnId: null, outcome: { kind: "completed" } });
    expect(x.view()).toMatchObject({ sea: { sailedMs: MIN }, blowing: false });
  });
  it.each([
    { turnId: "t1", pending: [], credit: GAP + 1000 },
    { turnId: "t2", pending: [], credit: 0 },
    { turnId: null, pending: [], credit: 0 },
    { turnId: "t1", pending: ["r"], credit: 0 },
  ])("첫 조회 중 다른 훅 뒤에 온 종료: $turnId, $pending", async ({ turnId, pending, credit }) => {
    const x = restart({ a: { ...open, pending } }, []);
    const release = x.delayList();
    const watched = x.watch();
    await tick();
    const asked = x.hook("agent.permission.before", {
      agent: { id: "b", title: "다른 일", workspaceId: "w", parentAgentId: null, background: false },
      request: { id: "r1" },
    });
    x.advance(1000);
    const ended = x.hook("agent.turn.after", { turnId, outcome: { kind: "completed" } });
    release([]);
    await Promise.all([watched, asked, ended]);
    expect(x.view().sea?.sailedMs).toBe(MIN + credit);
    expect(x.view().notices.map(n => n.kind)).toEqual(turnId === "t1" ? ["done"] : []);
  });
  it("첫 조회에서 확인한 더 새 턴은 이전 종료로 닫지 않는다", async () => {
    const x = restart({ a: open }, []);
    const release = x.delayList();
    const watched = x.watch();
    await tick();
    const asked = x.hook("agent.permission.before", {
      agent: { id: "b", title: "다른 일", workspaceId: "w", parentAgentId: null, background: false },
      request: { id: "r1" },
    });
    const ended = x.hook("agent.turn.after", { turnId: "t1", outcome: { kind: "completed" } });
    const next = running(T0 + GAP - 500);
    next.activeTurn.turnId = "t2";
    release([next]);
    await Promise.all([watched, asked, ended]);
    expect(x.view()).toMatchObject({ blowing: true, notices: [], sea: { sailedMs: MIN + 500 } });
  });
  it("첫 조회 실패 뒤 입항 1ms 전 승인 대기에서 재조회가 늦어도 반복 저장하지 않는다", async () => {
    const x = restart({}, [], 0, atSea({ sailedMs: 599999, events: [] }));
    x.failListOnce();
    await x.hook("agent.turn.before", { turnId: "t1" });
    const release = x.delayList();
    const asked = x.hook("agent.permission.before", { request: { id: "r1" } });
    await tick();
    const before = x.saves();
    for (let i = 0; i < 10; i++) { x.advance(1); x.workTick(); }
    expect(x.saves() - before).toBeLessThanOrEqual(1);
    release([running(T0, ["r1"])]);
    await asked;
    expect(x.view().sea?.arrived).toBe(false);
    await x.hook("agent.permission.after", { requestId: "r1" });
    x.advance(1);
    x.workTick();
    expect(x.view().sea?.arrived).toBe(true);
  });
  it("첫 조회 중 시작을 알 수 없는 종료는 앞선 훅부터 일을 했다고 보지 않는다", async () => {
    const x = restart({}, [], 0);
    const release = x.delayList();
    const watched = x.watch();
    await tick();
    const asked = x.hook("agent.permission.before", {
      agent: { id: "b", title: "다른 일", workspaceId: "w", parentAgentId: null, background: false },
      request: { id: "r1" },
    });
    x.advance(1_000);
    const ended = x.hook("agent.turn.after", { turnId: "t1", outcome: { kind: "completed" } });
    release([]);
    await Promise.all([watched, asked, ended]);
    expect(x.view()).toMatchObject({ sea: { sailedMs: MIN }, blowing: false });
  });
  it("첫 조회의 응답에 새 승인 요청이 들어 있어도 수신 시각까지는 센다", async () => {
    const x = restart({}, [running(T0)], 0);
    const release = x.delayList();
    const watched = x.watch();
    await tick();
    x.advance(1_000);
    const asked = x.hook("agent.permission.before", { request: { id: "r1" } });
    x.advance(19_000);
    x.workTick();
    release([running(T0, ["r1"])]);
    await Promise.all([watched, asked]);
    expect(x.view()).toMatchObject({
      sea: { sailedMs: MIN + 1_000 }, blowing: false, notices: [{ agentId: "a", kind: "asking" }],
    });
  });
  it("실패한 첫 목록을 다시 읽는 동안 타이머가 대기 중인 승인 훅을 지나가지 않는다", async () => {
    const x = restart({}, [running(T0)], 0);
    x.failListOnce();
    await x.hook("agent.turn.before", { turnId: "t1" });
    const release = x.delayList();
    x.advance(1_000);
    const asked = x.hook("agent.permission.before", { request: { id: "r1" } });
    await tick();
    x.advance(30_000);
    x.workTick();
    const whileReading = x.view().sea?.sailedMs;
    release([running(T0, ["r1"])]);
    await asked;
    expect(whileReading).toBe(MIN + 1_000);
    expect(x.view()).toMatchObject({
      sea: { sailedMs: MIN + 1_000 }, blowing: false, notices: [{ agentId: "a", kind: "asking" }],
    });
  });
  it("제목을 읽는 동안 다른 작업이 승인을 기다리면 타이머가 대기 시간을 세지 않는다", async () => {
    const x = restart({}, [running(T0)], 0);
    await x.watch();
    const release = x.delayList();
    const end = x.hook("agent.turn.after", {
      agent: { id: "b", title: null, workspaceId: "w", parentAgentId: null, background: false },
      turnId: "other", outcome: { kind: "completed" },
    });
    await tick();
    x.advance(1_000);
    const asked = x.hook("agent.permission.before", { request: { id: "r1" } });
    await tick();
    x.advance(19_000);
    x.workTick();
    release([running(T0)]);
    await Promise.all([end, asked]);
    expect(x.view()).toMatchObject({
      sea: { sailedMs: MIN + 1_000 }, blowing: false, notices: [{ agentId: "a", kind: "asking" }],
    });
  });
  it("주기 조회가 늦으면 이미 처리한 승인 요청을 되돌리지 않는다", async () => {
    const x = restart({}, [running(T0)], 0);
    await x.watch();
    const release = x.delayList();
    x.poll();
    await tick();
    x.advance(1_000);
    const asked = x.hook("agent.permission.before", { request: { id: "r1" } });
    await tick();
    x.advance(19_000);
    x.workTick();
    release([running(T0)]);
    await asked;
    await tick();
    expect(x.view()).toMatchObject({
      sea: { sailedMs: MIN + 1_000 }, blowing: false, notices: [{ agentId: "a", kind: "asking" }],
    });
  });
  it("첫 소식이 승인 요청이면 그 전까지를 세고 멈춘다", async () => {
    const x = restart({ a: open }, [running(T0 - MIN, ["r1"])]);
    await x.hook("agent.permission.before", { request: { id: "r1" } });
    expect(x.view().sea?.sailedMs).toBe(MIN + GAP);
    expect(x.view().blowing).toBe(false);
    expect(x.view().notices).toMatchObject([{ agentId: "a", kind: "asking" }]);
  });
});
