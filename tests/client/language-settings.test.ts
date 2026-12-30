import { afterEach, expect, it, vi } from "vitest";
import { createLanguageSession } from "../../client/language";
import { createLanguageSettings, summaryLocale, type DeviceLanguageSettings, type LanguageWriteLock } from "../../client/language-settings";
import { webLanguageWriteLock } from "../../client/web";
import { LOCALES, type Locale } from "../../shared/copy/locale";
import type { LanguageSetting, LanguageToFrame } from "../../shared/frame-protocol";
import { languageSettings, prefsSettings } from "../../shared/prefs";

function device(publish?: (setting: LanguageSetting) => void, lock?: LanguageWriteLock) {
  const read = vi.fn<() => Promise<void>>(async () => {});
  const write = vi.fn<(values: { locale: Locale | null }, revision: string) => Promise<boolean>>(async () => true);
  const reset = vi.fn<() => Promise<boolean>>(async () => true);
  const events: LanguageSetting[] = [];
  const commits: (() => void)[] = [];
  const settings = createLanguageSettings((s) => {
    events.push(s);
    publish?.(s);
  }, (resolve) => commits.push(resolve), lock);
  const methods = { reload: read, save: write, reset };
  const ready = (locale: Locale | null, revision: string): DeviceLanguageSettings => ({ status: "ready", values: { locale }, revision, ...methods });
  const invalid = { status: "invalid", revision: "broken", ...methods } as const;
  function commit(snapshot: DeviceLanguageSettings) {
    const resolve = commits.shift();
    expect(resolve).toBeDefined();
    settings.observe(snapshot);
    resolve!();
  }
  async function open(cached: DeviceLanguageSettings, actual = cached) {
    settings.observe(cached);
    const pending = settings.reload();
    await Promise.resolve();
    commit(actual);
    await pending;
  }
  function checked(snapshot: DeviceLanguageSettings) {
    return vi.waitFor(() => expect(commits).toHaveLength(1)).then(() => commit(snapshot));
  }
  return { read, write, reset, events, commits, settings, methods, ready, invalid, commit, checked, open };
}

afterEach(() => vi.unstubAllGlobals());

function holdWrite() {
  let release!: () => void;
  const promise = new Promise<boolean>((resolve) => { release = () => resolve(true); });
  return { promise, release };
}

function browserLocks() {
  const pending: string[] = [];
  let queue: Promise<unknown> = Promise.resolve();
  const request = vi.fn((name: string, { signal }: { signal: AbortSignal }, run: () => Promise<boolean>) => {
    pending.push(name);
    const result = queue.then(() => {
      if (signal.aborted) throw new Error("aborted");
      return run();
    });
    queue = result.catch(() => undefined);
    return result;
  });
  vi.stubGlobal("navigator", { locks: { request } });
  return { lock: webLanguageWriteLock("web")!, request, pending };
}

it("웹 잠금을 지원하지 않으면 SDK 경로를 사용하고 네이티브에서는 웹 API를 읽지 않는다", () => {
  const locks = vi.fn();
  vi.stubGlobal("navigator", { get locks() { return locks(); } });
  expect(webLanguageWriteLock("ios")).toBeUndefined();
  expect(locks).not.toHaveBeenCalled();
  expect(webLanguageWriteLock("web")).toBeUndefined();
});

it("노출됐지만 막힌 웹 잠금은 SDK 경로로 한 번만 시도한다", async () => {
  const request = vi.fn(async () => { throw Object.assign(new Error(), { name: "SecurityError" }); });
  vi.stubGlobal("navigator", { locks: { request } });
  const work = vi.fn(async () => true);
  const lock = webLanguageWriteLock("web")!;
  expect(await lock(new AbortController().signal, work)).toBe(true);
  expect(request).toHaveBeenCalledOnce();
  expect(work).toHaveBeenCalledOnce();
});

