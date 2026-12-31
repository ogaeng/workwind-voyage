import type { Snapshot } from "../shared/messages";
import type { Action } from "../shared/schema";
import type { Engine, EngineDeps, Reply } from "./engine";

type Apply = (engine: Engine) => void;
export type Sync = (engine: Engine, initial?: boolean) => Promise<void | Apply>;
type Job = (engine: Engine) => void | Promise<void>;

/** 한 엔진에 들어오는 일은 한 줄에 세운다. 화면 구독과 은퇴 저장 완료는 이 줄을 막지 않는다. */
export function createRuntime(engine: Engine | Promise<Engine>, options?: { setTimer: EngineDeps["setTimer"]; intervalMs: number }) {
  const hooks = new Set<{ at: number }>();
  let current = engine instanceof Promise ? undefined : engine;
  const ready = Promise.resolve(engine).then((e) => {
    if (!current && !closed && hooks.size > 0) e.boundHooks(hooks.values().next().value?.at);
    current = e;
    return e;
  });
  let tail = Promise.resolve();
  let lastSync: Sync | null = null;
  let reconciled = false, closed = false, retireAsked = false, polling = false;
  let boundary = 0;

  function receipt() {
    return current?.now() ?? Date.now();
  }

  function job(run: Job): Promise<void> {
    tail = tail.then(async () => {
      const e = await ready;
      if (closed) return;
      try { await run(e); } catch { console.warn("일바람 항해: 일을 처리하지 못했다"); }
    });
    return tail;
  }

  async function reconcile(e: Engine, sync: Sync): Promise<void> {
    try {
      const apply = await sync(e, true);
      if (closed) return;
      apply?.(e);
      reconciled = true;
    } catch {
      console.warn("일바람 항해: 에이전트 목록을 읽지 못했다");
    }
  }

  // 엔진 타이머와 구독은 줄을 기다리지 않으므로, 아직 적용하지 않은 첫 훅에서 시간을 멈춘다.
  function event(sync: Sync, run: Job, at?: number, first = sync): Promise<void> {
    if (closed) return tail;
    const hook = at === undefined ? undefined : { at };
    if (hook) {
      boundary++;
      hooks.add(hook);
      if (hooks.size === 1) current?.boundHooks(at);
    }
    return job(async (e) => {
      try {
        lastSync = sync;
        if (!reconciled) await reconcile(e, first);
        if (!closed) await run(e);
      } finally {
        if (hook && hooks.delete(hook)) e.boundHooks(hooks.values().next().value?.at);
      }
    });
  }

  async function act(sync: Sync, action: Action, revision: number, beforeAct?: (e: Engine) => Promise<boolean>, epoch?: string): Promise<Reply> {
    // 다른 실행의 요청은 줄에도 올리지 않고 은퇴 잠금도 걸지 않는다.
    if (epoch !== undefined) {
      const engine = current ?? await ready;
      if (engine.epoch !== epoch) return { ok: false, ...engine.capture() };
    }
    // 줄에 넣기 전에 막아야 첫 저장이 실패해도 뒤의 은퇴가 저절로 실행되지 않는다.
    const retiring = action.type === "retire";
    if (retiring && retireAsked) return { ok: false, ...(await ready).capture() };
    if (retiring) retireAsked = true;
    try {
      let result: Reply | Promise<Reply> | undefined;
      const apply = (e: Engine) => {
        // 은퇴는 여기서 시작만 한다. 저장 중에 온 작업 신호도 계속 처리해야 한다.
        result = retiring ? e.retire(action, revision) : e.act(action, revision);
      };
      await event(sync, beforeAct ? async e => {
        if (await beforeAct(e) && !closed) apply(e);
      } : apply);
      return result === undefined ? { ok: false, ...(await ready).capture() } : await result;
    } finally {
      if (retiring) retireAsked = false;
    }
  }

  async function watch(sync: Sync, push: (s: Snapshot) => void): Promise<() => void> {
    if (!reconciled) void job(async (e) => {
      lastSync = sync;
      if (!reconciled) await reconcile(e, sync);
    });
    return (await ready).subscribe(push);
  }

  // 주기 조회는 줄 밖에서 읽고, 그사이 받은 훅이 있으면 응답을 버린다.
  async function poll(e: Engine, sync: Sync, before: number): Promise<void> {
    polling = true;
    try {
      const apply = await sync(e);
      if (apply && !closed && boundary === before) {
        await job((engine) => { if (boundary === before) apply(engine); });
      }
    } catch {
      console.warn("일바람 항해: 에이전트 목록을 읽지 못했다");
    } finally {
      polling = false;
    }
  }

  function tick(): void {
    if (closed) return;
    cancelTimer = options?.setTimer(tick, options.intervalMs);
    const sync = lastSync;
    if (sync && !polling) void job(async (e) => {
      if (!reconciled) await reconcile(e, sync);
      else if (!polling && hooks.size === 0 && e.busy()) void poll(e, sync, boundary);
    });
  }
  let cancelTimer = options?.setTimer(tick, options.intervalMs);

  return {
    event, act, watch, job, receipt,
    seen: (agentId: string) => job((e) => e.seen(agentId)),
    stop() {
      closed = true;
      if (hooks.size > 0) {
        hooks.clear();
        current?.boundHooks();
      }
      cancelTimer?.();
      return tail;
    },
  };
}
