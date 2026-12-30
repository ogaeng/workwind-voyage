import type { Observation, Sample } from "../shared/game/observed";
import { RULES } from "../shared/game/rules";
import { spaces, type ObservationHost } from "./host";
import { readRows, statusHint, type StatusHint } from "./rows";

export function createObserver(orca: ObservationHost, now: () => number, wake: () => void, reset = false) {
  const lifetime = new AbortController();
  const retry = new Map<string, number>();
  const anonymous = new Set<string>();
  let lastTime = now();
  function localTime() {
    const at = now();
    if (lastTime - at > RULES.maxGapMs) {
      hints = [];
      retry.clear();
      anonymous.clear();
      reset = true;
    }
    lastTime = at;
    return at;
  }
  let hints: StatusHint[] = [];
  const dirty = new Set<string>();
  let known = new Map<string, string | null>();
  let topology = false,
    unknown = false,
    recovering = true;
  const subscriptions = ["workspace.created", "workspace.removed", "workspace.changed", "agent.status.changed"].map(
    (name) =>
      orca.events.on(name, (data) => {
        if (name === "agent.status.changed") {
          // 1.4.324 폴더에서는 사건의 workspaceId가 목록 id이고 workspaceListId는 별도 별칭이다.
          const event = data && typeof data === "object" ? (data as Record<string, unknown>) : {};
          const id = [event.workspaceListId, event.workspaceId].find(
            (candidate): candidate is string => typeof candidate === "string" && known.has(candidate),
          );
          if (id) dirty.add(id);
          else unknown = true;
          const receivedAt = localTime();
          const hint = statusHint({
            workspaceListId: id,
            terminalId: event.terminalId,
            sessionId: event.sessionId,
            state: event.state,
            mainAgent: event.mainAgent,
          }, receivedAt);
          if (hint) hints.push(hint);
          if (hints.length > 1000) {
            hints = [{ workspace: null, terminal: null, session: null, state: "wait", at: null, reportedAt: null,
              receivedAt: Math.min(...hints.map((h) => h.receivedAt)), outcome: null }];
          }
        } else if (name !== "workspace.changed") topology = true;
        wake();
      }),
  );

  async function query(id: string) {
    if (now() < (retry.get(id) ?? 0)) return null;
    retry.delete(id);
    const pending = new AbortController();
    const { signal } = pending;
    const abort = () => pending.abort();
    lifetime.signal.addEventListener("abort", abort);
    const timer = setTimeout(abort, 5000);
    try {
      return id
        ? await orca.host.call("agents.list", { workspaceId: id }, { signal })
        : await orca.host.call("workspace.list", {}, { signal });
    } catch (e) {
      if (
        e &&
        typeof e === "object" &&
        "code" in e &&
        e.code === "rate_limited" &&
        "retryAfterMs" in e &&
        typeof e.retryAfterMs === "number"
      ) {
        retry.set(id, now() + e.retryAfterMs);
      }
      return null;
    } finally {
      clearTimeout(timer);
      lifetime.signal.removeEventListener("abort", abort);
    }
  }

  // 같은 회차에서 변경된 범위만 한 번 더 읽는다. 포커스 이동은 다음 조회만 예약한다.
  async function read(): Promise<Observation | null> {
    const at = localTime(),
      priority = new Set(dirty);
    const results = new Map<string, ReturnType<typeof readRows>>();
    let list: ReturnType<typeof spaces.parse> | undefined;
    for (let pass = 0; pass < 2; pass++) {
      const all = !list || topology || unknown;
      const targets = new Set(dirty);
      dirty.clear();
      topology = unknown = false;
      if (all) {
        const parsed = spaces.safeParse(await query(""));
        if (!parsed.success || lifetime.signal.aborted) {
          recovering = true;
          return null;
        }
        list = parsed.data;
        known = new Map(list.workspaces.map((s) => [s.id, s.hostId]));
        results.clear();
      }
      const work = list!.workspaces.filter((s) => all || targets.has(s.id));
      if (priority.size) work.sort((a, b) => Number(priority.has(b.id)) - Number(priority.has(a.id)));
      let index = 0;
      async function next() {
        while (index < work.length && !lifetime.signal.aborted) {
          const scope = work[index++];
          results.delete(scope.id);
          const raw = await query(scope.id);
          if (raw === null) continue;
          try {
            results.set(scope.id, readRows(scope, raw, hints, now(), at, anonymous));
          } catch {
            /* 잘못된 응답은 해당 범위의 누락이다. */
          }
        }
      }
      await Promise.all(Array.from({ length: Math.min(work.length, 4) }, next));
      if (!dirty.size && !topology && !unknown) break;
    }
    for (const id of dirty) results.delete(id);
    const elapsed = localTime() - at;
    if (!list || lifetime.signal.aborted || topology || unknown
      || elapsed < 0 || elapsed > RULES.maxGapMs || (list.workspaces.length && !results.size)) {
      recovering = true;
      return null;
    }
    const rows: Sample[] = [];
    const retryMissing = results.size !== list.workspaces.length;
    let partial = list.truncated || retryMissing;
    for (const result of results.values()) {
      rows.push(...result.rows);
      partial ||= result.partial;
    }
    const continuity = reset ? "reset" : recovering ? "recover" : "live";
    return { at, continuity, rows, partial, retry: retryMissing };
  }
  return {
    read,
    settle({ at, rows }: Observation, accepted: boolean) {
      if (!accepted) {
        recovering = true;
        return;
      }
      anonymous.clear();
      for (const row of rows) {
        if (row.anonymousWork) for (const marker of row.anonymousWork) anonymous.add(marker);
      }
      // 조회 시작 뒤의 전환은 다음 경계에서 처리한다.
      hints = hints.filter((h) => {
        const host = h.workspace === null ? undefined : known.get(h.workspace);
        return ((host === "local" || host === null ? h.at : null) ?? h.receivedAt) > at;
      });
      reset = recovering = false;
      if (rows.some((r) => r.uncertainAt !== undefined
        || (r.since !== null && r.since > at) || r.transitions?.some((h) => h.at > at))) wake();
    },
    stop() {
      lifetime.abort();
      for (const s of subscriptions) s.dispose();
    },
  };
}
