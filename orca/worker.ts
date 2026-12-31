import { randomInt } from "node:crypto";
import { isAbsolute, join } from "node:path";
import { acquireLease } from "../desktop/lease";
import { openSession } from "../server/session";
import { isLocale, type Locale } from "../shared/copy/locale";
import { summaryFor } from "../shared/copy/summary";
import type { LanguageSetting } from "../shared/frame-protocol";
import { sidebarLabel } from "../shared/game/view";
import { gameRules } from "../shared/generated/game-rules";
import { createController } from "./controller";
import type { WorkerHost } from "./host";
import { createObserver } from "./observer";
import { createPublisher } from "./publish";
import { fits, requestSchema, type Request } from "./protocol";

let close: (() => Promise<void>) | undefined;
export async function deactivate() {
  const stop = close;
  close = undefined;
  await stop?.();
}

export default async function activate(orca: WorkerHost) {
  const pub = createPublisher((stamp) => orca.panels.post("voyage.changed", stamp));
  let controller: ReturnType<typeof createController> | undefined;
  let label = "";
  let savedLocale: Locale | null = null;
  let language: LanguageSetting = { status: "loading" };
  let lastValue: Locale | null | undefined;
  let languageRevision = 0;
  const neutral = `${summaryFor("ko").T.appName} · ${summaryFor("en").T.appName}`;
  function status(unavailable = false) {
    const current = pub.snapshot();
    const copy = summaryFor(savedLocale ?? "ko");
    const warning = unavailable || (current !== undefined && (!current.online || current.partial));
    const message = unavailable ? copy.T.notice.unavailable
      : current?.online === false ? copy.T.problem.offline
      : current?.partial ? copy.T.notice.partial : null;
    const full = savedLocale === null ? neutral
      : current?.online ? sidebarLabel(current.view, copy)
      : message ?? copy.T.appName;
    let text = full;
    if (text.length > 64 && current?.online) {
      const id = current.view.sea?.to ?? current.view.port?.id;
      const port = copy.ports.find((entry) => entry.id === id);
      if (port?.shortName || port?.shortDim) {
        text = sidebarLabel(current.view, {
          ...copy, ports: [{ ...port, name: port.shortName ?? port.name, dim: port.shortDim ?? port.dim }],
        });
      }
      if (text.length > 64) text = sidebarLabel(current.view, { ...copy, ports: [] });
    }
    if (text.length > 64) text = copy.T.appName;
    const detail = message === null || full === message ? full : `${full} · ${message}`;
    const tooltip = detail.length <= 256 ? detail : message ?? text;
    const key = JSON.stringify([text, warning, tooltip]);
    if (label === key) return;
    label = key;
    void orca.host
      .call("statusBar.update", { id: "voyage", text, tone: warning ? "warning" : "neutral", tooltip })
      .catch(() => {
        if (label === key) label = "";
      });
  }
  function publishLanguage(next: LanguageSetting) {
    if (next.status === language.status
      && (next.status !== "ready" || (language.status === "ready" && next.revision === language.revision))) return;
    language = next;
    if (language.status === "ready" && savedLocale !== language.locale) {
      savedLocale = language.locale;
      if (pub.snapshot()) status();
    }
    pub.notify();
  }
  function setLanguage(value: unknown) {
    if (value !== undefined && value !== "unset" && !isLocale(value)) {
      lastValue = undefined;
      publishLanguage({ status: "invalid" });
      return;
    }
    const locale = isLocale(value) ? value : null;
    if (lastValue !== locale) {
      lastValue = locale;
      ++languageRevision;
    }
    publishLanguage({ status: "ready", locale, revision: `${pub.epoch}:${languageRevision}` });
  }
  let settingsReadAbort: AbortController | undefined;
  let reading: Promise<boolean> | undefined;
  const settingsInterval = 5000;
  let nextRead = 0, deferred: ReturnType<typeof setTimeout> | undefined;
  let writes = Promise.resolve(true), pendingWrites = 0, readGeneration = 0, settingsEvent = 0;
  let settingsChanged = false;
  let stopping = false;
  async function lookup(signal: AbortSignal, current: () => boolean) {
    const now = performance.now();
    const event = settingsEvent;
    try {
      const { settings } = await orca.host.call("settings.get", {}, { signal }) as { settings?: Record<string, unknown> };
      if (!settings || typeof settings !== "object" || Array.isArray(settings)) throw Error("settings");
      if (!current() || event !== settingsEvent || signal.aborted) return false;
      settingsChanged = false;
      nextRead = now + settingsInterval;
      if (typeof settings.saver === "boolean") pub.setSaver(settings.saver);
      setLanguage(settings.language);
      return true;
    } catch {
      if (current() && event === settingsEvent) {
        nextRead = 0;
        publishLanguage({ status: "error" });
      }
      return false;
    }
  }
  function readSettings(force = false) {
    if (stopping || pendingWrites) return;
    if (reading) return reading;
    // 여러 창과 외부 변경 확인을 한 주기에 모은다. 명시적인 다시 읽기만 즉시 시작한다.
    const delay = nextRead - performance.now();
    if (!force && delay > 0) {
      deferred ??= setTimeout(() => { deferred = undefined; readSettings(); }, Math.ceil(delay));
      return;
    }
    clearTimeout(deferred);
    deferred = undefined;
    const generation = readGeneration;
    settingsChanged = false;
    const read = new AbortController();
    settingsReadAbort = read;
    const deadline = setTimeout(() => read.abort(), 5000);
    reading = lookup(read.signal, () => !stopping && generation === readGeneration).finally(() => {
      clearTimeout(deadline);
      settingsReadAbort = undefined;
      reading = undefined;
      if (settingsChanged) readSettings();
    });
    return reading;
  }
  function writeSetting(q: Extract<Request, { type: "prefs" | "language" }>, signal: AbortSignal) {
    ++readGeneration;
    ++pendingWrites;
    clearTimeout(deferred);
    deferred = undefined;
    writes = writes.then(async () => {
      // 앞 창의 성공이 조회 제한을 다시 걸 수 있다. 실제 차례가 왔을 때 풀고,
      // 실패하거나 취소했으면 다음 확인에서 즉시 다시 읽는다.
      nextRead = 0;
      const active = () => !stopping && !signal.aborted;
      if (!active() || !pub.snapshot()?.online) return false;
      if (q.type === "language") {
        if (language.status !== "ready" || language.revision !== q.revision) return false;
        // 앱 설정에서 바꾼 값이 정기 확인 전에 도착했을 수 있다.
        if (!await lookup(signal, active) || !active() || !pub.snapshot()?.online
          || language.status !== "ready" || language.revision !== q.revision) return false;
        if (language.locale === q.locale) return true;
        nextRead = 0; // 사전 조회는 아직 쓰기 결과를 확인한 것이 아니다.
      }
      const key = q.type === "prefs" ? "saver" : "language";
      const value = q.type === "prefs" ? q.saver : q.locale;
      try {
        const result = await orca.host.call("settings.set", { key, value }, { signal });
        if (q.type === "language" && (result as { ok?: boolean } | null)?.ok !== true) throw Error("settings");
      } catch {
        if (q.type === "language") {
          if (active()) await lookup(signal, active);
          else if (signal.aborted) settingsChanged = true;
        }
        return false;
      }
      if (stopping) return false;
      if (q.type === "language") {
        if (!active() || !await lookup(signal, active)) {
          if (signal.aborted) settingsChanged = true;
          return false;
        }
        return language.status === "ready" && language.locale === q.locale;
      }
      if (signal.aborted) return false;
      nextRead = performance.now() + settingsInterval;
      pub.setSaver(q.saver);
      return true;
    }).finally(() => {
      if (--pendingWrites === 0 && settingsChanged) readSettings();
    });
    return writes;
  }
  const unavailable = { type: "unavailable" };
  orca.panels.handle("voyage", async (input, { panel, signal }) => {
    const voyage = panel.contributionId === "voyage" || (panel.contributionId === "orca-cli" && panel.id === "voyage");
    if (stopping || !controller || panel.surface !== "panel" || !voyage || signal.aborted || !fits(input, 65536))
      return unavailable;
    const parsed = requestSchema.safeParse(input);
    if (!parsed.success) return unavailable;
    const q = parsed.data;
    if (q.type === "head") {
      let settingError = false;
      if (q.reloadLanguage) {
        // 설정 응답이 늦어도 패널의 5초 상태 조회 제한에 걸려 항해를 끊지 않는다.
        let deadline: ReturnType<typeof setTimeout> | undefined;
        const timeout = new Promise<false>(resolve => {
          deadline = setTimeout(() => resolve(false), 4000);
        });
        try {
          const read = pendingWrites ? writes.then(() => readSettings(true)) : readSettings(true);
          settingError = !await Promise.race([timeout, read]);
        } finally {
          clearTimeout(deadline);
        }
      } else readSettings();
      if (stopping || signal.aborted) return unavailable;
      const stamp = pub.begin(panel.id);
      return stamp ? { stamp, language: settingError ? { status: "error" } : language } : unavailable;
    }
    if (q.type === "state" || q.type === "part")
      return pub.part(q.stamp, q.type === "state" ? 0 : q.index, panel.id) ?? { type: "stale" };
    const ctx = pub.accept({ ...q, clientId: JSON.stringify([panel.id, q.clientId]) });
    let ok = false;
    if (ctx) {
      if (q.type === "act") ok = (await controller.act(q.action, q.revision, ctx.situation, signal)).ok;
      else if (q.type === "prefs" || q.type === "language") ok = await writeSetting(q, signal);
      else
        await controller.seen(
          q.agentId,
          () => (ok = !signal.aborted && pub.matches(q.agentId, ctx.notices.get(q.agentId))),
        );
    }
    return { ok, stamp: pub.head(), requestId: q.requestId, clientId: q.clientId };
  });
  const profile = process.env.ORCA_USER_DATA_PATH;
  if (!profile || !isAbsolute(profile)) {
    status(true);
    return;
  }
  const dir = join(profile, "workwind-voyage");
  let lease: ReturnType<typeof acquireLease>;
  try {
    lease = acquireLease(dir);
  } catch {
    status(true);
    return;
  }
  const observer = createObserver(orca, Date.now, () => controller?.wake(), lease.reset);
  const session = openSession(dir, {
    timeMode: "observed",
    cat: gameRules,
    now: Date.now,
    seed: () => randomInt(0, 2 ** 31),
    setTimer(fn, ms) {
      const t = setTimeout(fn, ms);
      return () => clearTimeout(t);
    },
  });
  const settingsSub = orca.settings.onDidChange(({ key }) => {
    if (key !== "saver" && key !== "language") return;
    ++settingsEvent;
    settingsChanged = true;
    readSettings();
  });
  close = async () => {
    stopping = true;
    clearTimeout(deferred);
    settingsSub.dispose();
    settingsReadAbort?.abort();
    if (controller) await controller.stop();
    else observer.stop();
    pub.stop();
    try {
      await session.close();
    } finally {
      lease.release(true);
    }
  };
  try {
    const engine = await session.engine;
    if (stopping) return;
    readSettings();
    controller = createController(engine, observer, (view, online, partial) => {
      pub.update(view, online, partial);
      status();
    }, () => {
      // 잠금은 저장 결과를 확인하고 표시를 지울 때까지 유지한다.
      if (lease.reset) {
        return session.flush().then((saved) => {
          if (saved) lease.consumeReset();
        });
      }
    });
    await controller.start();
  } catch {
    await deactivate().catch(() => {});
    controller = undefined;
    status(true);
  }
}
