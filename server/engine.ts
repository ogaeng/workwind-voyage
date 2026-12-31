import { randomUUID } from "node:crypto";
import { applyAction, freshGame } from "../shared/game/act";
import {
  advance, emptyClock, permissionAsked as clockAsked, permissionAnswered as clockAnswered,
  reconcile as reconcileClock, turnEnded as clockTurnEnded, turnStarted as clockTurnStarted,
  working, type Tick,
} from "../shared/game/clock";
import { noticeCleared, noticeEnded } from "../shared/game/notices";
import { observed, type Observation } from "../shared/game/observed";
import { canRetire, succeed, type RetireAsk } from "../shared/game/retire";
import { RULES } from "../shared/game/rules";
import { addWork, msToNext } from "../shared/game/voyage";
import { makeView } from "../shared/game/view";
import type { RuleCatalog } from "../shared/content/types";
import type { Snapshot } from "../shared/messages";
import type { Action, Clock, Game, Notice, Past, RunningAgent, SavedState, Tales, View } from "../shared/schema";
import type { Loaded, Saver } from "./store";

export type EngineDeps = {
  timeMode?: "hooks" | "observed";
  saver: Saver;
  cat: RuleCatalog;
  now(): number;
  seed(): number;
  /** 돌려주는 함수는 타이머를 없앤다. */
  setTimer(fn: () => void, ms: number): () => void;
};

/** 행동과 은퇴의 답. 실행은 epoch으로, 같은 실행 안에서는 화면을 만든 순서로 구별한다. 저장하지 않는다. */
export type Reply = Snapshot & { ok: boolean };

export type Engine = {
  /** 실행 UUID. capture()가 만드는 Snapshot의 epoch과 같다. */
  readonly epoch: string;
  now(): number;
  /** 목록 응답을 기다리는 동안 타이머가 아직 처리하지 않은 훅을 앞지르지 않게 한다. */
  boundHooks(at?: number): void;
  pendingForTurn(id: string, turnId: string | null): string[] | undefined;
  observe(batch: Observation): boolean;
  nextObservationMs(): number;
  turnStarted(a: { agentId: string; turnId: string | null; title: string | null; workspaceId: string | null; child: boolean }, at?: number): void;
  turnEnded(agentId: string, turnId: string | null, outcome: "completed" | "failed" | "canceled", at?: number): void;
  permissionAsked(agentId: string, requestId: string, at?: number): void;
  permissionAnswered(agentId: string, requestId: string, at?: number): void;
  reconcile(running: RunningAgent[], at?: number): void;
  titled(titles: Record<string, string | null>): void;
  act(a: Action, revision: number): Reply;
  /** 은퇴한다. 확인과 잠금과 저장 시작은 바로 하고, 저장이 끝난 것을 확인한 뒤에 다음 선장으로 바꾼다. */
  retire(a: RetireAsk, revision: number): Promise<Reply>;
  seen(agentId: string): void;
  view(): View;
  capture(): Snapshot;
  busy(): boolean;
  subscribe(fn: (s: Snapshot) => void): () => void;
  saveResult(ok: boolean): void;
  /** 마지막 저장을 맡기고 멈춘다. 은퇴 중이면 그것이 끝나 마지막 저장을 맡길 때까지 기다린다. */
  dispose(): Promise<void>;
};