it("같은 판에서 두 탭이 동시에 저장하면 먼저 저장한 선택만 쓰고 늦은 탭에 최신 판을 반환한다", async () => {
  const { lock, request, pending } = browserLocks();
  const left = device(undefined, lock);
  const right = device(undefined, webLanguageWriteLock("web"));
  let stored: { locale: Locale; revision: string } = { locale: "ko", revision: "old" };
  const first = holdWrite();
  left.write.mockImplementationOnce(async ({ locale }, revision) => {
    const checked = stored.revision === revision;
    await first.promise; // SDK에서는 읽기와 쓰기 사이에 다른 런타임이 끼어들 수 있다.
    if (checked && locale !== null) stored = { locale, revision: "left" };
    return checked;
  });
  right.write.mockImplementationOnce(async ({ locale }, revision) => {
    if (stored.revision !== revision || locale === null) return false;
    stored = { locale, revision: "right" };
    return true;
  });
  await left.open(left.ready("ko", "old"));
  await right.open(right.ready("ko", "old"));
  const savingLeft = left.settings.save("ja", "old");
  const savingRight = right.settings.save("zh-Hant", "old");
  await left.checked(left.ready("ko", "old"));
  await right.checked(right.ready("ko", "old"));
  await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(2));
  expect(new Set(pending).size).toBe(1);
  expect(left.write).toHaveBeenCalledOnce();
  expect(right.write).not.toHaveBeenCalled();
  first.release();
  // 첫 창의 React 반영을 보류해도 둘째 창은 잠금을 얻는다.
  await vi.waitFor(() => expect(right.write).toHaveBeenCalledOnce());
  await left.checked(left.ready(stored.locale, stored.revision));
  await right.checked(right.ready(stored.locale, stored.revision));
  const setting = { status: "ready", locale: "ja", revision: "left" };
  expect(left.write).toHaveBeenCalledExactlyOnceWith({ locale: "ja" }, "old");
  expect(await savingLeft).toEqual({ status: "saved", setting });
  expect(await savingRight).toEqual({ status: "error", setting });
});

it.each(["save", "repair"] as const)("잠금을 기다리는 중 창이 닫히면 %s 쓰기를 시작하지 않는다", async (operation) => {
  const { lock, request } = browserLocks();
  const first = holdWrite();
  const blocker = lock(new AbortController().signal, () => first.promise);
  const d = device(undefined, lock);
  const old = operation === "save" ? d.ready(null, "missing") : d.invalid;
  await d.open(old);
  const writing = operation === "save" ? d.settings.save("en", "missing") : d.settings.repair();
  await d.checked(old);
  await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(2));
  const [, options] = request.mock.calls[1];
  expect(options.signal.aborted).toBe(false);
  d.settings.close();
  expect(options.signal.aborted).toBe(true);
  first.release();
  await blocker;
  expect(await writing).toEqual({ status: "error" });
  expect(d.reset).not.toHaveBeenCalled();
  expect(d.write).not.toHaveBeenCalled();
});

it("첫 저장 뒤 재조회에 실패하면 저장 성공을 반환하거나 다시 쓰지 않는다", async () => {
  const d = device();
  const old = d.ready(null, "missing");
  await d.open(old);
  const save = d.settings.save("en", "missing");
  await d.checked(old);
  // SDK는 성공했지만, 실제 저장소 확인은 실패했다.
  await d.checked({ status: "error", ...d.methods });
  expect(await save).toEqual({ status: "error", setting: { status: "error" } });
  expect(d.write).toHaveBeenCalledExactlyOnceWith({ locale: "en" }, "missing");
  expect(d.events).toEqual([{ status: "ready", locale: null, revision: "missing" }]);
});

it("언어 설정만 기기 기본값을 사용하고 저장 언어는 정확한 코드만 받는다", () => {
  expect(languageSettings).toMatchObject({ id: "language", scope: "device", version: 1 });
  expect(languageSettings.schema.parse({})).toEqual({ locale: null });
  for (const locale of [...LOCALES, null]) expect(languageSettings.schema.parse({ locale })).toEqual({ locale });
  for (const values of [{ locale: "zh-CN" }, { locale: "EN" }, { locale: "ja-JP" }, { locale: "ja_JP" }, { locale: 1 }, { locale: "en", saver: true }, { saver: true }]) {
    expect(languageSettings.schema.safeParse(values).success).toBe(false);
  }
  expect(prefsSettings.schema.parse({ saver: true })).toEqual({ saver: true });
});

