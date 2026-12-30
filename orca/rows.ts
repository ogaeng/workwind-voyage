// Orca의 목록과 주 작업 사건을 정산용 행으로 바꾼다. 원본 ID·제목·경로는 밖으로 내보내지 않는다.
import { createHash } from "node:crypto";
import { z } from "zod";
import type { Sample } from "../shared/game/observed";

const state = z.enum(["working", "blocked", "waiting", "done"]);
const id = z
  .string()
  .nullish()
  .transform((v) => v || null);

const listSchema = z.object({ agents: z.array(z.unknown()) });
const rowSchema = z.object({ terminalId: id, sessionId: id, state, stateStartedAt: z.number() });
const eventSchema = z.object({
  workspaceListId: id,
  terminalId: id,
  sessionId: id,
  state,
  mainAgent: z.unknown().optional(),
});
const mainSchema = z.object({
  state,
  stateStartedAt: z.number().int().nonnegative(),
  outcome: z.unknown().optional(),
});

type Row = z.infer<typeof rowSchema>;

const stateOf = (s: Row["state"]): Sample["state"] => (s === "working" ? "work" : s === "done" ? "end" : "wait");

/** 사건은 목록과 대조할 때만 쓴다. 원본 ID와 원격 시각은 정산에 넘기지 않는다. */
export type StatusHint = {
  workspace: string | null;
  terminal: string | null;
  session: string | null;
  state: Sample["state"];
  at: number | null;
  reportedAt: number | null;
  receivedAt: number;
  outcome: unknown;
};

export function statusHint(raw: unknown, receivedAt: number): StatusHint | null {
  const parsed = eventSchema.safeParse(raw);
  if (!parsed.success) return null;
  const e = parsed.data;
  const main = mainSchema.safeParse(e.mainAgent);
  const confirmed = main.success && main.data.state === e.state ? main.data : null;
  return {
    workspace: e.workspaceListId,
    terminal: e.terminalId,
    session: e.sessionId,
    state: stateOf(e.state),
    at: confirmed && confirmed.stateStartedAt <= receivedAt ? confirmed.stateStartedAt : null,
    reportedAt: confirmed?.stateStartedAt ?? null,
    receivedAt,
    outcome: confirmed?.outcome,
  };
}

// JSON 배열로 묶어 값의 경계가 섞이지 않게 한다.
const hash = (...parts: (string | number | null)[]) => createHash("sha256").update(JSON.stringify(parts)).digest("hex");

const keyOf = (scope: string, r: Pick<Row, "terminalId" | "sessionId">) =>
  r.terminalId !== null
    ? hash("terminal", scope, r.terminalId, r.sessionId)
    : r.sessionId !== null
      ? hash("session", scope, r.sessionId)
      : null;

const differs = (a: string | null, b: string | null) => a !== null && b !== null && a !== b;

