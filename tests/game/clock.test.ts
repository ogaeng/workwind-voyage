import { describe, expect, it } from "vitest";
import {
  advance, emptyClock, permissionAnswered, permissionAsked, reconcile, turnEnded, turnStarted, working,
} from "../../shared/game/clock";
import type { Clock, RunningAgent, Slice } from "../../shared/schema";

const s = (n: number) => n * 1000;
const start = (c: Clock, agentId: string, sec: number, o: { turnId?: string | null; title?: string | null } = {}) =>
  turnStarted(c, { agentId, turnId: o.turnId ?? null, title: o.title ?? null, workspaceId: "w", child: false }, s(sec));
const running = (agentId: string, startedSec: number, o: Partial<RunningAgent> = {}): RunningAgent => ({
  agentId, turnId: "t1", startedAt: s(startedSec), title: null, workspaceId: "w", child: false, pending: [], ...o,
});
/** 이웃한 조각의 에이전트가 같으면 합쳐서 비교한다. 0짜리 조각은 없어야 한다. */
const sum = (slices: Slice[]) => {
  const out: [string, number][] = [];
  for (const x of slices) {
    expect(x.ms).toBeGreaterThan(0);
    const key = x.agents.join("+");
    const last = out[out.length - 1];
    if (last && last[0] === key) last[1] += x.ms / 1000;
    else out.push([key, x.ms / 1000]);
  }
  return out;
};
const freeze = <T>(v: T): T => {
  if (v && typeof v === "object") { Object.values(v).forEach(freeze); Object.freeze(v); }
  return v;
};