it("다시 연 창은 캐시에 남은 값 대신 재조회한 값을 받고 외부 변경을 되쓰지 않는다", async () => {
  const d = device();
  d.settings.observe(d.ready("ko", "old"));
  const opened = d.settings.reload();
  expect(d.settings.reload()).toBe(opened);
  expect(d.events).toEqual([]);
  await Promise.resolve();
  expect(d.events).toEqual([]);
  d.commit(d.ready("en", "current"));
  await opened;
  d.settings.observe(d.ready("en", "current"));
  d.settings.observe(d.ready("zh-Hant", "external"));
  expect(d.events).toEqual([
    { status: "ready", locale: "en", revision: "current" },
    { status: "ready", locale: "zh-Hant", revision: "external" },
  ]);
  expect(d.read).toHaveBeenCalledTimes(1);
  expect(d.write).not.toHaveBeenCalled();
});

it("성공한 쓰기의 최신 판을 받고, 이후에 도착한 외부 변경만 구독으로 보낸다", async () => {
  const d = device();
  await d.open(d.ready("ko", "old"));
  const saved = d.settings.save("en", "old");
  await d.checked(d.ready("ko", "old"));
  await d.checked(d.ready("en", "written"));
  expect(d.write).toHaveBeenCalledExactlyOnceWith({ locale: "en" }, "old");
  expect(d.read).toHaveBeenCalledTimes(3);
  expect(await saved).toEqual({ status: "saved", setting: { status: "ready", locale: "en", revision: "written" } });
  expect(d.events).toEqual([{ status: "ready", locale: "ko", revision: "old" }]);
  d.settings.observe(d.ready("en", "written"));
  d.settings.observe(d.ready("zh-Hans", "other-window"));
  expect(d.events.at(-1)).toEqual({ status: "ready", locale: "zh-Hans", revision: "other-window" });
});

it.each(["changed", "same", "error", "invalid"] as const)("저장 실패 후 %s 재조회 결과를 이전 화면 값과 섞지 않는다", async (outcome) => {
  const d = device();
  const old = d.ready("ko", "old");
  await d.open(old);
  d.write.mockResolvedValueOnce(false);
  const save = d.settings.save("en", "old");
  await d.checked(old);
  await vi.waitFor(() => expect(d.commits).toHaveLength(1));
  expect(d.read).toHaveBeenCalledTimes(3);
  const other = d.ready("zh-Hant", "external");
  d.commit(outcome === "changed" ? other : outcome === "same" ? old
    : outcome === "invalid" ? d.invalid : { status: "error", ...d.methods });
  expect(await save).toEqual({ status: "error", setting: outcome === "changed"
    ? { status: "ready", locale: "zh-Hant", revision: "external" }
    : outcome === "same" ? { status: "ready", locale: "ko", revision: "old" } : { status: outcome } });
  expect(d.events).toEqual([{ status: "ready", locale: "ko", revision: "old" }]);
});

it("진입 재조회가 먼저 바꾼 판이나 잘못된 문서에는 쓰지 않는다", async () => {
  const d = device();
  const old = d.ready("ko", "old");
  await d.open(old);
  const read = d.settings.reload();
  const save = d.settings.save("en", "old");
  await Promise.resolve();
  d.commit(d.ready("zh-Hant", "new"));
  await read;
  await d.checked(d.ready("zh-Hant", "new"));
  expect(await save).toEqual({ status: "error", setting: { status: "ready", locale: "zh-Hant", revision: "new" } });
  const invalidSave = d.settings.save("en", "new");
  await d.checked(d.invalid);
  expect(await invalidSave).toEqual({ status: "error", setting: { status: "invalid" } });
  expect(d.write).not.toHaveBeenCalled();
});

