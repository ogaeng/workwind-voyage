import { recommend, type Locale } from "../shared/copy/locale";
import { isLanguageFromFrame, isLanguageSetting, type LanguageFromFrame, type LanguageIssue, type LanguageSetting, type LanguageState, type LanguageToFrame, type ReadyLanguageSetting } from "../shared/language-protocol";

export type LanguageSaveResult =
  { status: "saved"; setting: ReadyLanguageSetting } |
  { status: "error"; setting?: LanguageSetting };

type LoadLanguage = (locale: Locale) => Promise<{ json: string }>;
export type LanguageSessionOptions = {
  post: (message: LanguageToFrame) => void;
  load: LoadLanguage;
  loadOffline?: LoadLanguage;
  save: (locale: Locale, revision: string) => Promise<LanguageSaveResult>;
  reload: () => void;
  repair?: () => Promise<LanguageSetting>;
};
export type LanguageSession = {
  ready(): void;
  receive(message: LanguageFromFrame): void;
  settings(setting: LanguageSetting): void;
  recommendation(app: unknown, device: unknown): void;
  online(value: boolean): void;
  close(): void;
  state(): LanguageState;
};

type Body = { locale: Locale; json: string };
type Change = { locale: Locale; mode: "follow" | "restore" | "temporary" | "save" | "repair"; base: ReadyLanguageSetting | null };
type Transfer = { change: Change; body?: Body; sent: number };
type Write = { locale: Locale; base: ReadyLanguageSetting | null; requestId: number; repair?: true };

function changedSince(base: ReadyLanguageSetting | null, latest: ReadyLanguageSetting): boolean {
  return base === null ? latest.locale !== null : base.revision !== latest.revision || base.locale !== latest.locale;
}