describe("일한 시간", () => {
  it("양쪽 턴 번호가 없으면 시작 시각으로만 이어 센다", () => {
    const c = start(emptyClock(0), "A", 100).clock;
    const work = (at: number) => sum(reconcile(c, [running("A", at, { turnId: null })], s(300)).slices);
    expect(work(250)).toEqual([["A", 50]]);
    expect(work(Infinity)).toEqual([]);
    expect(work(100)).toEqual([["A", 200]]);
  });
  it("겹친 시간은 한 번만 센다", () => {
    const all: Slice[] = [];
    let r = start(emptyClock(0), "A", 0);
    all.push(...r.slices);
    r = start(r.clock, "B", 10); all.push(...r.slices);
    expect(working(r.clock)).toEqual(["A", "B"]);
    const a = turnEnded(r.clock, "A", null, s(30)); all.push(...a.slices);
    const b = turnEnded(a.clock, "B", null, s(40)); all.push(...b.slices);
    expect(sum(all)).toEqual([["A", 10], ["A+B", 20], ["B", 10]]);
    expect(a.ended?.workedMs).toBe(s(30));
    expect(b.ended?.workedMs).toBe(s(30));
    expect(working(b.clock)).toEqual([]);
  });
  it("에이전트 ID는 정렬한다", () => {
    let c = start(emptyClock(0), "B", 0).clock;
    c = start(c, "A", 0).clock;
    expect(advance(c, s(5)).slices).toEqual([{ ms: s(5), agents: ["A", "B"] }]);
  });
  it("승인을 기다린 시간은 뺀다", () => {
    const all: Slice[] = [];
    let r = start(emptyClock(0), "A", 0);
    r = permissionAsked(r.clock, "A", "r1", s(10)); all.push(...r.slices);
    expect(working(r.clock)).toEqual([]);
    r = permissionAnswered(r.clock, "A", "r1", s(40)); all.push(...r.slices);
    const e = turnEnded(r.clock, "A", null, s(50)); all.push(...e.slices);
    expect(sum(all)).toEqual([["A", 20]]);
    expect(e.ended?.workedMs).toBe(s(20));
  });
  it("요청이 둘이면 둘 다 답해야 다시 일한다", () => {
    let c = start(emptyClock(0), "A", 0).clock;
    c = permissionAsked(c, "A", "r1", s(1)).clock;
    c = permissionAsked(c, "A", "r2", s(2)).clock;
    c = permissionAsked(c, "A", "r2", s(2)).clock; // 같은 요청이 두 번 와도 하나다
    c = permissionAnswered(c, "A", "r1", s(3)).clock;
    expect(working(c)).toEqual([]);
    c = permissionAnswered(c, "A", "r2", s(4)).clock;
    expect(working(c)).toEqual(["A"]);
  });
  it("잠들었다 깨면 그 틈은 세지 않는다", () => {
    const r = advance(start(emptyClock(0), "A", 0).clock, s(121));
    expect(r.slices).toEqual([]);
    expect(r.clock.at).toBe(s(121));
    expect(r.clock.agents.A.workedMs).toBe(0);
    expect(sum(advance(r.clock, s(131)).slices)).toEqual([["A", 10]]);
  });
  it("딱 120초까지는 센다", () => {
    expect(sum(advance(start(emptyClock(0), "A", 0).clock, s(120)).slices)).toEqual([["A", 120]]);
  });
  it("시계가 뒤로 가면 세지 않고 맞춘다", () => {
    const r = advance(start(emptyClock(s(100)), "A", 100).clock, s(50));
    expect(r.slices).toEqual([]);
    expect(r.clock.at).toBe(s(50));
  });
  it("일하는 에이전트가 없으면 조각이 없다", () => {
    const r = advance(emptyClock(0), s(10));
    expect(r.slices).toEqual([]);
    expect(r.clock.at).toBe(s(10));
  });
  it("늦게 온 앞 턴의 끝은 무시한다", () => {
    let c = start(emptyClock(0), "A", 0, { turnId: "t1" }).clock;
    c = start(c, "A", 10, { turnId: "t2" }).clock;
    expect(c.agents.A.workedMs).toBe(0); // 새 턴은 0부터
    const r = turnEnded(c, "A", "t1", s(15));
    expect(r.ended).toBeNull();
    expect(working(r.clock)).toEqual(["A"]);
    expect(sum(r.slices)).toEqual([["A", 5]]);
    expect(turnEnded(r.clock, "A", "t2", s(20)).ended?.workedMs).toBe(s(10));
  });
  it("turnId가 한쪽이라도 없으면 같은 턴으로 본다", () => {
    const c = start(emptyClock(0), "A", 0, { turnId: "t1" }).clock;
    expect(turnEnded(c, "A", null, s(5)).ended?.workedMs).toBe(s(5));
  });
  it("모르는 에이전트의 끝과 답은 그대로 둔다", () => {
    const c = emptyClock(0);
    expect(turnEnded(c, "X", null, 0)).toEqual({ clock: c, slices: [], ended: null });
    expect(permissionAsked(c, "X", "r", 0)).toEqual({ clock: c, slices: [] });
    expect(permissionAnswered(c, "X", "r", 0)).toEqual({ clock: c, slices: [] });
  });
  it("받은 상태를 고치지 않는다", () => {
    const c = freeze(start(emptyClock(0), "A", 0, { turnId: "t1" }).clock);
    const list = freeze([running("A", 0), running("B", 0)]);
    expect(() => {
      advance(c, s(5)); start(c, "B", 5); permissionAsked(c, "A", "r", s(5)); turnEnded(c, "A", null, s(5)); reconcile(c, list, s(5));
    }).not.toThrow();
  });
});

describe("제목", () => {
  it("턴이 끝나도 남고, null은 알던 제목을 지우지 않는다", () => {
    let c = start(emptyClock(0), "A", 0, { title: "로그인" }).clock;
    c = turnEnded(c, "A", null, s(1)).clock;
    expect(c.titles.A).toBe("로그인");
    c = start(c, "A", 2).clock;
    expect(c.titles.A).toBe("로그인");
    c = reconcile(c, [running("A", 2)], s(3)).clock;
    expect(c.titles.A).toBe("로그인");
    c = reconcile(c, [running("A", 2, { title: "로그인 정리" })], s(4)).clock;
    expect(c.titles.A).toBe("로그인 정리");
  });
  it("제목을 모르면 null로 적는다", () => expect(start(emptyClock(0), "A", 0).clock.titles).toEqual({ A: null }));
});