it("닫은 창에 늦은 재조회 값을 전달하지 않는다", async () => {
  const d = device();
  const old = d.ready(null, "missing");
  d.settings.observe(old);
  const read = d.settings.reload();
  await Promise.resolve();
  d.settings.close();
  d.commit(d.ready("en", "external"));
  await read;
  expect(d.events).toEqual([]);
});

it("복구는 최신 판이 잘못됐을 때만 그 판을 초기화하고 새 판을 돌려준다", async () => {
  const d = device();
  const stale = d.invalid;
  const resetLatest = vi.fn(async () => true);
  const fresh = { ...stale, revision: "fresh-broken", reset: resetLatest };
  await d.open(stale);
  const repair = d.settings.repair();
  expect(d.settings.repair()).toBe(repair);
  await vi.waitFor(() => expect(d.commits).toHaveLength(1));
  expect(d.reset).not.toHaveBeenCalled();
  expect(resetLatest).not.toHaveBeenCalled();
  d.commit(fresh);
  await vi.waitFor(() => expect(d.commits).toHaveLength(1));
  expect(d.reset).not.toHaveBeenCalled();
  expect(resetLatest).toHaveBeenCalledOnce();
  d.commit(d.ready(null, "reset-revision"));
  expect(await repair).toEqual({ status: "ready", locale: null, revision: "reset-revision" });
  expect(d.read).toHaveBeenCalledTimes(3);
  expect(d.events).toEqual([{ status: "invalid" }]);
  expect(d.write).not.toHaveBeenCalled();
});

it.each(["ready", "error", "closed"] as const)("복구 전 다시 읽은 값이 %s이면 초기화하지 않는다", async (status) => {
  const d = device();
  const invalid = d.invalid;
  await d.open(invalid);
  const repair = d.settings.repair();
  await vi.waitFor(() => expect(d.commits).toHaveLength(1));
  if (status === "closed") d.settings.close();
  d.commit(status === "ready" ? d.ready("zh-Hant", "external") : status === "error" ? { status, ...d.methods } : invalid);
  expect(await repair).toEqual(status === "ready" ? { status, locale: "zh-Hant", revision: "external" } : { status: "error" });
  expect(d.reset).not.toHaveBeenCalled();
  expect(d.write).not.toHaveBeenCalled();
  expect(d.events).toEqual([{ status: "invalid" }]);
});

it.each(["ready", "invalid"] as const)("초기화가 실패하면 재조회에서 얻은 %s 판을 돌려준다", async (latest) => {
  const d = device();
  const invalid = d.invalid;
  d.reset.mockResolvedValueOnce(false);
  await d.open(invalid);
  const repair = d.settings.repair();
  await vi.waitFor(() => expect(d.commits).toHaveLength(1));
  d.commit(invalid);
  await vi.waitFor(() => expect(d.commits).toHaveLength(1));
  d.commit(latest === "ready" ? d.ready("ko", "newer") : invalid);
  expect(await repair).toEqual(latest === "ready" ? { status: "ready", locale: "ko", revision: "newer" } : { status: "invalid" });
  expect(d.reset).toHaveBeenCalledOnce();
  expect(d.write).not.toHaveBeenCalled();
});