/** 창마다 하나. 자료 검사는 프레임, 영속 설정 조회와 쓰기 순서는 호스트 경계에서 처리한다. */
export function createLanguageSession(options: LanguageSessionOptions): LanguageSession {
  let generation = 0, requestId = 1, closed = false, connected = false;
  let recommended: Locale = "en";
  let setting: LanguageSetting = { status: "loading" };
  let settingsVersion = 0;
  let lastReady: ReadyLanguageSetting | null = null;
  let current: Body | null = null;
  let pending: Transfer | null = null, failed: Change | null = null;
  let failedSavedBody: ReadyLanguageSetting | null = null;
  let draft: Locale | null = null, basis: ReadyLanguageSetting | null = null;
  let temporary: Locale | null = null, temporaryBase: ReadyLanguageSetting | null = null;
  let temporaryRequestId = 0;
  let open = false, editing = false, dismissed = false;
  let issue: LanguageIssue | null = null;
  let writing: Write | null = null, queued: Write | null = null;
  let conflict: Write | null = null;
  const flights = new Set<Locale>();

  function state(): LanguageState {
    return {
      setting, recommended,
      draft: draft ?? failed?.locale ?? pending?.change.locale ?? current?.locale ?? lastReady?.locale ?? recommended,
      applied: current?.locale ?? null, temporary, open, pending: pending?.change.locale ?? null, issue, online: connected,
      ...(setting.status === "invalid" && options.repair ? { canRepair: true } : {}),
    };
  }

  function publish(): void {
    if (!closed && generation > 0) options.post({ type: "languageState", generation, requestId, state: state() });
  }

  function sendCandidate(): void {
    if (closed || generation === 0 || !pending?.body || pending.sent === generation) return;
    pending.sent = generation;
    options.post({ type: "languageData", generation, requestId, ...pending.body });
  }

  function advance(): void {
    requestId++;
    pending = null;
    failed = null;
    queued = null;
    conflict = null;
    issue = null;
  }

  function finish(body: Body, change: Change): void {
    current = body;
    if (failedSavedBody?.locale === body.locale) failedSavedBody = null;
    pending = null;
    failed = null;
    issue = null;
    if (change.mode === "follow") {
      open = editing;
      publish();
      return;
    }
    draft = null;
    editing = open = false;
    if (change.mode === "restore") {
      temporary = null;
      temporaryBase = null;
      publish();
    } else {
      temporary = change.locale;
      temporaryBase = change.base;
      if (change.mode === "save" || change.mode === "repair") {
        requestSave(change.locale, change.base, change.mode === "repair" ? true : undefined);
      } else {
        temporaryRequestId = requestId;
        publish();
      }
    }
  }

  function applyFailure(change: Change, problem: LanguageIssue): void {
    // 초안을 버려도 같은 저장 판의 본문 실패는 자동으로 다시 시도하지 않는다.
    if (problem === "loadFailed" && setting.status === "ready" && setting.locale === change.locale) failedSavedBody = setting;
    pending = null;
    failed = change;
    issue = problem;
    open = true;
    publish();
  }

  function begin(change: Change): void {
    if (pending?.change.locale === change.locale && pending.change.mode === change.mode) return;
    advance();
    if (current?.locale === change.locale) {
      finish(current, change);
      return;
    }
    const load = connected ? options.load : options.loadOffline;
    if (!load && !flights.has(change.locale)) {
      applyFailure(change, "offline");
      return;
    }
    if (change.mode === "follow") open = editing;
    pending = { change, sent: 0 };
    publish();
    if (load && !flights.has(change.locale)) void fetchBody(change.locale, load);
  }

  async function fetchBody(locale: Locale, load: LoadLanguage): Promise<void> {
    flights.add(locale);
    let body: Body | undefined;
    try {
      const { json } = await load(locale);
      body = { locale, json };
    } catch {
      // 실패도 요청 도착 때의 선택에만 반영한다.
    }
    flights.delete(locale);
    if (closed || pending?.change.locale !== locale) return;
    if (body === undefined) {
      applyFailure(pending.change, connected || options.loadOffline ? "loadFailed" : "offline");
      return;
    }
    pending.body = body;
    sendCandidate();
  }

  function follow(): boolean {
    if (setting.status !== "ready" || temporary !== null || dismissed ||
      (pending && pending.change.mode !== "follow") || (failed && failed.mode !== "follow")) return false;
    if (setting.locale !== null) {
      const failedAtThisRevision = failedSavedBody?.locale === setting.locale && failedSavedBody.revision === setting.revision;
      if (!failedAtThisRevision && setting.locale !== current?.locale && setting.locale !== failed?.locale && setting.locale !== pending?.change.locale) {
        begin({ locale: setting.locale, mode: "follow", base: setting });
        return true;
      }
      if (setting.locale === current?.locale && (pending || failed)) advance();
    } else {
      if (pending || failed) advance();
      if (current === null) open = true;
    }
    return false;
  }

  function writeIssue(job: Write, problem: LanguageIssue): void {
    issue = problem;
    open = true;
    if (problem === "conflict") {
      conflict = job;
      draft = job.locale;
    }
    publish();
  }

  function requestSave(locale: Locale, base: ReadyLanguageSetting | null, repair?: true): void {
    temporaryRequestId = requestId;
    queued = { locale, base, requestId, repair };
    drain();
  }

  function drain(): void {
    if (writing || !queued) {
      publish();
      return;
    }
    const job = queued;
    queued = null;
    if (job.requestId !== requestId) return;
    if (!connected) return writeIssue(job, "offline");
    if (job.repair && setting.status === "invalid" && options.repair) {
      writing = job;
      publish();
      void repair(job, options.repair, settingsVersion);
      return;
    }
    if (setting.status !== "ready") return writeIssue(job, "saveFailed");
    if (setting.locale === job.locale) {
      temporary = null;
      temporaryBase = null;
      publish();
      return;
    }
    if (changedSince(job.base, setting)) return writeIssue(job, "conflict");
    const base = setting;
    writing = job;
    publish();
    void save(job, base, settingsVersion);
  }

  async function repair(job: Write, run: () => Promise<LanguageSetting>, readVersion: number): Promise<void> {
    let response: LanguageSetting = { status: "error" };
    try {
      const next = await run();
      if (isLanguageSetting(next)) response = next;
    } catch {
      // 복구에 실패하면 본문만 이번 창에 남긴다.
    }
    if (closed) return;
    writing = null;
    if (settingsVersion === readVersion) {
      setting = response;
      if (setting.status === "ready") lastReady = setting;
    }
    if (job.requestId === requestId) queued = { locale: job.locale, base: null, requestId };
    drain();
  }

  async function save(job: Write, base: ReadyLanguageSetting, readVersion: number): Promise<void> {
    let response: LanguageSaveResult;
    try {
      response = await options.save(job.locale, base.revision);
    } catch {
      response = { status: "error" };
    }
    if (closed) return;
    writing = null;
    // 호스트가 반환하는 최종 판도, 쓰기 중 별도로 전달된 외부 판보다 오래됐을 수 있다.
    if (response.setting && settingsVersion === readVersion) {
      setting = response.setting;
      if (setting.status === "ready") lastReady = setting;
    }
    if (response.status === "saved" && response.setting.locale === job.locale
      && setting.status === "ready" && setting.locale === job.locale && setting.revision === response.setting.revision) {
      // 이 창에서 앞서 시작한 쓰기는 새 초안의 외부 충돌로 세지 않는다.
      const updated = response.setting;
      if (basis?.revision === base.revision) basis = updated;
      if (temporaryBase?.revision === base.revision) temporaryBase = updated;
      if (pending?.change.base?.revision === base.revision) pending.change.base = updated;
      if (failed?.base?.revision === base.revision) failed.base = updated;
      if (queued?.base?.revision === base.revision) queued.base = updated;
    }
    if (setting.status === "ready" && setting.locale === job.locale) {
      if (job.requestId === requestId || temporaryRequestId === job.requestId) {
        temporary = null;
        temporaryBase = null;
        if (job.requestId === requestId) issue = null;
      }
    } else if (job.requestId === requestId) {
      writeIssue(job, setting.status === "ready" && changedSince(base, setting) ? "conflict" : "saveFailed");
      return;
    }
    drain();
  }

  function settings(value: LanguageSetting): void {
    if (closed) return;
    const next: LanguageSetting = isLanguageSetting(value) ? value : { status: "invalid" };
    if (next.status === setting.status && (next.status !== "ready" ||
      (setting.status === "ready" && next.revision === setting.revision && next.locale === setting.locale))) return;
    settingsVersion++;
    setting = next;
    if (next.status === "ready") lastReady = next;
    if (issue === "conflict") requestId++; // 이전에 표시한 저장값에 대한 덮어쓰기 클릭은 받지 않는다.
    if (next.status === "invalid" || next.status === "error") {
      if (pending?.change.mode === "follow") advance();
      if (current === null && pending === null && !dismissed) open = true;
    }
    if (next.status === "ready" && (pending?.change.mode === "restore" || failed?.mode === "restore")) {
      const target = (pending?.change ?? failed)?.locale;
      if (next.locale !== target) {
        restore(next);
        return;
      }
    }
    if (!follow()) publish();
  }

  function restore(saved: ReadyLanguageSetting): void {
    if (saved.locale !== null) {
      begin({ locale: saved.locale, mode: "restore", base: saved });
      return;
    }
    advance();
    temporary = null;
    temporaryBase = null;
    draft = null;
    basis = saved;
    publish();
  }

  function receive(message: LanguageFromFrame): void {
    if (closed || !isLanguageFromFrame(message) || message.generation !== generation || message.requestId !== requestId) return;
    if (message.type === "languageResult") {
      if (!pending?.body || pending.sent !== generation || pending.body.locale !== message.locale) return;
      if (message.ok) finish(pending.body, pending.change);
      else applyFailure(pending.change, "loadFailed");
      return;
    }
    if (message.intent === "open") {
      if (setting.status === "loading" || editing) return;
      if (!open) {
        draft = null;
        basis = lastReady;
        if (!failed) issue = null;
      }
      dismissed = false;
      open = editing = true;
      publish();
      options.reload();
      return;
    }
    if (!open) return;
    switch (message.intent) {
      case "select":
        basis = draft === null ? lastReady : basis;
        draft = message.locale;
        editing = true;
        advance();
        publish();
        break;
      case "cancel":
        advance();
        open = editing = false;
        dismissed = current === null;
        draft = null;
        basis = null;
        if (!follow()) publish();
        break;
      case "confirm":
        if (setting.status !== "ready" || !connected || conflict) return;
        if (draft === null && pending?.change.mode === "save") return;
        begin({ locale: state().draft, mode: "save", base: editing ? basis : setting });
        break;
      case "temporary":
        if (setting.status === "loading" || conflict) return;
        begin({ locale: state().draft, mode: "temporary", base: basis ?? lastReady });
        break;
      case "retryRead":
        options.reload();
        break;
      case "retryLoad":
        if (failed) begin(failed);
        break;
      case "restore":
        if (temporary === null || setting.status !== "ready") return;
        restore(setting);
        break;
      case "saveAgain":
        if (!temporary || conflict || !connected || setting.status !== "ready" || writing?.requestId === requestId || queued?.requestId === requestId) return;
        advance();
        requestSave(temporary, temporaryBase);
        break;
      case "overwrite":
        if (!connected) return;
        if (setting.status === "invalid" && options.repair) {
          if (writing?.repair && writing.requestId === requestId) return;
          begin({ locale: state().draft, mode: "repair", base: null });
          return;
        }
        if (!conflict || setting.status !== "ready") return;
        const locale = conflict.locale;
        advance();
        draft = null;
        open = editing = false;
        requestSave(locale, setting);
        break;
    }
  }

  return {
    ready() {
      if (closed) return;
      generation++;
      publish();
      if (current) options.post({ type: "languageData", generation, requestId, ...current });
      sendCandidate();
    },
    receive, settings, state,
    recommendation(app, device) {
      const next = recommend(app, device);
      if (closed || next === recommended) return;
      recommended = next;
      publish();
    },
    online(value) {
      if (closed || value === connected) return;
      connected = value;
      if (connected && failed?.mode === "follow" && issue === "offline" && setting.status === "ready" && setting.locale === failed.locale) begin(failed);
      else publish();
    },
    close() {
      closed = true;
      advance();
      current = null;
    },
  };
}
