import type { LanguageSaveResult } from "../client/language";
import { nextSave, type Attempt, type Choice } from "../client/saver";
import type { Locale } from "../shared/copy/locale";
import type { FromFrame, LanguageSetting } from "../shared/frame-protocol";
import { assembleState, type Part } from "./chunks";
import { fits, headSchema, stampSchema, type Head, type Request, type Snapshot } from "./protocol";

type Change = Extract<FromFrame, { type: "prefs" | "goto" | "action" }>;
export function createPanel(
  request: (q: Request, signal: AbortSignal) => Promise<unknown>,
  show: (s: Snapshot) => void,
  failure: (reason: "offline" | "prefs" | null) => void,
  onLanguage?: (setting: LanguageSetting) => void,
) {
  const clientId = crypto.randomUUID();
  const life = new AbortController();
  let latest: Snapshot | undefined,
    requestId = 0,
    closed = false,
    offline = false;
  let timer: ReturnType<typeof setTimeout> | undefined,
    running: Promise<void> | undefined,
    again = false;
  let head: Head | undefined;
  let reported: LanguageSetting | undefined;
  let reloadLanguage = false, savingLanguage = false;
  let want: Choice | null = null,
    tried: Attempt | null = null,
    saving = false;

  async function load(read: (q: Request) => Promise<unknown>, firstHead?: Head, retries = 2): Promise<void> {
    const next = firstHead ?? headSchema.parse(await read({ type: "head" }));
    if (closed) return;
    const { stamp, language } = next;
    if (head?.stamp.epoch === stamp.epoch && head.stamp.seq > stamp.seq) return;
    head = next;
    if (!savingLanguage && (reported?.status !== language.status
      || (language.status === "ready" && reported?.status === "ready" && language.revision !== reported.revision))) {
      reported = language;
      onLanguage?.(language);
    }
    if (latest?.stamp.epoch === stamp.epoch && latest.stamp.seq >= stamp.seq && !offline) return;
    const first = (await read({ type: "state", stamp })) as Part;
    if (first && "type" in first && first.type === "stale") {
      if (!retries) throw Error("stale");
      return load(read, undefined, retries - 1);
    }
    if (!first || first.index !== 0 || !Number.isSafeInteger(first.total) || first.total < 1) throw Error("state");
    const parts = [first];
    for (let index = 1; index < first.total; index++) {
      if (closed) return;
      const p = (await read({ type: "part", stamp, index })) as Part;
      if (p && "type" in p && p.type === "stale") {
        if (!retries) throw Error("stale");
        return load(read, undefined, retries - 1);
      }
      if (!p || p.index !== index || p.total !== first.total) throw Error("part");
      parts.push(p);
    }
    const s = assembleState(parts);
    if (closed || s.stamp.epoch !== stamp.epoch || s.stamp.seq !== stamp.seq) throw Error("stamp");
    latest = s;
    offline = false;
    show(want ? { ...s, saver: want.saver } : s);
    void prefs();
  }
  function disconnected() {
    if (closed || offline) return;
    offline = true;
    if (latest) show({ ...latest, online: false });
    else failure("offline");
    if (!savingLanguage && reported?.status !== "error") {
      reported = { status: "error" };
      onLanguage?.(reported);
    }
  }
  async function withinDeadline<T>(run: (read: (q: Request) => Promise<unknown>) => Promise<T>): Promise<T> {
    let deadline: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      deadline = setTimeout(() => reject(Error("timeout")), 5000);
    });
    try {
      return await run(q => Promise.race([request(q, life.signal), timeout]));
    } finally {
      clearTimeout(deadline);
    }
  }
  function refresh(reload = false): Promise<void> {
    if (closed) return Promise.resolve();
    reloadLanguage ||= reload;
    if (running) {
      again = true;
      return running;
    }
    clearTimeout(timer);
    running = (async () => {
      do {
        again = false;
        const reload = reloadLanguage;
        reloadLanguage = false;
        let next: Head | undefined;
        if (reload) {
          try {
            next = await withinDeadline(async read => headSchema.parse(await read({ type: "head", reloadLanguage: true })));
          } catch {
            // 설정을 기다리지 않는 일반 head로 항해를 계속 확인한다.
          }
        }
        if (closed) break;
        try {
          await withinDeadline(read => load(read, next));
        } catch {
          disconnected();
          break;
        }
      } while (again && !closed);
      running = undefined;
      if (!closed) timer = setTimeout(refresh, offline ? 3000 : 5000);
    })();
    return running;
  }
  async function change(m: Change) {
    if (!latest?.online || offline || closed) return false;
    const base = { stamp: latest.stamp, clientId, requestId: ++requestId };
    const q: Request =
      m.type === "prefs"
        ? { ...base, ...m }
        : m.type === "goto"
          ? { ...base, type: "seen", agentId: m.agentId }
          : { ...base, type: "act", action: m.action, revision: m.revision };
    if (!fits(q, 65536)) return false;
    try {
      const out = (await request(q, life.signal)) as { ok: boolean; requestId: number; clientId: string };
      return !closed && out?.clientId === clientId && out.requestId === q.requestId && out.ok === true;
    } catch {
      disconnected();
      return false;
    } finally {
      await refresh();
    }
  }
  async function saveLanguage(locale: Locale, revision: string): Promise<LanguageSaveResult> {
    if (closed || savingLanguage || offline || !latest?.online || head?.stamp.epoch !== latest.stamp.epoch) {
      return { status: "error" };
    }
    const { stamp, language: original } = head;
    if (original.status !== "ready" || original.revision !== revision) {
      return { status: "error", setting: original };
    }
    savingLanguage = true;
    const q = { type: "language", stamp, clientId, requestId: ++requestId, locale, revision } as const;
    let ack = false, ok = false;
    try {
      const out = await request(q, life.signal) as { ok?: boolean; requestId?: number; clientId?: string; stamp?: unknown } | null;
      ack = out?.clientId === clientId && out.requestId === q.requestId
        && stampSchema.safeParse(out.stamp).data?.epoch === stamp.epoch;
      ok = ack && out?.ok === true;
    } catch {
      // 설정 오류 자체로 게임 연결을 끊지 않는다. 기존 head 통신으로 확인한다.
    }
    try {
      await refresh(!ack);
      if (closed || !head) return { status: "error" };
      if (offline) {
        reported = { status: "error" };
        return { status: "error", setting: reported };
      }
      const { language: setting } = head;
      if (!ack && setting.status === "ready" && setting.revision === original.revision) return { status: "error" };
      reported = setting;
      if (ok && head.stamp.epoch === stamp.epoch && setting.status === "ready" && setting.locale === locale) {
        return { status: "saved", setting };
      }
      return { status: "error", setting };
    } finally {
      savingLanguage = false;
    }
  }
  async function prefs() {
    if (!latest?.online || offline || closed || !want || saving) return;
    const revision = String(latest.saver);
    const what = nextSave(want, tried, latest.saver ?? !want.saver, revision, saving);
    if (what === "clear") {
      want = null;
      failure(null);
      return;
    }
    if (what === "wait") return;
    saving = true;
    tried = { want, revision };
    const ok = await change({ type: "prefs", saver: want.saver });
    saving = false;
    if (closed) return;
    if (want === tried.want) {
      want = null;
      failure(ok ? null : "prefs");
      if (latest) show(offline ? { ...latest, online: false } : latest);
    } else void prefs();
  }
  return {
    refresh,
    change,
    saveLanguage,
    choose(saver: boolean) {
      want = { saver };
      void prefs();
    },
    stop() {
      closed = true;
      life.abort();
      clearTimeout(timer);
    },
  };
}
