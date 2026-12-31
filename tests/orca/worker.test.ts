import { it, expect, vi } from "vitest";
import { existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import activate, { deactivate } from "../../orca/worker";
import type { WorkerHost } from "../../orca/host";
import { assembleState, type Part } from "../../orca/chunks";
import { headSchema } from "../../orca/protocol";
import { summaryFor } from "../../shared/copy/summary";
import { sidebarLabel } from "../../shared/game/view";

function panelHost(call: WorkerHost["host"]["call"]) {
  let handler: Parameters<WorkerHost["panels"]["handle"]>[1];
  const events = new Map<string, (e: unknown) => void>();
  const post = vi.fn();
  let settingsChanged: (change: { key: string }) => void;
  const host: WorkerHost = {
    host: { call },
    settings: {
      onDidChange(listener) {
        settingsChanged = listener;
        return { dispose() {} };
      },
    },
    events: {
      on(name, cb) {
        events.set(name, cb);
        return { dispose: () => events.delete(name) };
      },
    },
    panels: {
      post,
      handle(_, fn) {
        handler = fn;
      },
    },
  };
  const ask = (input: unknown, id = "window-1", signal = new AbortController().signal) =>
    handler(input, {
      panel: { id, surface: "panel", contributionId: "voyage" },
      signal,
    });
  const head = async (id?: string) => headSchema.parse(await ask({ type: "head" }, id));
  const snapshot = async (id?: string) => {
    const { stamp } = await head(id);
    return assembleState([(await ask({ type: "state", stamp }, id)) as Part]);
  };
  return { host, events, post, ask, head, snapshot, settingsChanged: (key: string) => settingsChanged({ key }) };
}
it("프로필이 없으면 저장을 거부하고, 다시 켜면 출항을 복구하고 지난 요청은 거절한다", async () => {
  const root = mkdtempSync(join(tmpdir(), "wv-worker-"));
  let handler: Parameters<WorkerHost["panels"]["handle"]>[1];
  const orca: WorkerHost = {
    settings: { onDidChange: () => ({ dispose() {} }) },
    panels: {
      post() {},
      handle(_, fn) {
        handler = fn;
      },
    },
    events: {
      on() {
        return { dispose() {} };
      },
    },
    host: {
      async call(name) {
        return name === "settings.get" ? { settings: { saver: false } } : { workspaces: [], truncated: false };
      },
    },
  };
  const ask = (input: unknown, contributionId = "voyage", signal = new AbortController().signal) =>
    handler(input, {
      panel: { id: "window-1", surface: "panel", contributionId },
      signal,
    });
  const snapshot = async () => {
    const { stamp } = headSchema.parse(await ask({ type: "head" }));
    return assembleState([(await ask({ type: "state", stamp })) as Part]);
  };
  try {
    vi.stubEnv("ORCA_USER_DATA_PATH", "");
    await activate(orca);
    expect(await ask({ type: "head" })).toMatchObject({ type: "unavailable" });
    await deactivate();
    vi.stubEnv("ORCA_USER_DATA_PATH", root);
    await activate(orca);
    const s = await snapshot();
    const q = {
      type: "act",
      stamp: s.stamp,
      clientId: crypto.randomUUID(),
      requestId: 1,
      action: { type: "depart", to: s.view.port!.departs[0].to },
      revision: 0,
    };
    expect(await ask(q, "wrong")).toMatchObject({ type: "unavailable" });
    expect(await ask(q)).toMatchObject({ ok: true });
    expect(await ask(q)).toMatchObject({ ok: false });
    await deactivate();
    await activate(orca);
    expect((await snapshot()).view.sea?.to).toBe(q.action.to);
    expect(await ask(q)).toMatchObject({ ok: false });
  } finally {
    await deactivate();
    vi.unstubAllEnvs();
    rmSync(root, { recursive: true, force: true });
  }
});

it("늦은 설정을 두 창이 기다리지 않고 새 설정을 옛 응답이 덮지 않는다", async () => {
  const root = mkdtempSync(join(tmpdir(), "wv-worker-settings-"));
  let finishRead!: (value: unknown) => void;
  const slowRead = new Promise<unknown>((resolve) => { finishRead = resolve; });
  let startRead!: () => void;
  const reading = new Promise<void>((resolve) => { startRead = resolve; });
  let settings = false, gets = 0;
  const { host, ask, snapshot } = panelHost(async (name, args) => {
    if (name === "settings.set") settings = args.value === true;
    if (name === "settings.get") {
      if (++gets > 1) return { settings: { saver: settings } };
      startRead();
      return slowRead;
    }
    return { workspaces: [], truncated: false };
  });
  vi.useFakeTimers();
  vi.stubEnv("ORCA_USER_DATA_PATH", root);
  const activated = activate(host);
  try {
    await reading;
    let completed = false;
    void activated.then(() => { completed = true; });
    await vi.advanceTimersByTimeAsync(5001);
    expect(completed).toBe(true);
    const [a, b] = await Promise.all([snapshot("a"), snapshot("b")]);
    expect(a.online && b.online).toBe(true);
    expect(a.saver).toBeNull();
    expect(b.saver).toBeNull();
    expect(gets).toBe(1);
    expect(
      await ask({ type: "prefs", stamp: a.stamp, clientId: crypto.randomUUID(), requestId: 1, saver: true }, "a"),
    ).toMatchObject({ ok: true });
    finishRead({ settings: { saver: false } });
    await vi.advanceTimersByTimeAsync(0);
    expect((await snapshot("b")).saver).toBe(true);
  } finally {
    finishRead({ settings: { saver: false } });
    await activated;
    await deactivate();
    vi.useRealTimers();
    vi.unstubAllEnvs();
    rmSync(root, { recursive: true, force: true });
  }
});

it("두 창의 잇단 확인은 설정 한 번을 공유하고 실패한 읽기는 바로 다시 시도한다", async () => {
  const root = mkdtempSync(join(tmpdir(), "wv-worker-poll-"));
  let gets = 0, saver = false, fail = false;
  const { host, ask, snapshot } = panelHost(async (name) => {
    if (name !== "settings.get") return { workspaces: [], truncated: false };
    ++gets;
    if (fail) throw new Error("offline");
    return { settings: { saver } };
  });
  vi.useFakeTimers();
  vi.stubEnv("ORCA_USER_DATA_PATH", root);
  try {
    await activate(host);
    expect((await snapshot("a")).saver).toBe(false);
    await vi.advanceTimersByTimeAsync(100);
    expect((await snapshot("b")).saver).toBe(false);
    expect(gets).toBe(1);
    saver = true;
    await vi.advanceTimersByTimeAsync(4900);
    expect((await snapshot("a")).saver).toBe(true);
    expect(gets).toBe(2);
    saver = false;
    fail = true;
    await vi.advanceTimersByTimeAsync(5000);
    expect(gets).toBe(3);
    fail = false;
    await ask({ type: "head" }, "b");
    await vi.advanceTimersByTimeAsync(0);
    expect((await snapshot("a")).saver).toBe(false);
    expect(gets).toBe(4);
  } finally {
    await deactivate();
    vi.useRealTimers();
    vi.unstubAllEnvs();
    rmSync(root, { recursive: true, force: true });
  }
});

it("설정 쓰기에 실패하면 즉시 다시 읽고, 성공 뒤 다른 창의 변경도 한 주기 안에 읽는다", async () => {
  const root = mkdtempSync(join(tmpdir(), "wv-worker-write-"));
  let saver = false, fail = true, gets = 0;
  const { host, ask, snapshot } = panelHost(async (name, args) => {
    if (name === "settings.set") {
      if (fail) throw new Error("offline");
      saver = args.value === true;
    }
    if (name === "settings.get") { ++gets; return { settings: { saver } }; }
    return { workspaces: [], truncated: false };
  });
  vi.useFakeTimers();
  vi.stubEnv("ORCA_USER_DATA_PATH", root);
  try {
    await activate(host);
    const initial = await snapshot("a");
    const write = async (stamp: typeof initial.stamp, value: boolean) =>
      ask({ type: "prefs", stamp, clientId: crypto.randomUUID(), requestId: 1, saver: value }, "a");
    expect(await write(initial.stamp, true)).toMatchObject({ ok: false });
    saver = true;
    await ask({ type: "head" }, "b");
    await vi.advanceTimersByTimeAsync(0);
    expect((await snapshot("b")).saver).toBe(true);
    expect(gets).toBe(2);
    fail = false;
    await vi.advanceTimersByTimeAsync(100);
    expect(await write((await snapshot("a")).stamp, false)).toMatchObject({ ok: true });
    expect((await snapshot("b")).saver).toBe(false);
    saver = true;
    await vi.advanceTimersByTimeAsync(4999);
    expect(gets).toBe(2);
    await vi.advanceTimersByTimeAsync(1);
    expect((await snapshot("a")).saver).toBe(true);
    expect(gets).toBe(3);
  } finally {
    await deactivate();
    vi.useRealTimers();
    vi.unstubAllEnvs();
    rmSync(root, { recursive: true, force: true });
  }
});

it.each(["실패", "대기 중 취소", "호출 중 취소"])("다른 창의 절전 저장 성공 뒤 %s하면 다음 확인에서 실제 설정을 다시 읽는다", async end => {
  const root = mkdtempSync(join(tmpdir(), "wv-worker-overlap-"));
  let release!: () => void, started!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  const writing = new Promise<void>(resolve => { started = resolve; });
  const cancel = new AbortController();
  const writes: unknown[] = [];
  let gets = 0;
  const { host, ask, snapshot } = panelHost(async (name, args) => {
    if (name === "settings.get") {
      ++gets;
      return { settings: { saver: false, language: "ko" } };
    }
    if (name === "settings.set") {
      writes.push(args.value);
      if (args.value === true) { started(); await held; }
      else if (end === "실패") throw Error("offline");
      else cancel.abort();
      return { ok: true };
    }
    return { workspaces: [], truncated: false };
  });
  vi.useFakeTimers();
  vi.stubEnv("ORCA_USER_DATA_PATH", root);
  try {
    await activate(host);
    const [a, b] = await Promise.all([snapshot("a"), snapshot("b")]);
    const first = ask({ type: "prefs", stamp: a.stamp, clientId: crypto.randomUUID(), requestId: 1, saver: true }, "a");
    await writing;
    const second = ask({ type: "prefs", stamp: b.stamp, clientId: crypto.randomUUID(), requestId: 1, saver: false }, "b", cancel.signal);
    if (end === "대기 중 취소") cancel.abort();
    release();
    const success = await first;
    expect(success).toMatchObject({ ok: true });
    const { stamp } = headSchema.pick({ stamp: true }).strip().parse(success);
    expect(await second).toMatchObject({ ok: false, stamp });
    expect(writes).toEqual(end === "대기 중 취소" ? [true] : [true, false]);
    expect(gets).toBe(1);
    await ask({ type: "head" }, "b");
    await vi.advanceTimersByTimeAsync(0);
    expect((await snapshot("a")).saver).toBe(false);
    expect(gets).toBe(2);
  } finally {
    release();
    await deactivate();
    vi.useRealTimers();
    vi.unstubAllEnvs();
    rmSync(root, { recursive: true, force: true });
  }
});

it("언어가 기록된 직후 호출이 취소되면 사전 조회의 5초 제한 없이 다시 읽는다", async () => {
  const root = mkdtempSync(join(tmpdir(), "wv-language-cancel-"));
  const cancel = new AbortController();
  let language = "ko";
  const { host, ask, head, snapshot } = panelHost(async (name, args) => {
    if (name === "settings.get") return { settings: { language, saver: false } };
    if (name === "settings.set") {
      if (args.key === "language") {
        language = String(args.value);
        cancel.abort();
      }
      return { ok: true };
    }
    return { workspaces: [], truncated: false };
  });
  vi.useFakeTimers();
  vi.stubEnv("ORCA_USER_DATA_PATH", root);
  try {
    await activate(host);
    const before = await snapshot("b");
    expect(await ask({ type: "prefs", stamp: before.stamp, clientId: crypto.randomUUID(),
      requestId: 1, saver: true }, "b")).toMatchObject({ ok: true });
    const a = await head("a");
    if (a.language.status !== "ready") throw Error("language");
    await ask({ type: "language", stamp: a.stamp, clientId: crypto.randomUUID(),
      requestId: 1, locale: "en", revision: a.language.revision }, "a", cancel.signal);
    await vi.advanceTimersByTimeAsync(0);
    expect((await head("b")).language).toMatchObject({ status: "ready", locale: "en" });
  } finally {
    await deactivate();
    vi.useRealTimers();
    vi.unstubAllEnvs();
    rmSync(root, { recursive: true, force: true });
  }
});
it("두 창의 언어 판과 절전 쓰기를 직렬화하고 이전 판을 저장하지 않는다", async () => {
  const root = mkdtempSync(join(tmpdir(), "wv-worker-language-"));
  const gets = vi.fn(), sets = vi.fn(), status = vi.fn();
  let start: (() => void) | undefined, finish: (() => void) | undefined;
  const started = new Promise<void>(resolve => { start = resolve; });
  const gate = new Promise<void>(resolve => { finish = resolve; });
  let settings = { language: "unset", saver: false };
  const { host, ask, head, snapshot, post } = panelHost(async (name, args) => {
    if (name === "settings.get") { gets(); return { settings: { ...settings } }; }
    if (name === "settings.set") {
      sets(args);
      if (args.value === "en") { start?.(); await gate; }
      settings = { ...settings, [args.key as string]: args.value };
      return { ok: true };
    }
    if (name === "statusBar.update") status(args);
    return { workspaces: [], truncated: false };
  });
  vi.useFakeTimers();
  vi.stubEnv("ORCA_USER_DATA_PATH", root);
  try {
    await activate(host);
    const before = await snapshot("a");
    const [a, b] = await Promise.all([head("a"), head("b")]);
    expect(a.language).toMatchObject({ status: "ready", locale: null });
    expect(b.language).toEqual(a.language);
    expect(gets).toHaveBeenCalledTimes(1);
    expect(status.mock.lastCall?.[0].text).toBe("일바람 항해 · Workwind Voyage");
    await vi.advanceTimersByTimeAsync(100);
    post.mockClear();
    if (a.language.status !== "ready") throw Error("language");
    const q = { type: "language", stamp: a.stamp, clientId: crypto.randomUUID(),
      requestId: 1, locale: "en", revision: a.language.revision };
    const writeA = ask(q, "a");
    await started;
    const writeB = ask({ ...q, stamp: b.stamp, locale: "zh-Hant" }, "b");
    expect((await head("b")).language).toEqual(a.language);
    finish?.();
    expect(await writeA).toMatchObject({ ok: true, stamp: a.stamp });
    expect(await writeB).toMatchObject({ ok: false, stamp: a.stamp });
    await vi.advanceTimersByTimeAsync(100);
    expect(post.mock.calls).toEqual([["voyage.changed", a.stamp]]);
    expect(await snapshot("b")).toEqual(before);
    const after = await head("b");
    expect(after.language).toMatchObject({ status: "ready", locale: "en" });
    expect(status.mock.lastCall?.[0].text).toBe(sidebarLabel(before.view, summaryFor("en")));
    expect(await ask(q, "a")).toMatchObject({ ok: false });
    if (after.language.status !== "ready") throw Error("language");
    const [lang, prefs] = await Promise.all([
      ask({ ...q, locale: "ja", revision: after.language.revision, requestId: 2 }, "a"),
      ask({ type: "prefs", clientId: q.clientId, requestId: 2, stamp: b.stamp, saver: true }, "b"),
    ]);
    expect(lang).toMatchObject({ ok: true });
    expect(prefs).toMatchObject({ ok: true });
    expect(sets.mock.calls.map(([value]) => value)).toEqual([
      { key: "language", value: "en" }, { key: "language", value: "ja" }, { key: "saver", value: true },
    ]);
    expect((await snapshot("a")).saver).toBe(true);
    expect((await head("a")).language).toMatchObject({ locale: "ja" });
    expect(status.mock.lastCall?.[0].text).toBe(sidebarLabel(before.view, summaryFor("ja")));
  } finally {
    finish?.();
    await deactivate();
    vi.useRealTimers();
    vi.unstubAllEnvs();
    rmSync(root, { recursive: true, force: true });
  }
});

it("패널이 없어도 외부 설정을 공유 주기로 읽되 잘못된 값을 덮어쓰지 않는다", async () => {
  const root = mkdtempSync(join(tmpdir(), "wv-worker-language-external-"));
  const status = vi.fn(), sets = vi.fn(), gets = vi.fn();
  let locale = "bad", fail = false;
  const { host, head, settingsChanged } = panelHost(async (name, args) => {
    if (name === "settings.get") {
      gets();
      if (fail) throw Error("settings");
      return { settings: { language: locale, saver: false } };
    }
    if (name === "settings.set") sets(args);
    if (name === "statusBar.update") status(args);
    return { workspaces: [], truncated: false };
  });
  vi.useFakeTimers();
  vi.stubEnv("ORCA_USER_DATA_PATH", root);
  try {
    await activate(host);
    expect((await head()).language).toEqual({ status: "invalid" });
    locale = "en";
    settingsChanged("language");
    settingsChanged("saver");
    await vi.advanceTimersByTimeAsync(5000);
    expect(gets).toHaveBeenCalledTimes(2);
    expect(status.mock.lastCall?.[0]).toMatchObject({ tone: "neutral", text: expect.stringContaining("Docked") });
    const writes = status.mock.calls.length;
    settingsChanged("language");
    await vi.advanceTimersByTimeAsync(5000);
    expect(status).toHaveBeenCalledTimes(writes);
    fail = true;
    settingsChanged("language");
    await vi.advanceTimersByTimeAsync(5000);
    expect((await head()).language).toEqual({ status: "error" });
    expect(status).toHaveBeenCalledTimes(writes);
    expect(sets).not.toHaveBeenCalled();
  } finally {
    await deactivate();
    vi.useRealTimers();
    vi.unstubAllEnvs();
    rmSync(root, { recursive: true, force: true });
  }
});

it("명시 재조회는 최신 언어 판을 기다리지만 설정이 늦어도 항해 표지를 돌려준다", async () => {
  const root = mkdtempSync(join(tmpdir(), "wv-worker-language-reload-"));
  let resolveSettings: ((value: unknown) => void) | undefined;
  const pendingSettings = new Promise<unknown>(resolve => { resolveSettings = resolve; });
  let settings: unknown = { settings: { language: "ko", saver: false } };
  const { host, ask, head } = panelHost(async name =>
    name === "settings.get" ? settings : { workspaces: [], truncated: false });
  vi.useFakeTimers();
  vi.stubEnv("ORCA_USER_DATA_PATH", root);
  try {
    await activate(host);
    const first = await head();
    settings = pendingSettings;
    const read = ask({ type: "head", reloadLanguage: true });
    expect((await head()).language).toEqual(first.language);
    await vi.advanceTimersByTimeAsync(4000);
    expect(await read).toEqual({ stamp: first.stamp, language: { status: "error" } });
    const retry = ask({ type: "head", reloadLanguage: true }, "second");
    resolveSettings?.({ settings: { language: "en", saver: false } });
    expect(await retry).toMatchObject({ stamp: first.stamp, language: { status: "ready", locale: "en" } });
  } finally {
    resolveSettings?.({ settings: {} });
    await deactivate();
    vi.useRealTimers();
    vi.unstubAllEnvs();
    rmSync(root, { recursive: true, force: true });
  }
});

it("저장 실패 뒤 외부 변경을 재조회하고 관측이 끊기면 쓰지 않는다", async () => {
  const root = mkdtempSync(join(tmpdir(), "wv-worker-language-conflict-"));
  let locale = "ko", disconnected = false;
  const gets = vi.fn(), sets = vi.fn();
  const { host, events, ask, head, snapshot } = panelHost(async (name, args) => {
    if (name === "settings.get") { gets(); return { settings: { language: locale, saver: false } }; }
    if (name === "settings.set") {
      sets(args);
      locale = "zh-Hans";
      throw Error("settings");
    }
    if (name === "workspace.list" && disconnected) throw Error("observation");
    return { workspaces: [], truncated: false };
  });
  vi.useFakeTimers();
  vi.stubEnv("ORCA_USER_DATA_PATH", root);
  try {
    await activate(host);
    const { stamp, language } = await head();
    if (language.status !== "ready") throw Error("language");
    const q = { type: "language", stamp, revision: language.revision, locale: "en",
      clientId: crypto.randomUUID(), requestId: 1 };
    expect(await ask(q)).toMatchObject({ ok: false, stamp });
    expect((await head()).language).toMatchObject({ status: "ready", locale: "zh-Hans" });
    expect(gets).toHaveBeenCalledTimes(3);
    expect((await snapshot()).online).toBe(true);
    disconnected = true;
    events.get("workspace.changed")!({});
    await vi.advanceTimersByTimeAsync(0);
    const offline = await head();
    expect((await snapshot()).online).toBe(false);
    if (offline.language.status !== "ready") throw Error("language");
    expect(await ask({ ...q, requestId: 2, stamp: offline.stamp, revision: offline.language.revision }))
      .toMatchObject({ ok: false });
    expect(sets).toHaveBeenCalledTimes(1);
  } finally {
    await deactivate();
    vi.useRealTimers();
    vi.unstubAllEnvs();
    rmSync(root, { recursive: true, force: true });
  }
});

it("초기 경계 저장이 실패하면 정상 종료 표지를 다음 유효 저장까지 남긴다", async () => {
  const root = mkdtempSync(join(tmpdir(), "wv-worker-reset-"));
  const dir = join(root, "workwind-voyage");
  const marker = join(dir, "closed");
  const save = join(dir, "voyage.json");
  let block = false;
  const { host, events, snapshot } = panelHost(async (name) => {
    if (name === "workspace.list" && block) {
      rmSync(save, { force: true });
      mkdirSync(save, { recursive: true });
    }
    return name === "settings.get" ? { settings: {} } : { workspaces: [], truncated: false };
  });
  vi.stubEnv("ORCA_USER_DATA_PATH", root);
  try {
    await activate(host);
    await deactivate();
    expect(existsSync(marker)).toBe(true);
    block = true;
    await activate(host);
    expect((await snapshot()).view.problem?.kind).toBe("unsaved");
    expect(existsSync(marker)).toBe(true);
    block = false;
    rmSync(save, { recursive: true });
    events.get("workspace.changed")!({});
    await expect.poll(() => existsSync(marker)).toBe(false);
    expect((await snapshot()).view.problem).toBeNull();
  } finally {
    await deactivate();
    vi.unstubAllEnvs();
    rmSync(root, { recursive: true, force: true });
  }
});