it("복구 단추는 본문 검사 후 언어 문서만 고치고 새 판으로 그 선택을 저장한다", async () => {
  const d = device((setting) => session.settings(setting));
  const posted: LanguageToFrame[] = [];
  const session = createLanguageSession({
    post: (message) => posted.push(message),
    load: async (locale) => ({ json: locale }),
    save: d.settings.save, repair: d.settings.repair, reload: () => { void d.settings.reload(); },
  });
  session.online(true);
  session.ready();
  const invalid = d.invalid;
  await d.open(invalid);
  expect(session.state()).toMatchObject({ canRepair: true, draft: "en", open: true });
  const { generation, requestId } = posted.findLast((m) => m.type === "languageState")!;
  session.receive({ type: "languageIntent", generation, requestId, intent: "overwrite" });
  await Promise.resolve();
  const data = posted.findLast((m) => m.type === "languageData")!;
  expect(d.read).toHaveBeenCalledOnce();
  expect(d.reset).not.toHaveBeenCalled();
  expect(d.write).not.toHaveBeenCalled();
  session.receive({ type: "languageResult", generation: data.generation, requestId: data.requestId, locale: "en", ok: true });
  await vi.waitFor(() => expect(d.commits).toHaveLength(1));
  expect(d.reset).not.toHaveBeenCalled();
  d.commit(invalid);
  await vi.waitFor(() => expect(d.commits).toHaveLength(1));
  expect(d.reset).toHaveBeenCalledOnce();
  expect(d.write).not.toHaveBeenCalled();
  d.commit(d.ready(null, "reset-revision"));
  await d.checked(d.ready(null, "reset-revision"));
  await d.checked(d.ready("en", "written"));
  expect(d.write).toHaveBeenCalledExactlyOnceWith({ locale: "en" }, "reset-revision");
  await vi.waitFor(() => expect(session.state()).toMatchObject({
    applied: "en", temporary: null, issue: null,
    setting: { status: "ready", locale: "en", revision: "written" },
  }));
  expect(session.state().canRepair).toBeUndefined();
});

it("다른 탭 저장과 충돌하면 현재 언어를 유지하고 최신 판에서 다시 확인한 뒤에만 쓴다", async () => {
  const d = device((setting) => session.settings(setting));
  const posted: LanguageToFrame[] = [];
  const load = vi.fn(async (locale: Locale) => ({ json: locale }));
  const session = createLanguageSession({
    post: (message) => posted.push(message),
    load, save: d.settings.save, reload: () => { void d.settings.reload(); },
  });
  session.recommendation("en", "zh-TW");
  session.online(true);
  session.ready();
  const old = d.ready(null, "missing");
  await d.open(old);
  expect(load).not.toHaveBeenCalled();
  const first = posted.findLast((m) => m.type === "languageState")!;
  expect(first.state).toMatchObject({ draft: "en", open: true });
  session.receive({ type: "languageIntent", generation: first.generation, requestId: first.requestId, intent: "confirm" });
  await Promise.resolve();
  expect(load).toHaveBeenCalledExactlyOnceWith("en");
  expect(d.write).not.toHaveBeenCalled();
  const { generation, requestId } = posted.findLast((m) => m.type === "languageData")!;
  session.receive({ type: "languageResult", generation, requestId, ok: true, locale: "en" });
  await d.checked(old);
  await d.checked(d.ready("ko", "another-window"));
  await vi.waitFor(() => expect(session.state()).toMatchObject({
    applied: "en", temporary: "en", draft: "en", open: true, issue: "conflict",
    setting: { status: "ready", locale: "ko", revision: "another-window" },
  }));
  session.receive({ type: "languageIntent", generation, requestId, intent: "saveAgain" });
  expect(d.write).toHaveBeenCalledExactlyOnceWith({ locale: "en" }, "missing");

  const latest = posted.findLast((m) => m.type === "languageState")!;
  session.receive({ type: "languageIntent", generation: latest.generation, requestId: latest.requestId, intent: "overwrite" });
  await d.checked(d.ready("ko", "another-window"));
  await d.checked(d.ready("en", "written"));
  await vi.waitFor(() => expect(session.state()).toMatchObject({
    applied: "en", temporary: null, open: false, issue: null,
    setting: { status: "ready", locale: "en", revision: "written" },
  }));
  expect(d.write.mock.calls).toEqual([[{ locale: "en" }, "missing"], [{ locale: "en" }, "another-window"]]);
  expect(load).toHaveBeenCalledOnce();
});

it("요약은 저장값을 따르고, 조회 중 또는 실패한 동안에만 마지막 확인값을 쓴다", () => {
  expect(summaryLocale("ready", "zh-Hant", "ko", "en")).toBe("zh-Hant");
  expect(summaryLocale("ready", null, "ko", "en")).toBe("en");
  expect(summaryLocale("loading", null, "ko", "en")).toBe("ko");
  expect(summaryLocale("error", null, null, "en")).toBe("en");
  expect(summaryLocale("invalid", null, "ko", "en")).toBe("en");
});