export function readRows(
  scope: { id: string; hostId: string | null },
  raw: unknown,
  hints: readonly StatusHint[],
  at: number,
  boundary = at,
  previousAnonymous?: ReadonlySet<string>,
): { rows: Sample[]; partial: boolean } {
  // 최상위 형식이 틀리면 던져서 조회 실패로 처리하게 한다.
  const { agents } = listSchema.parse(raw);
  // Orca는 50개에서 잘라도 표시하지 않는다.
  let partial = agents.length >= 50;

  const keyed = new Map<string, Row | null>();
  const anonymous: Row[] = [];
  for (const item of agents) {
    const parsed = rowSchema.safeParse(item);
    if (!parsed.success) {
      partial = true;
      continue;
    }
    const r = parsed.data;
    const key = keyOf(scope.id, r);
    if (key === null) {
      anonymous.push(r);
    } else {
      const prior = keyed.get(key);
      if (prior === undefined) keyed.set(key, r);
      else {
        if (prior) anonymous.push(prior);
        anonymous.push(r);
        keyed.set(key, null);
      }
    }
  }

  const space = hash("scope", scope.id);
  const sample = (rowId: string, s: Sample["state"], since: number | null): Sample => ({
    id: rowId,
    scope: space,
    state: s,
    since,
    marker: since === null ? null : hash("marker", rowId, s, since),
    label: rowId.slice(0, 6),
    notifyEnd: false,
  });

  const rows: Sample[] = [];
  function received(row: Sample, h: StatusHint) {
    if (h.receivedAt > boundary) row.uncertainAt = Math.min(row.uncertainAt ?? h.receivedAt, h.receivedAt);
    // 조회 뒤의 작업 중 신호는 이번 경계까지만 인정하고 다음 조회에서 다시 판단한다.
    if (h.state !== "work" || h.receivedAt > boundary) {
      row.stopAt = Math.min(row.stopAt ?? h.receivedAt, h.receivedAt);
    }
  }
  for (const [key, r] of keyed) {
    if (!r) continue;
    const local = scope.hostId === "local" || scope.hostId === null;
    const since = local && Number.isSafeInteger(r.stateStartedAt) && r.stateStartedAt >= 0 && r.stateStartedAt <= at
      ? r.stateStartedAt
      : null;
    const row = sample(key, stateOf(r.state), since);
    let transitions: Map<number, Sample["state"]> | undefined;
    let matchingEnd = false, conflictingEnd = false;
    for (const h of hints) {
      if (differs(h.workspace, scope.id) || differs(h.terminal, r.terminalId) || differs(h.session, r.sessionId)) continue;
      const sharedId = h.terminal === r.terminalId && r.terminalId !== null
        || h.session === r.sessionId && r.sessionId !== null;
      const exact = h.workspace === scope.id && h.terminal === r.terminalId && h.session === r.sessionId;
      // 원격 시각은 동일한 종료인지 대조할 때만 쓴다.
      const endAt = local ? h.at : h.reportedAt;
      if (h.workspace === scope.id && sharedId && row.state === "end" && h.state === "end"
        && endAt !== null && endAt >= r.stateStartedAt) {
        if (endAt === r.stateStartedAt && (h.outcome === "success" || h.outcome === "failure")) matchingEnd = true;
        else conflictingEnd = true;
      }
      if (!exact || since === null || h.at === null) {
        if (exact && since === null) received(row, h);
        else if (exact && h.state !== "work" && h.state === row.state
          && (h.reportedAt === null || h.reportedAt === r.stateStartedAt)) {
          row.since = Math.min(row.since ?? h.receivedAt, h.receivedAt);
        } else if (h.receivedAt > boundary) row.uncertainAt = Math.min(row.uncertainAt ?? h.receivedAt, h.receivedAt);
        else if (h.state !== "work") row.interrupted = true;
        continue;
      }
      // 끝나거나 기다리는 목록 행 뒤에 온 신호로 일을 다시 열지 않는다.
      if (row.state !== "work" && h.at > since) continue;
      if (h.at === since && (h.state === row.state || h.state === "work")) continue;
      transitions ??= new Map();
      const prior = transitions.get(h.at);
      if (prior === undefined || prior === "work" || h.state === "wait") transitions.set(h.at, h.state);
    }
    row.notifyEnd = matchingEnd && !conflictingEnd;
    if (transitions) {
      row.transitions = Array.from(transitions, ([at, state]) => ({ at, state })).sort((a, b) => a.at - b.at);
    }
    rows.push(row);
  }

  if (anonymous.length > 0) {
    const states = anonymous.map((r) => stateOf(r.state));
    const merged = states.includes("work") ? "work" : states.includes("wait") ? "wait" : "end";
    const row = sample(hash("anonymous", scope.id), merged, null);
    // 시각은 서로 같은지 확인하는 표지로만 쓴다. 원격 시계로 시간을 계산하지 않는다.
    const work = anonymous.filter(r => r.state === "working" && Number.isSafeInteger(r.stateStartedAt) && r.stateStartedAt >= 0)
      .map(r => hash("anonymous-work", space, r.terminalId, r.sessionId, r.stateStartedAt));
    const continuing = work.some(marker => previousAnonymous?.has(marker)) && states.includes("end");
    for (const h of hints) {
      if (differs(h.workspace, scope.id)) continue;
      if (h.workspace === scope.id && (h.terminal || h.session)
        && keyed.get(keyOf(scope.id, { terminalId: h.terminal, sessionId: h.session })!)) continue;
      if (h.workspace === scope.id) {
        if (h.state !== "end" || !continuing) received(row, h);
      } else if (h.receivedAt > boundary) row.uncertainAt = Math.min(row.uncertainAt ?? h.receivedAt, h.receivedAt);
      else if (h.state !== "work") row.interrupted = true;
    }
    // 조회 도중 나타난 작업은 앞선 경계에서도 일했다는 근거가 아니다.
    if (work.length) row.anonymousWork = row.uncertainAt === undefined ? work : work.filter(m => previousAnonymous?.has(m));
    rows.push(row);
  }
  return { rows, partial };
}
