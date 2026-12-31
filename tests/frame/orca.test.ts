// @vitest-environment happy-dom
import { it, expect, vi } from "vitest";
import { mountApp } from "../../frame/app";
import { createCopy } from "../../frame/copy";
import { createScenes } from "../../frame/scenes";
import { encodeState } from "../../orca/chunks";
import type { Request } from "../../orca/protocol";
import { readBundle } from "../../shared/copy/bundle";
import { LOCALES, type Locale } from "../../shared/copy/locale";
import type { LanguageState } from "../../shared/frame-protocol";
import { language } from "../../shared/generated/language";
import { locales } from "../../server/generated/locales";
import { portView } from "../helpers/view";
import { testCopy } from "./copy";
it("응답 대기는 이동 단추 없이, 끝 소식은 확인만", () => {
  vi.useFakeTimers();
  const root = document.createElement("div");
  document.body.append(root);
  const send = vi.fn();
  const copy = testCopy();
  const app = mountApp(root, send, createScenes(), { localNotices: true, initialCopy: copy });
  const agentId = "123456-private";
  const show = (kind: "asking" | "done") =>
    app.receive({ type: "state", online: true, view: portView({ notices: [{ kind, title: "private title", agentId }] }) });
  try {
    show("asking");
    const b = root.querySelector<HTMLButtonElement>("[data-act=goto]")!;
    const { notice } = copy.T, anonymous = notice.anonymous(agentId.slice(0, 6));
    const line = root.querySelector("footer span")!;
    expect(line.textContent).toBe(notice.waiting(anonymous, 0));
    expect(b.hidden).toBe(true);
    show("done");
    expect(line.textContent).toBe(notice.done(anonymous, 0));
    expect(b.textContent).toBe(notice.confirm);
    expect(b.hidden).toBe(false);
    b.click();
    expect(send).toHaveBeenCalledWith({ type: "goto", agentId });
  } finally {
    root.remove();
    vi.useRealTimers();
  }
});
it("항해를 열지 못했다는 안내는 상태가 오기 전과 연결 실패 후에도 현재 본문을 쓴다", () => {
  vi.useFakeTimers();
  const root = document.createElement("div");
  document.body.replaceChildren(root);
  const policy = { localNotices: true, unavailable: true };
  const app = mountApp(root, () => {}, createScenes(), policy);
  const state: LanguageState = {
    setting: { status: "error" }, recommended: "ko", draft: "ko", applied: null, temporary: null,
    open: true, pending: "ko", issue: null, online: false,
  };
  const ko = testCopy(), notice = () => root.querySelector<HTMLElement>("[data-problem]")!;
  try {
    app.receive({ type: "languageState", generation: 1, requestId: 1, state });
    app.receive({ type: "languageData", generation: 1, requestId: 1, locale: "ko", json: locales.ko });
    app.receive({ type: "languageState", generation: 1, requestId: 1, state: { ...state, applied: "ko", pending: null } });
    expect(root.querySelector("[data-language-dialog] [role=status]")?.textContent).toBe(ko.T.notice.unavailable);
    policy.unavailable = false;
    app.receive({ type: "state", online: true, view: portView() });
    expect(notice().hidden).toBe(true);
    policy.unavailable = true;
    app.render();
    expect(notice().textContent).toBe(ko.T.notice.unavailable);
    app.receive({ type: "languageState", generation: 1, requestId: 2, state: { ...state, pending: "en", applied: "ko" } });
    app.receive({ type: "languageData", generation: 1, requestId: 2, locale: "en", json: locales.en });
    app.receive({ type: "languageState", generation: 1, requestId: 2, state: { ...state, applied: "en", pending: null } });
    expect(notice().textContent).toBe(createCopy(readBundle(locales.en, "en")).T.notice.unavailable);
  } finally {
    root.remove();
    vi.useRealTimers();
  }
});
const isolated = "orca-plugin-frame://local.workwind-voyage/panel.html";
it.each<[string, Locale | null]>([
  ["about:srcdoc", null], [isolated, null], ...LOCALES.map((locale): [string, Locale] => [isolated, locale]),
])(
  "Orca 패널 시작: %s, 저장 언어 %s", async (href, saved) => {
    vi.resetModules();
    const root = document.createElement("div");
    root.id = "app";
    document.body.replaceChildren(root);
    const previousLang = document.documentElement.lang;
    const stamp = { epoch: crypto.randomUUID(), seq: 1 };
    let stored = saved;
    const request = vi.fn(async (_name: string, q: Request) => {
      if (q.type === "head") return { stamp, language: { status: "ready", locale: stored, revision: stored === saved ? "1" : "2" } };
      if (q.type === "state")
        return encodeState({ stamp, view: portView(), online: true, partial: false, saver: false })[0];
      if (q.type === "language") {
        stored = q.locale;
        return { ok: true, stamp, clientId: q.clientId, requestId: q.requestId };
      }
      throw Error("request");
    });
    const expectedLocale = saved ?? "ja", path = `locales/${expectedLocale}.json`;
    const fetchFile = vi.fn(async (file: string) => ({ ok: file === path, text: async () => locales[expectedLocale] }));
    const bodyReads = () => fetchFile.mock.calls.map(([file]) => file).filter(file => file.startsWith("locales/"));
    let theme: (() => void) | undefined;
    const disposeTheme = vi.fn(), disposeChanges = vi.fn();
    const bridge = {
      locale: saved === "ja" ? "en-US" : href === isolated ? "ja_JP" : "",
      on: vi.fn((_name: string, listen: () => void) => {
        theme = listen;
        return { dispose: disposeTheme };
      }),
      plugin: { request, on: vi.fn(() => ({ dispose: disposeChanges })) },
    };
    const device = vi.spyOn(navigator, "language", "get").mockReturnValue("ko-KR");
    vi.stubGlobal("location", { href });
    vi.stubGlobal("orca", bridge);
    vi.stubGlobal("fetch", fetchFile);
    try {
      // 실제 진입점이 시작할 때의 문서 주소와 Orca 브리지를 시험한다.
      await import("../../frame/orca");
      if (href === "about:srcdoc") {
        const notice = root.querySelector<HTMLElement>("[role=alert]");
        expect(notice?.textContent).toBe(language.ko.orcaIsolation);
        expect(notice?.lang).toBe("ko");
        bridge.locale = "ja-JP";
        theme?.();
        expect(notice?.textContent).toBe(language.ja.orcaIsolation);
        expect(notice?.lang).toBe("ja");
        expect(document.documentElement.lang).toBe("ja");
        window.dispatchEvent(new Event("pageshow"));
        expect(request).not.toHaveBeenCalled();
        expect(bridge.plugin.on).not.toHaveBeenCalled();
        expect(fetchFile).not.toHaveBeenCalled();
        expect(root.querySelector("button")).toBeNull();
      } else if (saved === null) {
        const radio = root.querySelector<HTMLInputElement>('[data-language-dialog] input[value="ja"]')!;
        const confirm = root.querySelector<HTMLButtonElement>('[data-intent="confirm"]')!;
        await vi.waitFor(() => {
          expect(radio.closest("[hidden]")).toBeNull();
          expect(radio.checked).toBe(true);
        });
        expect(radio.closest("label")?.textContent).toBe(language.ja.self);
        expect(confirm.textContent).toBe(language.ja.confirm);
        expect(bodyReads()).toEqual([]);
        expect(request.mock.calls.map(([, q]) => q.type)).toEqual(["head", "state"]);
        confirm.click();
        await vi.waitFor(() => {
          expect(document.documentElement.lang).toBe("ja");
          expect(radio.closest("[hidden]")).not.toBeNull();
        });
        expect(bodyReads()).toEqual([path]);
        expect(request.mock.calls.map(([, q]) => q.type)).toEqual(["head", "state", "language", "head"]);
        expect(stored).toBe("ja");
      } else {
        await vi.waitFor(() => expect(bodyReads()).toEqual([path]));
        await vi.waitFor(() => expect(document.documentElement.lang).toBe(saved));
        expect(root.textContent).not.toContain(language[saved].orcaIsolation);
        expect(request.mock.calls.map(([, q]) => q.type)).toEqual(["head", "state"]);
      }
      window.dispatchEvent(Object.assign(new Event("pagehide"), { persisted: true }));
      expect(disposeTheme).not.toHaveBeenCalled();
      expect(disposeChanges).not.toHaveBeenCalled();
      request.mockClear();
      window.dispatchEvent(new Event("pageshow"));
      if (href === isolated) {
        await vi.waitFor(() => expect(request.mock.calls.map(([, q]) => q.type)).toEqual(["head"]));
        expect(root.querySelector(".stage")).not.toBeNull();
      }
      window.dispatchEvent(Object.assign(new Event("pagehide"), { persisted: false }));
      expect(disposeChanges).toHaveBeenCalledTimes(href === isolated ? 1 : 0);
      expect(root.querySelector(".stage")).toBeNull();
      request.mockClear();
      window.dispatchEvent(new Event("pageshow"));
      await Promise.resolve();
      expect(request).not.toHaveBeenCalled();
    } finally {
      window.dispatchEvent(new Event("pagehide"));
      document.documentElement.lang = previousLang;
      root.remove();
      device.mockRestore();
      vi.unstubAllGlobals();
    }
    expect(disposeTheme).toHaveBeenCalledOnce();
  },
);
