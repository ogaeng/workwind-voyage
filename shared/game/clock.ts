import type { AgentClock, Clock, RunningAgent, Slice } from "../schema";
import { RULES } from "./rules";

export type Tick = { clock: Clock; slices: Slice[] };

export function emptyClock(now: number): Clock {
  return { at: now, agents: {}, titles: {} };
}

/** 지금 일하는 에이전트: 턴이 열려 있고 승인 기다림이 없는 ID. 정렬한다. */
export function working(c: Clock): string[] {
  return Object.keys(c.agents).filter((id) => c.agents[id].pending.length === 0).sort();
}

/** [at, now] 동안 일한 시간을 조각으로 센다. 잠들었던 틈이나 뒤로 간 시계는 세지 않고 at만 옮긴다. */
export function advance(c: Clock, now: number): Tick {
  if (now < c.at || now - c.at > RULES.maxGapMs) {
    return { clock: { ...c, at: now }, slices: [] };
  }
  const delta = now - c.at;
  if (delta === 0) return { clock: c, slices: [] };
  const w = working(c);
  if (w.length === 0) return { clock: { ...c, at: now }, slices: [] };
  const agents = { ...c.agents };
  for (const id of w) agents[id] = { ...agents[id], workedMs: agents[id].workedMs + delta };
  return { clock: { ...c, at: now, agents }, slices: [{ ms: delta, agents: w }] };
}

/** 앞 턴이 열려 있으면 버리고 새로 시작한다. 제목은 새 것이 올 때만 갱신한다. */
export function turnStarted(
  c: Clock,
  a: { agentId: string; turnId: string | null; title: string | null; workspaceId: string | null; child: boolean },
  now: number,
): Tick {
  const t = advance(c, now);
  const titles = { ...t.clock.titles };
  if (a.title !== null) titles[a.agentId] = a.title;
  else if (!(a.agentId in titles)) titles[a.agentId] = null;
  const agent: AgentClock = {
    turnId: a.turnId, workspaceId: a.workspaceId, child: a.child, workedMs: 0, pending: [],
  };
  return {
    clock: { ...t.clock, agents: { ...t.clock.agents, [a.agentId]: agent }, titles },
    slices: t.slices,
  };
}

/** 턴을 닫는다. 늦게 온 앞 턴의 끝(열린 turnId와 다르면)은 무시한다. */
export function turnEnded(c: Clock, agentId: string, turnId: string | null, now: number): Tick & { ended: AgentClock | null } {
  const t = advance(c, now);
  const open = t.clock.agents[agentId];
  if (open === undefined) return { ...t, ended: null };
  if (open.turnId !== null && turnId !== null && open.turnId !== turnId) return { ...t, ended: null };
  const agents = { ...t.clock.agents };
  delete agents[agentId];
  return { clock: { ...t.clock, agents }, slices: t.slices, ended: open };
}

export function permissionAsked(c: Clock, agentId: string, requestId: string, now: number): Tick {
  const t = advance(c, now);
  const a = t.clock.agents[agentId];
  if (a === undefined || a.pending.includes(requestId)) return t;
  return {
    clock: { ...t.clock, agents: { ...t.clock.agents, [agentId]: { ...a, pending: [...a.pending, requestId] } } },
    slices: t.slices,
  };
}

export function permissionAnswered(c: Clock, agentId: string, requestId: string, now: number): Tick {
  const t = advance(c, now);
  const a = t.clock.agents[agentId];
  if (a === undefined) return t;
  return {
    clock: { ...t.clock, agents: { ...t.clock.agents, [agentId]: { ...a, pending: a.pending.filter((id) => id !== requestId) } } },
    slices: t.slices,
  };
}

export type Interval = { start: number; end: number; agents: string[] };

/**
 * 다시 시작한 뒤 지금 돌고 있는 목록에 맞춘다. maxGapMs와 상관없이 [at, now]를 센다.
 * 같은 턴이면 틈 전체(승인을 기다리던 틈은 빼고), 다르면 startedAt부터 새로 세고, 목록에 없는 에이전트는 틈 없이 닫는다.
 * 겹친 구간은 시작 시각마다 나눠서 한 번만 센다.
 */
export function reconcile(c: Clock, running: RunningAgent[], now: number): Tick {
  const titles = { ...c.titles };
  const agents: Record<string, AgentClock> = {};
  const intervals: Interval[] = [];
  for (const r of running) {
    const id = r.agentId;
    if (r.title !== null) titles[id] = r.title;
    else if (!(id in titles)) titles[id] = null;
    const existing = c.agents[id];
    const pending = [...r.pending];
    const base = { turnId: r.turnId, workspaceId: r.workspaceId, child: r.child, pending };
    // 턴 번호를 모르던 쪽이 있으면, 마지막으로 센 때보다 먼저 시작한 턴이라야 같은 턴이다.
    const same = existing !== undefined && (existing.turnId === null || r.turnId === null
      ? r.startedAt <= c.at
      : existing.turnId === r.turnId);
    if (existing !== undefined && same) {
      // 승인을 기다리던 채로 끊겼으면 언제 풀렸는지 모른다. 그 틈은 세지 않는다.
      const sure = pending.length === 0 && existing.pending.length === 0;
      agents[id] = { ...base, workedMs: existing.workedMs + (sure ? Math.max(0, now - c.at) : 0) };
      if (sure && now > c.at) intervals.push({ start: c.at, end: now, agents: [id] });
    } else {
      agents[id] = { ...base, workedMs: pending.length === 0 ? Math.max(0, now - r.startedAt) : 0 };
      const start = Math.max(r.startedAt, c.at);
      if (pending.length === 0 && now > start) intervals.push({ start, end: now, agents: [id] });
    }
  }
  return { clock: { at: now, agents, titles }, slices: slicesOf(intervals) };
}

export function slicesOf(intervals: readonly Interval[]): Slice[] {
  const points = [...new Set(intervals.flatMap((iv) => [iv.start, iv.end]))].sort((a, b) => a - b);
  const slices: Slice[] = [];
  for (let i = 0; i + 1 < points.length; i++) {
    const lo = points[i];
    const hi = points[i + 1];
    const covering = intervals.filter((iv) => iv.start <= lo && hi <= iv.end).flatMap((iv) => iv.agents);
    if (covering.length === 0) continue;
    slices.push({ ms: hi - lo, agents: [...new Set(covering)].sort() });
  }
  return slices;
}
