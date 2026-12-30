import { it, expect } from "vitest";
import { readRows, statusHint } from "../../orca/rows";
import { observed } from "../../shared/game/observed";
const space = { id: "/private/dummy", hostId: "local" };
const a = {
  terminalId: "private-terminal",
  sessionId: "private-session",
  title: "private-title",
  state: "working",
  stateStartedAt: 300,
};
const row = (over: Partial<typeof a> = {}) => readRows(space, { agents: [{ ...a, ...over }] }, [], 1000).rows[0];
it("작업공간과 세션을 구분하지만 작업 정보는 남기지 않는다", () => {
  const r = row();
  expect(JSON.stringify(r)).not.toContain("private");
  expect(r.label).toBe(r.id.slice(0, 6));
  expect(r.state).toBe("work");
  expect(r.id).not.toBe(row({ sessionId: "next" }).id);
  expect(r.id).not.toBe(readRows({ ...space, id: "else" }, { agents: [a] }, [], 1000).rows[0].id);
  expect(row({ stateStartedAt: 1001 }).since).toBeNull();
  expect(readRows({ ...space, hostId: "ssh:fake" }, { agents: [a] }, [], 1000).rows[0].marker).toBeNull();
  expect(readRows({ ...space, hostId: null }, { agents: [a] }, [], 1000).rows[0].since).toBe(300);
  for (const state of ["waiting", "blocked"]) expect(row({ state }).state).toBe("wait");
});
it.each([26000, 27000])("시계 정정 뒤 로컬 종료 시각이 일치할 때만 수신까지 센다: %i", reportedAt => {
  const first = observed({ at: 1000, agents: {}, titles: {} }, {
    ...readRows(space, { agents: [a] }, [], 1000), at: 1000, continuity: "initial",
  });
  const done = { ...a, state: "done", stateStartedAt: 26000 };
  const hint = statusHint({ ...done, workspaceListId: space.id, mainAgent: { ...done, stateStartedAt: reportedAt } }, 25000)!;
  const batch = readRows(space, { agents: [done] }, [hint], 30000);
  const tick = observed(first.clock, { ...batch, at: 30000, continuity: "live" });
  expect(tick.slices.map(s => s.ms)).toEqual(reportedAt === 26000 ? [24000] : []);
});
it.each(["done", "waiting"])("원격 %s는 수신 시각에 닫고 다른 익명 작업은 계속 센다", (state) => {
  const remote = { ...space, hostId: "ssh:test" };
  const chat = { ...a, terminalId: null, sessionId: null };
  const initial = readRows(remote, { agents: [a, chat] }, [], 0);
  const first = observed({ at: 0, agents: {}, titles: {} }, { ...initial, at: 0, continuity: "initial" });
  const last = { ...a, state, stateStartedAt: 900000 };
  const event = { ...last, workspaceListId: space.id, mainAgent: { ...last, outcome: "success" } };
  const batch = readRows(remote, { agents: [last, chat] }, [statusHint(event, 25000)!, statusHint(event, 26000)!], 30000);
  const tick = observed(first.clock, { ...batch, at: 30000, continuity: "live" });
  const [task, other] = initial.rows;
  expect(tick.slices).toEqual([
    { ms: 25000, agents: [task.id, other.id].sort() },
    { ms: 5000, agents: [other.id] },
  ]);
  expect(tick.ended).toEqual(state === "done" ? [task.id] : []);
});
it.each(["done", "waiting"])("원격 %s 뒤 새 작업이 보이면 첫 수신까지만 센다", state => {
  const remote = { ...space, hostId: "ssh:test" };
  const agents = [a];
  const first = observed({ at: 0, agents: {}, titles: {} }, {
    ...readRows(remote, { agents }, [], 0), at: 0, continuity: "initial",
  });
  const event = { ...a, state, workspaceListId: space.id };
  const hints = [statusHint(event, 25000)!, statusHint(event, 26000)!];
  const t = observed(first.clock, { ...readRows(remote, { agents }, hints, 30000), at: 30000, continuity: "live" });
  expect(t.slices).toEqual([{ ms: 25000, agents: Object.keys(first.clock.agents) }]);
  expect(t.ended).toEqual([]);
});
it.each(["working", "done"])("원격 대기 직후 조회 중 종료, 목록 %s: 대기 시작까지만 센다", state => {
  const remote = { ...space, hostId: "ssh:test" };
  const first = observed({ at: 0, agents: {}, titles: {} }, {
    ...readRows(remote, { agents: [a] }, [], 0), at: 0, continuity: "initial",
  });
  const hint = (state: string, at: number) => statusHint({ ...a, state, workspaceListId: space.id }, at)!;
  const done = hint("done", 25500);
  const list = { agents: [{ ...a, state }] };
  const mid = observed(first.clock, {
    ...readRows(remote, list, [hint("waiting", 25000), done], 26000, 25000), at: 25000, continuity: "live",
  });
  expect(mid.slices.map(s => s.ms)).toEqual([25000]);
  const end = observed(mid.clock, { ...readRows(remote, list, [done], 26000), at: 26000, continuity: "live" });
  expect(end.slices).toEqual([]);
});
it("익명과 충돌, 잘린 목록과 잘못된 행", () => {
  const chat = { ...a, terminalId: null, sessionId: null };
  const read = (agents: unknown[]) => readRows(space, { agents }, [], 1000);
  expect(read([chat, chat]).rows).toMatchObject([{ marker: null, notifyEnd: false }]);
  expect(read([{ ...chat, sessionId: "s" }]).rows[0].marker).not.toBeNull();
  expect(read([a, a]).rows).toMatchObject([{ marker: null }]);
  expect(read([a, {}]).partial).toBe(true);
  expect(() => readRows(space, {}, [], 1000)).toThrow();
  for (const n of [49, 50, 51])
    expect(read(Array.from({ length: n }, (_, i) => ({ ...a, terminalId: String(i) }))).partial).toBe(n >= 50);
});
it("확실한 주 작업이 끝난 경우에만 알린다", () => {
  for (const outcome of ["success", "failure", "cancellation", "unconfirmed", "interruption", "superseded"]) {
    const done = { ...a, state: "done", stateStartedAt: 800 };
    const h = statusHint({
      ...done,
      workspaceListId: space.id,
      workspaceId: "x",
      paneKey: "p",
      receivedAt: 801,
      mainAgent: { state: "done", outcome, stateStartedAt: 800 },
    }, 801)!;
    const result = (r: unknown) => readRows(space, { agents: [r] }, [h], 1000).rows[0].notifyEnd;
    expect(result(done)).toBe(["success", "failure"].includes(outcome));
    expect(result(a)).toBe(false);
    expect(result({ ...done, sessionId: "changed" })).toBe(false);
    expect(result({ ...done, stateStartedAt: 940 })).toBe(false);
  }
});
