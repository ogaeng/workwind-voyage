import type { PluginHookContext, PluginServerContext } from "@getpaseo/plugin/server";
import { actRpc, artRpc, localeRpc, seenRpc, watchSub } from "../shared/contracts";
import type { Locale } from "../shared/copy/locale";
import type { Pack, RunningAgent } from "../shared/schema";
import type { Engine } from "./engine";
import { createRuntime, type Sync } from "./runtime";

type Paseo = PluginHookContext["paseo"];
type Before = (running: RunningAgent[], first: boolean, earliest: boolean, engine: Engine) => RunningAgent[];
type Boundary = { at: number; before?: Before };

/** 객체이면 Record로 좁힌다. 확인된 뒤의 읽기는 모두 검사된다. */
function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null;
}

/** 목록 한 쪽. SDK의 자기참조 결과 타입을 추론하지 않도록 필요한 만큼만 적은 타입으로 받는다. */
type AgentPage = { entries: unknown[]; pageInfo: { hasMore: boolean; nextCursor: string | null } };

/** 목록을 한 번에 200개씩 읽는다. 더 있으면 cursor로 끝까지 모은다. */
async function listAll(paseo: Paseo): Promise<unknown[]> {
  const out: unknown[] = [];
  let cursor: string | null = null;
  for (;;) {
    const res: AgentPage = cursor === null
      ? await paseo.agents.list({ page: { limit: 200 } })
      : await paseo.agents.list({ page: { limit: 200, cursor } });
    out.push(...res.entries);
    if (!res.pageInfo.hasMore || !res.pageInfo.nextCursor) break;
    cursor = res.pageInfo.nextCursor;
  }
  return out;
}

/** 목록에서 일하는 에이전트만 고른다. 모양이 다른 항목은 건너뛰고 던지지 않는다. */
export function toRunning(entries: unknown[]): RunningAgent[] {
  const out: RunningAgent[] = [];
  for (const e of entries) {
    if (!isObject(e)) continue;
    const a = e.agent;
    if (!isObject(a)) continue;
    const { id, status, background, parentAgentId, title, workspaceId, activeTurn, pendingPermissions } = a;
    if (typeof id !== "string" || status !== "running" || background === true) continue;
    if (!isObject(activeTurn)) continue;
    const { turnId, startedAt } = activeTurn;
    const started = typeof startedAt === "string" ? Date.parse(startedAt) : Number.NaN;
    if (Number.isNaN(started)) continue;
    const pending: string[] = [];
    if (Array.isArray(pendingPermissions)) {
      for (const p of pendingPermissions) {
        if (isObject(p) && typeof p.id === "string") pending.push(p.id);
      }
    }
    out.push({
      agentId: id,
      turnId: typeof turnId === "string" ? turnId : null,
      startedAt: started,
      title: typeof title === "string" ? title : null,
      workspaceId: typeof workspaceId === "string" ? workspaceId : null,
      child: typeof parentAgentId === "string",
      pending,
    });
  }
  return out;
}

/** 언어 묶음은 항해 엔진의 준비나 작업 순서를 기다리지 않는다. */
export function registerLocale(server: PluginServerContext, locales: Readonly<Record<Locale, string>>): void {
  server.handle(localeRpc, ({ locale }) => ({ json: locales[locale] }));
}