describe("다시 시작한 뒤 맞추기", () => {
  const open = () => advance(start(emptyClock(s(90)), "A", 90, { turnId: "t1" }).clock, s(100)).clock;
  it("같은 턴이 돌고 있으면 틈을 모두 센다", () => {
    const r = reconcile(open(), [running("A", 90)], s(300));
    expect(sum(r.slices)).toEqual([["A", 200]]);
    expect(r.clock.at).toBe(s(300));
    expect(r.clock.agents.A.workedMs).toBe(s(210));
  });
  it("새로 발견한 턴은 시작한 때부터 센다", () => {
    const r = reconcile(emptyClock(s(100)), [running("A", 250)], s(300));
    expect(sum(r.slices)).toEqual([["A", 50]]);
    expect(r.clock.agents.A.workedMs).toBe(s(50));
  });
  it("마지막 저장보다 먼저 시작한 새 턴은 저장한 때부터 세되 workedMs는 시작부터다", () => {
    const r = reconcile(emptyClock(s(100)), [running("A", 40)], s(300));
    expect(sum(r.slices)).toEqual([["A", 200]]);
    expect(r.clock.agents.A.workedMs).toBe(s(260));
  });
  it("다른 턴으로 바뀌었으면 새로 발견한 턴이다", () => {
    const r = reconcile(open(), [running("A", 250, { turnId: "t2" })], s(300));
    expect(sum(r.slices)).toEqual([["A", 50]]);
    expect(r.clock.agents.A).toMatchObject({ turnId: "t2", workedMs: s(50) });
  });
  it("겹친 틈은 나누어 한 번만 센다", () => {
    const r = reconcile(open(), [running("A", 90), running("B", 250, { turnId: "b1" })], s(300));
    expect(sum(r.slices)).toEqual([["A", 150], ["A+B", 50]]);
  });
  it("사라진 에이전트는 닫는다", () => {
    const r = reconcile(open(), [], s(300));
    expect(r.slices).toEqual([]);
    expect(r.clock.agents).toEqual({});
  });
  it("승인을 기다리는 에이전트의 틈은 세지 않는다", () => {
    const r = reconcile(open(), [running("A", 90, { pending: ["r1"] })], s(300));
    expect(r.slices).toEqual([]);
    expect(r.clock.agents.A).toMatchObject({ pending: ["r1"], workedMs: s(10) });
    expect(working(r.clock)).toEqual([]);
  });
  it("새로 발견한 턴이 승인을 기다리는 중이면 그 틈도 세지 않는다", () => {
    const r = reconcile(emptyClock(s(100)), [running("A", 250, { pending: ["r1"] })], s(300));
    expect(r.slices).toEqual([]);
    expect(working(r.clock)).toEqual([]);
  });
  it("승인을 기다리다 꺼진 사이에 풀렸으면, 언제 풀렸는지 모르니 그 틈은 세지 않는다", () => {
    const asked = permissionAsked(open(), "A", "r1", s(100)).clock;
    const r = reconcile(asked, [running("A", 90)], s(1900));
    expect(r.slices).toEqual([]);
    expect(r.clock.agents.A).toMatchObject({ pending: [], workedMs: s(10) });
  });
  it("승인을 기다리는 채로 발견한 턴은 기다린 시간을 일한 시간으로 적지 않는다", () => {
    expect(reconcile(emptyClock(s(100)), [running("A", 200, { pending: ["r1"] })], s(3800)).clock.agents.A.workedMs).toBe(0);
  });
  it("턴 번호를 나중에 알게 되어도 그 전에 시작했으면 같은 턴이다", () => {
    const c = advance(start(emptyClock(s(90)), "A", 90).clock, s(100)).clock;
    expect(reconcile(c, [running("A", 40)], s(110)).clock.agents.A).toMatchObject({ turnId: "t1", workedMs: s(20) });
    expect(reconcile(c, [running("A", 105)], s(110)).clock.agents.A.workedMs).toBe(s(5));
  });
  it("시계가 뒤로 갔거나 시작 시각이 미래여도 음수가 없다", () => {
    const back = reconcile(open(), [running("A", 90)], s(50));
    expect(back.slices).toEqual([]);
    expect(back.clock.at).toBe(s(50));
    const future = reconcile(emptyClock(s(100)), [running("A", 400)], s(300));
    expect(future.slices).toEqual([]);
    expect(future.clock.agents.A.workedMs).toBe(0);
  });
});
