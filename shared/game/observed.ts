import type { Clock } from "../schema";
import { slicesOf, type Interval, type Tick } from "./clock";
import { RULES } from "./rules";

export type Sample = {
  id: string; scope: string; state: "work" | "wait" | "end";
  since: number | null; marker: string | null; label: string; notifyEnd: boolean;
  interrupted?: boolean;
  // 원격·익명 작업을 셀 수 있는 상한. 첫 중단 또는 조회 경계 뒤의 첫 신호다.
  stopAt?: number;
  anonymousWork?: readonly string[];
  // 기준 뒤에 받은 불확실한 사건은 다음 조회에서 판단한다.
  uncertainAt?: number;
  transitions?: readonly { at: number; state: Sample["state"] }[];
};
export type Observation = {
  at: number; rows: Sample[]; partial: boolean;
  continuity: "initial" | "live" | "recover" | "reset";
  retry?: boolean;
};

/** 한 회차에서 확인된 구간만 정산한다. 누락된 행은 닫되 종료로 알리지 않는다. */
export function observed(clock: Clock, batch: Observation): Tick & { ended: string[] } {
  const a = clock.at, b = batch.at;
  if (b < a) return { clock, slices: [], ended: [] };
  const live = batch.continuity === "live";
  const count = (live || batch.continuity === "recover") && b - a <= RULES.maxGapMs;
  const agents: Clock["agents"] = {}, titles = { ...clock.titles };
  const intervals: Interval[] = [], ended: string[] = [];
  for (const r of batch.rows) {
    const old = clock.agents[r.id];
    const working = old?.pending.length === 0;
    const since = r.since;
    const deferred = (since ?? r.uncertainAt ?? b) > b;
    let state = deferred ? (working ? "work" : old ? "wait" : null) : r.state;
    let workedMs = 0;
    const credit = (start: number, end: number) => {
      if (end <= start) return;
      intervals.push({ start, end, agents: [r.id] });
      workedMs += end - start;
    };
    if (r.stopAt !== undefined) {
      if (count && live && working && !r.interrupted) credit(a, Math.min(b, r.stopAt));
      // 경계 전에 멈췄고 목록은 그 뒤의 상태라면 다음 회차까지 작업 중으로 잇지 않는다.
      if (deferred && r.stopAt <= b && old) state = "wait";
    } else if (count && live && !r.interrupted && r.transitions?.some((h) => h.at <= b)) {
      let start: number | null = working ? a : null;
      let listedAt = since !== null && since >= a && !deferred && !(since === a && r.state === "work" && old)
        ? since
        : null;
      let last: Sample["state"] | null = null;
      function change(at: number, next: Sample["state"]) {
        if (next === "work") start = at;
        else {
          if (start !== null) credit(start, at);
          start = null;
        }
        last = next;
      }
      for (const h of r.transitions) {
        if (h.at > b) break;
        if (h.at < a) {
          if (h.state !== "work" && (r.state !== "work" || since === null || since <= h.at)) start = null;
          continue;
        }
        if (listedAt !== null && listedAt <= h.at) {
          // 같은 시각에 상태가 충돌하면 일함으로 열지 않는다.
          if (listedAt !== h.at || r.state !== "work") change(listedAt, r.state);
          listedAt = null;
          if (r.state !== "work" && since === h.at && h.state === "work") continue;
        }
        if (h.at > a || h.state !== "work" || !old || working) change(h.at, h.state);
      }
      if (listedAt !== null) change(listedAt, r.state);
      if (deferred) state = last ?? state;
      // 다음 경계의 새 시작만으로 그 앞의 틈을 채우지 않는다.
      const workAtBoundary = deferred && last === null ? r.state !== "work" : state === "work";
      if (start !== null && workAtBoundary) credit(start, b);
    } else if (count && !r.interrupted) {
      if (deferred) {
        if (live && working && r.state !== "work" && r.uncertainAt === undefined) credit(a, b);
      } else if (r.state === "work") {
        const interrupted = r.transitions?.some((h) => h.state !== "work" && h.at <= b && (since === null || since <= h.at));
        if (!interrupted) {
          const same = working && old.turnId === r.marker && (live || r.marker !== null);
          // 대기 전으로 돌아간 시작 시각은 재개 근거가 아니다.
          if (same) credit(a, b);
          else if (since !== null && (since > a || (since === a && live && !old))) credit(since, b);
        }
      } else if (live && working) {
        credit(a, since ?? b);
      }
    }
    if (state === null || state === "end") {
      if (!deferred && live && old && r.notifyEnd) ended.push(r.id);
      continue;
    }
    titles[r.id] = r.label;
    agents[r.id] = {
      turnId: deferred ? old?.turnId ?? null : r.marker, workspaceId: r.scope, child: false,
      pending: state === "wait" ? ["waiting"] : [],
      workedMs: (old?.workedMs ?? 0) + workedMs,
    };
  }
  return { clock: { at: b, agents, titles }, slices: slicesOf(intervals), ended };
}