export function connect(
  server: PluginServerContext,
  engineArg: Engine | Promise<Engine>,
  o: { art: Record<Pack, string>; setTimer(fn: () => void, ms: number): () => void },
): () => void {
  const runtime = createRuntime(engineArg, { setTimer: o.setTimer, intervalMs: 300_000 });
  const offs: (() => void)[] = [];
  const waiting = new Set<Boundary>();
  const titleReads = new Map<string, Boundary>();

  function syncList(paseo: Paseo, first?: Boundary): Sync {
    return async (_engine, initial) => {
      let running = toRunning(await listAll(paseo));
      return (engine) => {
        const at = initial ? waiting.values().next().value?.at : undefined;
        if (at !== undefined) {
          // 첫 응답은 읽는 동안 생긴 훅을 이미 반영했을 수 있다. 훅은 수신 시각에 다시 적용한다.
          const boundaries = [...waiting];
          running = running.filter((r) => r.startedAt <= at);
          for (let i = boundaries.length - 1; i >= 0; i--) {
            const b = boundaries[i];
            if (b.before) running = b.before(running, b === first, i === 0, engine);
          }
        } else if (!initial) {
          // 주기 조회가 가져온 제목이 앞서 요청한 제목보다 새롭다.
          for (const r of running) if (r.title !== null) titleReads.delete(r.agentId);
        }
        engine.reconcile(running, at);
      };
    };
  }

  async function tryTitled(paseo: Paseo, agentId: string, request: Boundary): Promise<void> {
    try {
      const entries = await listAll(paseo);
      await runtime.job((engine) => {
        if (titleReads.get(agentId) !== request) return;
        for (const e of entries) {
          if (!isObject(e) || !isObject(e.agent)) continue;
          const { id, title, background } = e.agent;
          if (id !== agentId || background === true || typeof title !== "string") continue;
          engine.titled({ [agentId]: title });
          break;
        }
      });
    } catch {
      console.warn("일바람 항해: 에이전트 제목을 읽지 못했다");
    } finally {
      if (titleReads.get(agentId) === request) titleReads.delete(agentId);
    }
  }

  function hookJob(
    ctx: PluginHookContext,
    agent: { id: string; title: string | null; background: boolean },
    run: (engine: Engine, at: number) => void,
    before?: Before,
    lookupTitle = false,
  ): Promise<void> {
    if (agent.background) return Promise.resolve();
    const b: Boundary = { at: runtime.receipt(), before };
    waiting.add(b);
    if (lookupTitle) {
      if (agent.title === null) titleReads.set(agent.id, b);
      else titleReads.delete(agent.id);
    }
    const sync = syncList(ctx.paseo);
    return runtime.event(sync, (engine) => {
      waiting.delete(b);
      run(engine, b.at);
      if (lookupTitle && titleReads.get(agent.id) === b) void tryTitled(ctx.paseo, agent.id, b);
    }, b.at, syncList(ctx.paseo, b));
  }

  offs.push(server.addHook("agent.turn.before", async (payload, ctx) => {
    await hookJob(ctx, payload.agent, (engine, at) => {
      const agent = payload.agent;
      engine.turnStarted({
        agentId: agent.id,
        turnId: payload.turnId,
        title: agent.title,
        workspaceId: agent.workspaceId,
        child: agent.parentAgentId !== null,
      }, at);
    }, (running) => running.filter((r) => r.agentId !== payload.agent.id || r.turnId !== payload.turnId), true);
  }));

  offs.push(server.addHook("agent.turn.after", async (payload, ctx) => {
    await hookJob(ctx, payload.agent, (engine, at) => {
      engine.turnEnded(payload.agent.id, payload.turnId, payload.outcome.kind, at);
    }, (running, _first, earliest, engine) => {
      const a = payload.agent;
      if (running.some((r) => r.agentId === a.id)) return running;
      // 앞선 훅까지 소급하는 경우 저장된 같은 턴과 그때 남은 승인만 복원한다.
      const pending = earliest ? [] : engine.pendingForTurn(a.id, payload.turnId);
      if (!pending) return running;
      return [...running, {
        agentId: a.id, turnId: payload.turnId, startedAt: Number.POSITIVE_INFINITY, title: a.title,
        workspaceId: a.workspaceId, child: a.parentAgentId !== null, pending,
      }];
    }, true);
  }));

  offs.push(server.addHook("agent.permission.before", async (payload, ctx) => {
    await hookJob(ctx, payload.agent, (engine, at) => {
      engine.permissionAsked(payload.agent.id, payload.request.id, at);
    }, (running) => running.map((r) => (
      // 방금 건 승인은 뺀다. 그 전까지는 일하고 있었다.
      r.agentId === payload.agent.id ? { ...r, pending: r.pending.filter((id) => id !== payload.request.id) } : r
    )));
  }));

  offs.push(server.addHook("agent.permission.after", async (payload, ctx) => {
    // 승인 응답으로 처음 맞출 때의 복구 규칙은 유지하고, 조회 도중 온 응답만 되돌린다.
    await hookJob(ctx, payload.agent, (engine, at) => {
      engine.permissionAnswered(payload.agent.id, payload.requestId, at);
    }, (running, first) => first ? running : running.map((r) => (
      r.agentId === payload.agent.id && !r.pending.includes(payload.requestId)
        ? { ...r, pending: [...r.pending, payload.requestId] } : r
    )));
  }));

  offs.push(server.addHook("agent.close.after", async (payload, ctx) => {
    await hookJob(ctx, payload.agent, (engine, at) => {
      engine.turnEnded(payload.agent.id, null, "canceled", at);
    });
  }));

  offs.push(server.addHook("agent.archive.after", async (payload, ctx) => {
    await hookJob(ctx, payload.agent, (engine, at) => {
      engine.turnEnded(payload.agent.id, null, "canceled", at);
    });
  }));

  server.handle(actRpc, (input, ctx) => runtime.act(syncList(ctx.paseo), input.action, input.revision, undefined, input.epoch));

  server.handle(seenRpc, async (input) => {
    await runtime.seen(input.agentId);
    return {};
  });

  // 그림 묶음은 엔진도 줄도 기다리지 않는다.
  server.handle(artRpc, async (input) => ({ json: o.art[input.pack] }));

  server.handle(watchSub, async ({ again }, ctx) => {
    if (ctx.signal.aborted) return () => {};
    return runtime.watch(syncList(ctx.paseo), (s) => { void ctx.push({ again, ...s }).catch(() => {}); });
  });

  return () => {
    runtime.stop();
    waiting.clear();
    titleReads.clear();
    for (const off of offs) off();
  };
}
