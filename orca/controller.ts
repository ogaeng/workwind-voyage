import type { Engine } from "../server/engine";
import { createRuntime } from "../server/runtime";
import type { Action, View } from "../shared/schema";
import { situation } from "../shared/game/situation";
import type { createObserver } from "./observer";

export function createController(
  engine: Engine,
  observer: ReturnType<typeof createObserver>,
  publish: (view: View, online: boolean, partial: boolean) => void,
  afterBoundary?: () => Promise<void> | undefined,
) {
  const runtime = createRuntime(engine);
  let online = false,
    partial = false,
    closed = false,
    queued = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let off: (() => void) | undefined;
  let last = 0,
    retryMs = 0;
  function schedule() {
    clearTimeout(timer);
    if (closed || queued) return;
    const delay = Math.max(1, engine.nextObservationMs() - (Date.now() - last));
    timer = setTimeout(wake, !online ? retryMs : retryMs ? Math.min(delay, retryMs) : delay);
  }
  async function sync(e: Engine) {
    last = Date.now();
    const batch = await observer.read();
    if (closed) return;
    online = batch !== null;
    partial = batch?.partial ?? false;
    const backoff = Math.min(30000, retryMs ? retryMs * 2 : 3000);
    try {
      const accepted = batch !== null && e.observe(batch);
      if (batch) observer.settle(batch, accepted);
      if (accepted) {
        retryMs = batch.retry ? backoff : 0;
        const saved = afterBoundary?.();
        if (saved) await saved;
      } else {
        online = partial = false;
        retryMs = backoff;
        publish(e.view(), false, false);
      }
    } finally {
      schedule();
    }
  }
  function refresh() {
    return runtime.job(async (e) => {
      queued = false;
      await sync(e);
    });
  }
  function wake() {
    if (closed || queued) return;
    queued = true;
    void refresh();
  }
  return {
    async start() {
      await runtime.event(sync, (e) => publish(e.view(), online, partial));
      if (!closed) off = await runtime.watch(sync, ({ view }) => publish(view, online, partial));
    },
    wake,
    refresh,
    async act(action: Action, revision: number, expected: string, signal?: AbortSignal) {
      if (!online || closed) return { ok: false, view: engine.view() };
      const reply = await runtime.act(sync, action, revision, async (e) => {
        if (!online || signal?.aborted) return false;
        await sync(e);
        return online && !signal?.aborted && expected === situation(e.view());
      });
      schedule();
      return reply;
    },
    seen(id: string, current: () => boolean) {
      return runtime.job((e) => {
        if (online && current()) e.seen(id);
      });
    },
    stop() {
      closed = true;
      clearTimeout(timer);
      observer.stop();
      off?.();
      return runtime.stop();
    },
  };
}
