import { expect, it, vi } from "vitest";
import { createLanguageSession } from "../../client/language";
import { encodeState } from "../../orca/chunks";
import { createPanel } from "../../orca/panel";
import type { Head, Request } from "../../orca/protocol";
import type { Locale } from "../../shared/copy/locale";
import type { LanguageIntent, LanguageToFrame } from "../../shared/frame-protocol";
import { portView } from "../helpers/view";

it("설정만 바뀌면 같은 표지에서 수신하고 상태 조각이나 항해 화면을 다시 받지 않는다", async () => {
  const stamp = { epoch: crypto.randomUUID(), seq: 1 };
  const view = portView();
  let language: Head["language"] = { status: "ready", locale: null, revision: "1" };
  const show = vi.fn(), failure = vi.fn(), settings = vi.fn();
  const request = vi.fn(async (q: Request) => {
    if (q.type === "head") return { stamp, language };
    if (q.type === "state") return encodeState({ stamp, view, online: true, partial: false, saver: null })[0];
    throw Error("request");
  });
  const panel = createPanel(request, show, failure, settings);
  try {
    await panel.refresh();
    language = { status: "ready", locale: "en", revision: "2" };
    await panel.refresh();
    await panel.refresh();
    expect(settings.mock.calls.map(([setting]) => setting)).toEqual([
      { status: "ready", locale: null, revision: "1" }, language,
    ]);
    expect(request.mock.calls.map(([q]) => q.type)).toEqual(["head", "state", "head", "head"]);
    expect(show).toHaveBeenCalledTimes(1);
    expect(failure).not.toHaveBeenCalled();
  } finally {
    panel.stop();
  }
});

it.each(["replacement", "closed"])("늦은 설정 쓰기 응답을 무시한다: %s", async (mode) => {
  const oldStamp = { epoch: crypto.randomUUID(), seq: 3 };
  let head: Head = { stamp: oldStamp, language: { status: "ready", locale: null, revision: "a" } };
  let resolveReply: ((value: unknown) => void) | undefined;
  const reply = new Promise<unknown>(resolve => { resolveReply = resolve; });
  const request = vi.fn(async (q: Request, signal: AbortSignal) => {
    if (q.type === "head") return head;
    if (q.type === "state")
      return encodeState({ stamp: q.stamp, view: portView(), online: true, partial: false, saver: false })[0];
    expect(signal.aborted).toBe(false);
    return reply;
  });
  const settings = vi.fn(), fail = vi.fn();
  const panel = createPanel(request, vi.fn(), fail, settings);
  try {
    await panel.refresh();
    const save = panel.saveLanguage("en", "a");
    const [q, signal] = request.mock.lastCall!;
    if (q.type !== "language") throw Error("request");
    head = { stamp: { epoch: crypto.randomUUID(), seq: 1 }, language: { status: "ready", locale: "ko", revision: "b" } };
    if (mode === "closed") {
      panel.stop();
      expect(signal.aborted).toBe(true);
    } else await panel.refresh();
    resolveReply?.({ ok: true, clientId: q.clientId, requestId: q.requestId, stamp: oldStamp });
    expect(await save).toEqual(mode === "closed" ? { status: "error" } : { status: "error", setting: head.language });
    expect(fail).not.toHaveBeenCalled();
    expect(settings.mock.calls.map(([setting]) => setting)).toEqual([{ status: "ready", locale: null, revision: "a" }]);
  } finally {
    resolveReply?.(null);
    panel.stop();
  }
});

it("오프라인에서 로컬 자료만 적용하고 복귀나 설정 실패가 의도하지 않은 쓰기를 만들지 않는다", async () => {
  const stamp = { epoch: crypto.randomUUID(), seq: 1 };
  const view = portView();
  let online = false;
  let language: Head["language"] = { status: "ready", locale: "ko", revision: "1" };
  const load = vi.fn(async (locale: Locale) => ({ json: JSON.stringify({ locale }) }));
  const request = vi.fn(async (q: Request) => {
    if (q.type === "head") return { stamp, language };
    if (q.type === "state") return encodeState({ stamp, view, online, partial: false, saver: false })[0];
    if (q.type === "language") throw Error("settings");
    throw Error("request");
  });
  const fail = vi.fn();
  const envelopes: LanguageToFrame[] = [];
  const session = createLanguageSession({
    load,
    loadOffline: load,
    post(message) {
      envelopes.push(message);
      if (message.type === "languageData") {
        const { generation, requestId, locale } = message;
        session.receive({ type: "languageResult", generation, requestId, locale, ok: true });
      }
    },
    save: (locale, revision) => panel.saveLanguage(locale, revision),
    reload: () => { void panel.refresh(true); },
  });
  const panel = createPanel(request, snapshot => session.online(snapshot.online), fail, session.settings);
  function intent(action: LanguageIntent) {
    const { generation, requestId } = envelopes.at(-1)!;
    session.receive({ type: "languageIntent", generation, requestId, ...action });
  }
  try {
    session.recommendation("ja_JP", "zh-TW");
    session.ready();
    await panel.refresh();
    expect(session.state()).toMatchObject({ recommended: "ja", applied: "ko", online: false });
    intent({ intent: "open" });
    intent({ intent: "select", locale: "ja" });
    intent({ intent: "temporary" });
    await vi.waitFor(() => expect(session.state().temporary).toBe("ja"));
    expect(load.mock.calls).toEqual([["ko"], ["ja"]]);
    online = true;
    stamp.seq++;
    await panel.refresh();
    expect(session.state()).toMatchObject({ applied: "ja", temporary: "ja", online: true });
    expect(request.mock.calls.filter(([q]) => q.type === "language")).toHaveLength(0);
    intent({ intent: "open" });
    intent({ intent: "saveAgain" });
    await vi.waitFor(() => expect(session.state().issue).toBe("saveFailed"));
    expect(session.state()).toMatchObject({ applied: "ja", temporary: "ja", online: true });
    expect(fail).not.toHaveBeenCalled();
    expect(request.mock.calls.filter(([q]) => q.type === "language").map(([q]) => q)).toEqual([expect.objectContaining({ locale: "ja" })]);
    language = { status: "ready", locale: "zh-Hant", revision: "2" };
    await panel.refresh();
    intent({ intent: "open" });
    intent({ intent: "saveAgain" });
    expect(session.state()).toMatchObject({ applied: "ja", temporary: "ja", issue: "conflict", setting: language });
    expect(request.mock.calls.filter(([q]) => q.type === "language")).toHaveLength(1);
    expect(load.mock.calls).toEqual([["ko"], ["ja"]]);
  } finally {
    panel.stop();
    session.close();
  }
});