export function createEngine(loaded: Loaded, deps: EngineDeps): Engine {
  let game: Game = loaded.state ? loaded.state.game : freshGame(deps.seed(), [], { cat: deps.cat, now: deps.now() });
  let codex: string[] = loaded.state ? loaded.state.codex : [];
  let tales: Tales = loaded.state ? loaded.state.tales : {};
  let captains: Past[] = loaded.state ? loaded.state.captains : [];
  let clock: Clock = loaded.state ? loaded.state.clock : emptyClock(deps.now());
  let notices: Notice[] = loaded.state ? loaded.state.notices : [];
  let saveFailed = false;
  let retireFailed = false;
  /** 은퇴의 저장이 끝나기를 기다리는 중이면 그 일. 그동안 보통 저장을 맡기지 않는다. 지난 선장의 저장이 새 선장의 파일을 덮으면 안 된다. */
  let handing: Promise<void> | null = null;
  /** 불러온 시계에 열린 턴이 있으면 첫 맞추기가 올 때까지 기다린다. */
  let waiting = loaded.state !== null && Object.keys(loaded.state.clock.agents).length > 0;
  let reconciled = false;
  /** 끈 뒤에 늦게 끝난 일이 저장이나 타이머를 되살리지 않게 한다. */
  let disposed = false;
  let cancelTimer: (() => void) | null = null;
  const watchers = new Set<(s: Snapshot) => void>();
  let order = 0;
  /** 실행마다 새 UUID. 재시작 전의 행동과 지금 화면을 가른다. */
  const epoch = randomUUID();

  /** 시계 결과를 반영한다. 조각은 버리지 않고 게임에 넣는다. */
  function apply(t: Tick): void {
    clock = t.clock;
    if (t.slices.length > 0) game = addWork(game, t.slices);
  }

  let hookLimit: number | undefined;
  function boundHooks(at?: number): void {
    hookLimit = at;
    if (!disposed && cancelTimer === null) armTimer();
  }

  function pendingForTurn(id: string, turnId: string | null): string[] | undefined {
    const agent = clock.agents[id];
    return turnId !== null && agent?.turnId === turnId ? agent.pending : undefined;
  }

  /** 시간을 흘린다. */
  function pass(at = deps.now()): void {
    if (deps.timeMode === "observed") return;
    // 맞추기 전이고 열린 턴이 없으면 셀 것이 없다. 시계를 옮기면 꺼져 있던 동안 시작한 턴의 시간이 사라진다.
    if (!reconciled && !busy()) return;
    apply(advance(clock, hookLimit === undefined ? at : Math.min(at, hookLimit)));
  }

  /** 관측 모드는 예전 저장에서도 행 ID만 보낸다. */
  function titleOf(agentId: string): string | null {
    if (deps.timeMode === "observed") return agentId.slice(0, 6);
    const raw = clock.titles[agentId];
    return raw == null || raw.trim() === "" ? null : raw;
  }

  function build(): View {
    const w = waiting ? [] : working(clock);
    const out: View["notices"] = [];
    if (!waiting) {
      for (const id of Object.keys(clock.agents).sort()) {
        if (clock.agents[id].pending.length > 0) out.push({ agentId: id, title: titleOf(id), kind: "asking" });
      }
    }
    for (const n of notices) out.push({ agentId: n.agentId, title: titleOf(n.agentId), kind: "done" });
    return makeView(game, {
      cat: deps.cat,
      blowing: !waiting && w.length > 0,
      codex,
      notices: out,
      // 은퇴 화면은 답을 기다리고 있으므로 은퇴가 안 됐다는 말이 먼저다. 저장이 안 된다는 말과 확인할 것도 거기에 함께 적혀 있다.
      problem: retireFailed ? { kind: "retire" } : saveFailed ? { kind: "unsaved" } : loaded.problem,
      readOnly: loaded.readOnly,
      captains,
      tales,
      now: deps.now(),
    });
  }

  // 약속이 풀릴 때가 아니라 화면을 만들 때 번호를 붙인다. 알림은 시계를 다시 흘리지 않는다.
  function capture(v: View = view()): Snapshot {
    return { epoch, view: v, order: ++order };
  }

  function notify(): void {
    if (watchers.size === 0) return;
    const current = capture(build());
    for (const fn of [...watchers]) {
      try { fn(current); } catch { /* 한 구독자의 예외가 나머지를 막지 않는다 */ }
    }
  }

  function armTimer(): void {
    if (deps.timeMode === "observed") return;
    if (cancelTimer !== null) { cancelTimer(); cancelTimer = null; }
    // 훅까지 이미 처리했다면 다음 훅을 적용하거나 제한을 풀 때 다시 예약한다.
    if (waiting || (hookLimit !== undefined && clock.at >= hookLimit) || working(clock).length === 0) return;
    const next = msToNext(game);
    const ms = Math.min(next ?? RULES.tickMs, RULES.tickMs);
    cancelTimer = deps.setTimer(() => { pass(); commit(); }, ms);
  }

  /** 더 쓸 일이 없는 제목은 지운다. 시계에 열려 있거나, 항해를 밀거나, 알림에 있는 에이전트만 남긴다. */
  function pruneTitles(): void {
    const keep = new Set<string>(Object.keys(clock.agents));
    for (const id of game.helpers) keep.add(id);
    for (const n of notices) keep.add(n.agentId);
    const titles = { ...clock.titles };
    let pruned = false;
    for (const id of Object.keys(titles)) if (!keep.has(id)) { delete titles[id]; pruned = true; }
    if (pruned) clock = { ...clock, titles };
  }

  /** 지금 저장할 것. */
  function snapshot(): SavedState {
    return { version: 5, game, codex, tales, captains, clock, notices };
  }

  function commit(resetTimer = true): void {
    pruneTitles();
    if (!loaded.readOnly && handing === null) deps.saver.save(snapshot());
    notify();
    if (resetTimer) armTimer();
  }

  function turnStarted(a: { agentId: string; turnId: string | null; title: string | null; workspaceId: string | null; child: boolean }, at = deps.now()): void {
    if (waiting || disposed) return; // 맞추기 전에는 저장한 시계를 건드리지 않는다. 지금 상태는 목록이 알려 준다.
    apply(clockTurnStarted(clock, a, at));
    notices = noticeCleared(notices, a.agentId);
    commit();
  }

  function turnEnded(agentId: string, turnId: string | null, outcome: "completed" | "failed" | "canceled", at = deps.now()): void {
    if (waiting || disposed) return; // 맞추기 전에는 저장한 시계를 건드리지 않는다. 지금 상태는 목록이 알려 준다.
    const t = clockTurnEnded(clock, agentId, turnId, at);
    apply(t);
    if (t.ended === null) { commit(); return; }
    // 배를 민 에이전트가 끝났다는 소식. 취소와 하위 에이전트는 알리지 않는다.
    if (outcome !== "canceled" && !t.ended.child && game.helpers.includes(agentId)) {
      notices = noticeEnded(notices, agentId, at);
    }
    commit();
  }

  function permissionAsked(agentId: string, requestId: string, at = deps.now()): void {
    if (waiting || disposed) return; // 맞추기 전에는 저장한 시계를 건드리지 않는다. 지금 상태는 목록이 알려 준다.
    apply(clockAsked(clock, agentId, requestId, at));
    commit();
  }

  function permissionAnswered(agentId: string, requestId: string, at = deps.now()): void {
    if (waiting || disposed) return; // 맞추기 전에는 저장한 시계를 건드리지 않는다. 지금 상태는 목록이 알려 준다.
    apply(clockAnswered(clock, agentId, requestId, at));
    commit();
  }

  function reconcile(running: RunningAgent[], at = deps.now()): void {
    if (disposed) return;
    // 두 번째 맞추기부터는 먼저 시간을 흘린다. 잠든 틈은 여기서 걸러진다.
    if (reconciled) pass(at);
    reconciled = true;
    waiting = false;
    apply(reconcileClock(clock, running, at));
    for (const r of running) notices = noticeCleared(notices, r.agentId);
    commit();
  }

  function observe(batch: Observation): boolean {
    if (disposed || deps.timeMode !== "observed") return false;
    if (batch.at < clock.at) {
      // 늦게 도착한 응답과 실제 시계 정정을 구분한다.
      const now = deps.now();
      if (clock.at - now <= RULES.maxGapMs || batch.at > now || now - batch.at > RULES.maxGapMs) return false;
      clock = { ...emptyClock(batch.at), titles: clock.titles };
      batch = { ...batch, continuity: "reset" };
    }
    const t = observed(clock, !reconciled && !loaded.state ? { ...batch, continuity: "initial" } : batch);
    apply(t);
    waiting = false;
    reconciled = true;
    notices = notices.filter(n => !clock.agents[n.agentId]);
    for (const id of t.ended) {
      if (game.helpers.includes(id)) notices = noticeEnded(notices, id, batch.at);
    }
    commit();
    return true;
  }

  function nextObservationMs(): number {
    if (!busy()) return 300_000;
    const next = working(clock).length ? msToNext(game) : null;
    return Math.min(next ?? RULES.tickMs, RULES.tickMs);
  }

  function titled(titles: Record<string, string | null>): void {
    if (disposed) return;
    const next = { ...clock.titles };
    let changed = false;
    for (const [id, title] of Object.entries(titles)) {
      if (!(id in clock.titles) || title === null || clock.titles[id] === title) continue;
      next[id] = title;
      changed = true;
    }
    if (!changed) return;
    clock = { ...clock, titles: next };
    commit(false); // 늦게 온 제목 때문에 이미 예약한 입항 시각을 미루지 않는다.
  }

  function act(a: Action, revision: number): Reply {
    if (loaded.readOnly || disposed || handing !== null) return { ok: false, ...capture() };
    if (!waiting) pass();
    const before = game;
    const next = applyAction(game, a, revision, { cat: deps.cat, now: deps.now(), tales, past: captains });
    if (next === before) return { ok: false, ...capture() };
    game = next;
    retireFailed = false;
    // 새로 찾은 것을 도감에 뒤에 붙인다. 겹치는 것은 넣지 않는다.
    const known = new Set(codex);
    for (const id of game.found) {
      if (!known.has(id)) { known.add(id); codex = [...codex, id]; }
    }
    // 들은 사연도 선장이 바뀌어도 남는 자리에 옮겨 적는다.
    for (const m of game.crew) if (m.tale > (tales[m.id] ?? 0)) tales = { ...tales, [m.id]: m.tale };
    if (a.type === "depart" || a.type === "explore" || a.type === "last") notices = [];
    commit();
    return { ok: true, ...capture() };
  }

  function retire(a: RetireAsk, revision: number): Promise<Reply> {
    if (loaded.readOnly || disposed || handing !== null) return Promise.resolve({ ok: false, ...capture() });
    if (!waiting) pass();
    if (!canRetire(game, a, revision)) return Promise.resolve({ ok: false, ...capture() });
    pruneTitles();
    const prev = snapshot();
    const next = succeed(prev, a, { seed: deps.seed(), cat: deps.cat, now: deps.now() });
    const done = deps.saver.handOver(prev, next).then((ok) => {
      // 기다리는 동안의 시간은 지난 선장의 것이다. 바꾸기 전에 넣는다.
      if (!waiting) pass();
      if (ok) { game = next.game; captains = next.captains; }
      retireFailed = !ok;
      handing = null;
      if (!disposed) commit();
      else { pruneTitles(); deps.saver.save(snapshot()); } // 그동안의 시계와 알림은 내려가는 중에도 남긴다.
      return { ok, ...capture(build()) };
    });
    handing = done.then(() => {});
    retireFailed = false;
    return done;
  }

  function seen(agentId: string): void {
    if (disposed || loaded.readOnly) return;
    const next = noticeCleared(notices, agentId);
    if (next === notices) return; // 없던 것은 저장도 알리지도 않는다.
    notices = next;
    commit();
  }

  function view(): View {
    if (!waiting) pass();
    return build();
  }

  function busy(): boolean {
    return Object.keys(clock.agents).length > 0;
  }

  function subscribe(fn: (s: Snapshot) => void): () => void {
    watchers.add(fn);
    try { fn(capture()); } catch { /* 초기 전달의 예외도 나머지에 영향 없음 */ }
    return () => { watchers.delete(fn); };
  }

  function saveResult(ok: boolean): void {
    const failed = !ok;
    if (failed === saveFailed) return;
    saveFailed = failed;
    notify();
  }

  function dispose(): Promise<void> {
    if (disposed) return handing ?? Promise.resolve();
    if (!waiting) pass();
    if (deps.timeMode === "observed") {
      clock = { ...clock, agents: {} };
      pruneTitles();
    }
    if (!loaded.readOnly && handing === null) deps.saver.save(snapshot());
    if (cancelTimer !== null) { cancelTimer(); cancelTimer = null; }
    watchers.clear();
    disposed = true;
    return handing ?? Promise.resolve();
  }

  return { epoch, now: () => deps.now(), boundHooks, pendingForTurn, observe, nextObservationMs, turnStarted, turnEnded, permissionAsked, permissionAnswered, reconcile, titled, act, retire, seen, view, capture, busy, subscribe, saveResult, dispose };
}
