import { it, expect, vi } from "vitest";
import { createEngine } from "../../server/engine";
import { testCatalog as cat } from "../helpers/catalog";
import { createObserver } from "../../orca/observer";
import { observed } from "../../shared/game/observed";
import type { ObservationHost } from "../../orca/host";
function setup() {
  const events = new Map<string, (e: unknown) => void>();
  const call = vi.fn<ObservationHost["host"]["call"]>();
  const host: ObservationHost = {
    host: { call },
    events: {
      on(k, cb) {
        events.set(k, cb);
        return { dispose: () => events.delete(k) };
      },
    },
  };
  let now = 10;
  const wake = vi.fn();
  const observer = createObserver(host, () => now, wake);
  const o = {
    ...observer,
    async read() {
      const batch = await observer.read();
      if (batch) observer.settle(batch, true);
      return batch;
    },
  };
  return { o, events, wake, call, tick: (n: number) => (now += n) };
}
const list = { workspaces: ["a", "b"].map((id) => ({ id, hostId: "local" })), truncated: false };
const working = { agents: [{ terminalId: "t", state: "working", stateStartedAt: 1 }] };
it.each([true, false])("익명 작업 하나가 끝난 뒤 남은 작업의 연속 근거: %s", async same => {
  const { o, call, events, tick } = setup();
  const read = async (agents: unknown[]) => {
    call.mockResolvedValueOnce({ workspaces: [{ id: "a", hostId: "ssh:test" }], truncated: false })
      .mockResolvedValueOnce({ agents });
    return (await o.read())!;
  };
  const work = (stateStartedAt: number) => ({ state: "working", stateStartedAt });
  const first = observed({ at: 10, agents: {}, titles: {} }, await read([work(1), work(2)]));
  tick(25000);
  events.get("agent.status.changed")!({ workspaceListId: "a", state: "done" });
  tick(5000);
  const next = observed(first.clock, await read([{ state: "done", stateStartedAt: 3 }, work(same ? 2 : 4)]));
  expect(next.slices.map(s => s.ms)).toEqual([same ? 30000 : 25000]);
  o.stop();
});
it.each(["t", null])("조회 도중 작업 중 신호만 반복되어도 직전 구간을 한 번 센다: %s", async terminalId => {
  const { o, call, events, tick } = setup();
  const space = { workspaces: [{ id: "a", hostId: "ssh:test" }], truncated: false };
  const agent = { terminalId, state: "working", stateStartedAt: 1 };
  const list = { agents: [agent] };
  try {
    call.mockResolvedValueOnce(space).mockResolvedValueOnce(list);
    const first = observed({ at: 10, agents: {}, titles: {} }, (await o.read())!);
    tick(30000);
    call.mockResolvedValueOnce(space).mockImplementationOnce(async () => {
      tick(100);
      events.get("agent.status.changed")!({ workspaceListId: "a", ...agent });
      return list;
    }).mockResolvedValueOnce(list);
    const mid = observed(first.clock, (await o.read())!);
    expect(mid.slices.map(s => s.ms)).toEqual([30000]);
    call.mockResolvedValueOnce(space).mockResolvedValueOnce(list);
    const next = observed(mid.clock, (await o.read())!);
    expect(next.slices.map(s => s.ms)).toEqual([100]);
  } finally {
    o.stop();
  }
});
it("조회 경계 뒤 나타난 익명 작업은 이전 작업의 연속 근거가 아니다", async () => {
  const { o, call, events, tick } = setup();
  const space = { workspaces: [{ id: "a", hostId: "ssh:test" }], truncated: false };
  const first = { agents: [{ state: "working", stateStartedAt: 1 }] };
  const next = { agents: [{ state: "done", stateStartedAt: 2 }, { state: "working", stateStartedAt: 3 }] };
  call.mockResolvedValueOnce(space).mockResolvedValueOnce(first);
  const initial = observed({ at: 10, agents: {}, titles: {} }, (await o.read())!);
  tick(30000);
  call.mockResolvedValueOnce(space).mockImplementationOnce(async () => {
    tick(2000);
    events.get("agent.status.changed")!({ workspaceListId: "a", state: "done" });
    tick(1000);
    events.get("agent.status.changed")!({ workspaceListId: "a", state: "working" });
    return next;
  }).mockResolvedValueOnce(next);
  const mid = observed(initial.clock, (await o.read())!);
  expect(mid.slices.map(s => s.ms)).toEqual([30000]);
  call.mockResolvedValueOnce(space).mockResolvedValueOnce(next);
  expect(observed(mid.clock, (await o.read())!).slices.map(s => s.ms)).toEqual([2000]);
  o.stop();
});
it("시간을 하루 바로잡으면 이전 시계의 신호를 새 작업에 적용하지 않는다", async () => {
  const { o, call, events, tick } = setup();
  const read = () => call.mockResolvedValueOnce(list).mockResolvedValueOnce(working).mockResolvedValueOnce({ agents: [] });
  tick(86400000);
  read();
  await o.read();
  events.get("agent.status.changed")!({ workspaceListId: "a", terminalId: "t", state: "waiting" });
  tick(-86400000);
  read();
  expect((await o.read())!.rows[0].uncertainAt).toBeUndefined();
  o.stop();
});
it("부분 실패, 전체 실패, 복구와 정상 빈 목록", async () => {
  const { o, call, events } = setup();
  call.mockResolvedValueOnce(list).mockResolvedValueOnce(working).mockRejectedValueOnce(Error());
  expect(await o.read()).toMatchObject({ partial: true, rows: [{ state: "work" }] });
  call.mockResolvedValueOnce(list).mockRejectedValue(Error());
  expect(await o.read()).toBeNull();
  call.mockResolvedValueOnce({ workspaces: [], truncated: false });
  expect(await o.read()).toMatchObject({ continuity: "recover", rows: [], partial: false });
  o.stop();
  expect(events.size).toBe(0);
});
it("조회 도중 바뀐 곳은 이전 응답으로 연장하지 않는다", async () => {
  const { o, call, events, wake } = setup();
  call
    .mockResolvedValueOnce(list)
    .mockImplementationOnce(async () => {
      events.get("agent.status.changed")!({ workspaceListId: "a" });
      return working;
    })
    .mockResolvedValueOnce({ agents: [] });
  expect(await o.read()).toMatchObject({ partial: true, rows: [] });
  expect(wake).toHaveBeenCalled();
  o.stop();
});
it("종료 사건 중복과 창 전환이 마지막 25초와 끝 소식을 없애지 않는다", async () => {
  const { o, call, tick, events } = setup();
  const engine = createEngine(
    { state: null, problem: null, readOnly: false },
    {
      cat,
      timeMode: "observed",
      now: () => 10,
      seed: () => 10,
      setTimer: () => () => {},
      saver: { save() {}, handOver: async () => false, flush: async () => {} },
    },
  );
  const empty = { agents: [] };
  call.mockResolvedValueOnce(list).mockResolvedValueOnce(working).mockResolvedValueOnce(empty);
  engine.observe((await o.read())!);
  engine.act({ type: "depart", to: engine.view().port!.departs[0].to }, 0);
  tick(25000);
  const done = { terminalId: "t", state: "done", stateStartedAt: 25010 };
  const notify = () =>
    events.get("agent.status.changed")!({
      ...done,
      workspaceId: "a",
      workspaceListId: "identity:wt2:local:test",
      mainAgent: { ...done, outcome: "success" },
    });
  notify();
  call
    .mockResolvedValueOnce(list)
    .mockImplementationOnce(async () => {
      notify();
      events.get("workspace.changed")!({});
      return working;
    })
    .mockResolvedValueOnce(empty)
    .mockResolvedValueOnce({ agents: [done] });
  engine.observe((await o.read())!);
  expect(engine.view().sea?.sailedMs).toBe(25000);
  expect(engine.view().notices).toMatchObject([{ kind: "done" }]);
  o.stop();
  await engine.dispose();
});
it.each([
  ["success", 20000, 20000],
  ["cancellation", 20000, 20000],
  ["success", null, 0],
  ["success", 60000, 0],
  ["success", undefined, 35000],
] as const)("대기와 종료 경계를 순서대로 적용한다: %s, %s", async (outcome, pause, expected) => {
  const { o, call, events, tick } = setup();
  const engine = createEngine(
    { state: null, problem: null, readOnly: false },
    {
      cat,
      timeMode: "observed",
      now: () => 10,
      seed: () => 10,
      setTimer: () => () => {},
      saver: { save() {}, handOver: async () => false, flush: async () => {} },
    },
  );
  const one = { ...list, workspaces: list.workspaces.slice(0, 1) };
  const emit = (state: string, at: number | null) =>
    events.get("agent.status.changed")!({
      workspaceListId: "a",
      terminalId: "t",
      state,
      mainAgent: { state, stateStartedAt: at, outcome },
    });
  call.mockResolvedValueOnce(one).mockResolvedValueOnce(working);
  engine.observe((await o.read())!);
  engine.act({ type: "depart", to: engine.view().port!.departs[0].to }, 0);
  const done = { agents: [{ terminalId: "t", state: "done", stateStartedAt: pause === undefined ? 35010 : 50010 }] };
  if (pause === undefined) {
    tick(30000);
    call
      .mockResolvedValueOnce(one)
      .mockImplementationOnce(async () => {
        tick(5000);
        emit("done", 35010);
        return working;
      })
      .mockResolvedValueOnce(done);
    engine.observe((await o.read())!);
    expect(engine.view().sea?.sailedMs).toBe(30000);
    expect(engine.view().notices).toEqual([]);
  } else {
    tick(50000);
    emit("waiting", pause === null ? null : pause + 10);
    emit("done", 50010);
  }
  call.mockResolvedValueOnce(one).mockResolvedValueOnce(done);
  engine.observe((await o.read())!);
  expect(engine.view().sea?.sailedMs).toBe(expected);
  // 이번 항해에 기여한 작업만 끝 소식을 남긴다.
  expect(engine.view().notices.map((n) => n.kind)).toEqual(outcome === "success" && expected > 0 ? ["done"] : []);
  o.stop();
  await engine.dispose();
});
it("실패 중 대기한 뒤 같은 시작 시각으로 돌아와도 이어 세지 않는다", async () => {
  const { o, call, tick, events } = setup();
  const next = () =>
    call.mockResolvedValueOnce(list).mockResolvedValueOnce(working).mockResolvedValueOnce({ agents: [] });
  next();
  await o.read();
  tick(20000);
  events.get("agent.status.changed")!({ workspaceListId: "a", terminalId: "t", state: "blocked" });
  call.mockRejectedValueOnce(Error());
  expect(await o.read()).toBeNull();
  tick(90000);
  next();
  expect((await o.read())?.rows[0].interrupted).toBe(true);
  o.stop();
});
it.each([
  ["local", true, 20000],
  ["local", false, 10000],
  // 원격 신호는 모두 30초에 처음 수신했다. 원격 시각으로 재개나 대기를 소급하지 않는다.
  ["ssh:remote", true, 30000],
] as const)("여러 대기에서 로컬은 전환 시각, 원격은 첫 수신까지 센다: %s %s", async (hostId, resumed, expected) => {
  const { o, call, tick, events } = setup();
  const engine = createEngine(
    { state: null, problem: null, readOnly: false },
    {
      cat,
      timeMode: "observed",
      now: () => 10,
      seed: () => 10,
      setTimer: () => () => {},
      saver: { save() {}, handOver: async () => false, flush: async () => {} },
    },
  );
  const workspace = { workspaces: [{ id: "a", hostId }], truncated: false };
  const agent = (state: string, offset: number, sessionId = "s") => ({
    terminalId: "t",
    sessionId,
    state,
    stateStartedAt: 10 + offset,
  });
  const emit = (state: string, offset: number, sessionId?: string) => {
    const a = agent(state, offset, sessionId);
    events.get("agent.status.changed")!({ ...a, workspaceListId: "a", mainAgent: a });
  };
  try {
    call.mockResolvedValueOnce(workspace).mockResolvedValueOnce({ agents: [agent("working", 0)] });
    engine.observe((await o.read())!);
    engine.act({ type: "depart", to: engine.view().port!.departs[0].to }, 0);
    tick(30000);
    emit("waiting", 30000);
    if (resumed) emit("working", 20000);
    emit("working", 22000, "next");
    emit("waiting", 10000);
    emit("waiting", 10000);
    tick(10000);
    call.mockResolvedValueOnce(workspace).mockResolvedValueOnce({ agents: [agent("waiting", 30000)] });
    engine.observe((await o.read())!);
    expect(engine.view().sea?.sailedMs).toBe(expected);
  } finally {
    o.stop();
    await engine.dispose();
  }
});
it("다음 경계의 재개는 이전 조회에 들어가지 않고 한 번만 정산한다", async () => {
  const { o, call, tick, events } = setup();
  const engine = createEngine(
    { state: null, problem: null, readOnly: false },
    {
      cat,
      timeMode: "observed",
      now: () => 10,
      seed: () => 10,
      setTimer: () => () => {},
      saver: { save() {}, handOver: async () => false, flush: async () => {} },
    },
  );
  const one = { workspaces: [{ id: "a", hostId: "local" }], truncated: false };
  const transition = (state: string, stateStartedAt: number) => {
    const a = { terminalId: "t", state, stateStartedAt };
    events.get("agent.status.changed")!({ ...a, workspaceListId: "a", mainAgent: a });
    return { agents: [a] };
  };
  try {
    call.mockResolvedValueOnce(one).mockResolvedValueOnce(working);
    engine.observe((await o.read())!);
    engine.act({ type: "depart", to: engine.view().port!.departs[0].to }, 0);
    tick(10000);
    const waiting = transition("waiting", 10010);
    tick(5000);
    call.mockResolvedValueOnce(one).mockImplementationOnce(async () => {
      tick(5000);
      const resumed = transition("working", 20010);
      call.mockResolvedValueOnce(resumed);
      return waiting;
    });
    engine.observe((await o.read())!);
    expect(engine.view().sea?.sailedMs).toBe(10000);
    tick(10000);
    const waitingAgain = transition("waiting", 30010);
    tick(10000);
    call.mockResolvedValueOnce(one).mockResolvedValueOnce(waitingAgain);
    engine.observe((await o.read())!);
    expect(engine.view().sea?.sailedMs).toBe(20000);
  } finally {
    o.stop();
    await engine.dispose();
  }
});
it("재시도 시각 전에는 제한된 조회를 반복하지 않는다", async () => {
  const { o, call, tick } = setup();
  call.mockRejectedValueOnce({ code: "rate_limited", retryAfterMs: 6000 });
  expect(await o.read()).toBeNull();
  tick(5000);
  expect(await o.read()).toBeNull();
  expect(call).toHaveBeenCalledTimes(1);
  tick(1000);
  call.mockResolvedValueOnce({ workspaces: [], truncated: true });
  expect((await o.read())?.partial).toBe(true);
  o.stop();
});
