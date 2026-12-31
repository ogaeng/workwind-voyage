// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createLanguageSession } from "../../client/language";
import { mountApp } from "../../frame/app";
import { LOCALES } from "../../shared/copy/locale";
import type { FromFrame, LanguageFromFrame, LanguageState, LanguageToFrame } from "../../shared/frame-protocol";
import { language } from "../../shared/generated/language";
import { locales } from "../../server/generated/locales";
import { portView, seaView } from "../helpers/view";

function setup() {
  const root = document.createElement("div");
  document.body.replaceChildren(root);
  const send = vi.fn();
  const scene = (name: string) => () => {
    const el = document.createElement("section");
    el.dataset.scene = name;
    const action = document.createElement("button");
    el.append(action);
    return { el, update() {}, destroy() {} };
  };
  const app = mountApp(root, send, {
    port: scene("port"), sea: scene("sea"), fight: scene("fight"),
    chart: scene("chart"), log: scene("log"), hold: scene("hold"),
    fog: scene("fog"), far: scene("far"), off: scene("off"),
    ask: scene("ask"), last: scene("last"), dream: scene("dream"), retire: scene("retire"),
  });
  let state: LanguageState = {
    setting: { status: "ready", locale: null, revision: "0" }, recommended: "en", draft: "en",
    applied: null, temporary: null, open: true, pending: null, issue: null, online: true,
  };
  const settings = (requestId: number, next: Partial<LanguageState> = {}, generation = 1) => {
    state = { ...state, ...next };
    app.receive({ type: "languageState", generation, requestId, state });
  };
  const data = (requestId: number, locale: keyof typeof locales, json = locales[locale], generation = 1) =>
    app.receive({ type: "languageData", generation, requestId, locale, json });
  const modal = root.querySelector<HTMLElement>("[data-language-dialog]")!;
  const button = (intent: string) => modal.querySelector<HTMLButtonElement>(`[data-intent=${intent}]`)!;
  const radio = (locale: string) => modal.querySelector<HTMLInputElement>(`input[value=${locale}]`)!;
  const sceneName = () => root.querySelector<HTMLElement>("[data-scene]")?.dataset.scene;
  return { app, root, send, settings, data, modal, button, radio, sceneName };
}

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { document.body.replaceChildren(); vi.useRealTimers(); });

it.each(LOCALES)("설정을 읽은 뒤 추천 언어 %s에 초점을 두고 Tab으로 확정 단추에 이동한다", locale => {
  const { settings, radio, button } = setup();
  settings(1, { setting: { status: "loading" }, open: false });
  settings(2, { setting: { status: "ready", locale: null, revision: "0" }, open: true, recommended: locale, draft: locale });
  expect(document.activeElement).toBe(radio(locale));
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true }));
  expect(document.activeElement).toBe(button("confirm"));
});

it("설정이 늦으면 열지 않고, 일본어를 마지막에 표시해 선택과 확정 의도만 보낸다", () => {
  const { app, send, settings, modal, button, radio, sceneName } = setup();
  app.receive({ type: "state", view: portView(), online: true });
  settings(1, { setting: { status: "loading" }, open: false });
  expect(modal.textContent).toContain(language.en.reading);
  expect(radio("en").closest("[hidden]")).not.toBeNull();
  expect(sceneName()).toBeUndefined();
  document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  expect(send).not.toHaveBeenCalled();

  settings(2, { setting: { status: "ready", locale: null, revision: "0" }, open: true });
  expect([...modal.querySelectorAll<HTMLInputElement>("input[type=radio]")].map(({ value }) => value))
    .toEqual(["ko", "en", "zh-Hans", "zh-Hant", "ja"]);
  for (const locale of LOCALES) {
    expect(radio(locale).closest("label")?.lang).toBe(locale);
    expect(radio(locale).closest("label")?.textContent).toBe(language[locale].self);
  }
  radio("ja").click();
  expect(send).toHaveBeenLastCalledWith({ type: "languageIntent", generation: 1, requestId: 2, intent: "select", locale: "ja" });
  settings(3, { draft: "ja" });
  expect(radio("ja").checked).toBe(true);
  expect(button("confirm").textContent).toBe(language.ja.confirm);
  button("confirm").click();
  expect(send.mock.calls.map(([m]) => m.intent)).toEqual(["select", "confirm"]);
  expect(sceneName()).toBeUndefined();
});

it("이전 번호·세대·다른 코드는 무시하고 깨진 본문은 교체하지 않는다", () => {
  const { app, send, settings, data, sceneName } = setup();
  app.receive({ type: "state", view: portView(), online: true });
  settings(1, { pending: "ko", draft: "ko" });
  settings(2, { pending: "en", draft: "en" });
  data(1, "ko");
  data(2, "ko");
  data(2, "en", locales.en, 0);
  expect(send).not.toHaveBeenCalled();
  data(2, "en", "{");
  expect(send).toHaveBeenLastCalledWith({ type: "languageResult", generation: 1, requestId: 2, locale: "en", ok: false });
  expect(sceneName()).toBeUndefined();
  settings(3, { pending: "en" });
  data(3, "en");
  settings(3, { applied: "en", pending: null, open: false });
  data(3, "en");
  expect(sceneName()).toBe("port");
  expect(send).toHaveBeenCalledTimes(2);
  settings(4, { pending: "ja", draft: "ja", open: true });
  data(4, "ja", locales.en);
  expect(send).toHaveBeenLastCalledWith({ type: "languageResult", generation: 1, requestId: 4, locale: "ja", ok: false });
  expect(document.documentElement.lang).toBe("en");
  expect(sceneName()).toBe("port");
});

it("새 세대의 적용 본문이 먼저 오면 최신 항해 상태만 그린다", () => {
  const { app, send, settings, data, modal, sceneName } = setup();
  settings(1, { applied: "ko", temporary: "ko", open: false, draft: "ko", setting: { status: "invalid" } }, 2);
  data(1, "ko", locales.ko, 2);
  expect(send).toHaveBeenLastCalledWith({ type: "languageResult", generation: 2, requestId: 1, locale: "ko", ok: true });
  expect(sceneName()).toBeUndefined();
  expect(modal.closest("[hidden]")).toBeNull();
  app.receive({ type: "state", view: seaView(), online: true });
  expect(modal.closest("[hidden]")).not.toBeNull();
  expect(sceneName()).toBe("sea");
  settings(20, { pending: "en" }, 1);
  data(20, "en", locales.en, 1);
  expect(send).toHaveBeenCalledTimes(1);
  expect(document.documentElement.lang).toBe("ko");
});

it("복구 의도를 구분하고 충돌하면 현재 저장값을 보여 준 뒤 다시 묻는다", () => {
  const { settings, send, button, modal } = setup();
  settings(1, { setting: { status: "invalid" } });
  expect(modal.textContent).toContain(language.en.invalid);
  expect(button("confirm").hidden).toBe(true);
  button("retryRead").click();
  button("temporary").click();
  settings(2, { setting: { status: "ready", locale: "ko", revision: "a" }, issue: "loadFailed" });
  button("retryLoad").click();
  settings(3, { issue: "saveFailed", applied: "en", temporary: "en" });
  expect(modal.textContent).toContain(language.en.saveFailed);
  button("saveAgain").click();
  settings(4, { issue: "conflict" });
  expect(modal.textContent).toContain(language.en.saved.replace("{language}", language.ko.self));
  expect(button("saveAgain").hidden).toBe(true);
  expect(button("confirm").hidden).toBe(true);
  button("overwrite").click();
  settings(5, { issue: "conflict" });
  button("restore").click();
  expect(send.mock.calls.map(([m]) => m.intent)).toEqual(["retryRead", "temporary", "retryLoad", "saveAgain", "overwrite", "restore"]);
});

it("호스트가 명시적으로 지원할 때만 온라인에서 잘못된 설정을 덮어쓸 수 있다", () => {
  const { settings, send, button } = setup();
  settings(1, { setting: { status: "invalid" } });
  expect(button("overwrite").hidden).toBe(true);
  settings(3, { canRepair: true, online: false });
  expect(button("overwrite").hidden).toBe(true);
  settings(4, { online: true, setting: { status: "error" } });
  expect(button("overwrite").hidden).toBe(true);
  settings(5, { setting: { status: "ready", locale: null, revision: "a" } });
  expect(button("overwrite").hidden).toBe(true);
  settings(6, { setting: { status: "invalid" }, pending: "en" });
  expect(button("overwrite").disabled).toBe(true);
  button("overwrite").click();
  expect(send).not.toHaveBeenCalled();

  settings(7, { pending: null });
  expect(button("overwrite").hidden).toBe(false);
  expect(button("overwrite").textContent).toBe(language.en.overwrite);
  expect(button("retryRead").hidden).toBe(false);
  expect(button("temporary").hidden).toBe(false);
  expect(button("confirm").hidden).toBe(true);
  expect(send).not.toHaveBeenCalled();
  button("overwrite").click();
  expect(send).toHaveBeenCalledExactlyOnceWith({ type: "languageIntent", generation: 1, requestId: 7, intent: "overwrite" });
});

it("라디오를 빠르게 두 번 바꾸고 확정해도 마지막 선택의 요청 번호만 확정한다", () => {
  const { settings, send, button, radio } = setup();
  settings(1);
  radio("en").click();
  expect(send).toHaveBeenLastCalledWith({ type: "languageIntent", generation: 1, requestId: 1, intent: "select", locale: "en" });
  settings(2);
  send.mockClear();
  radio("ko").click();
  radio("zh-Hans").click();
  expect(button("confirm").lang).toBe("zh-Hans");
  expect(button("cancel").textContent).toBe(language.en.cancel);
  button("confirm").click();
  expect(send.mock.calls.map(([m]) => [m.intent, m.locale, m.requestId])).toEqual([["select", "ko", 2]]);
  settings(3, { draft: "ko" });
  settings(4, { draft: "zh-Hans" });
  expect(send.mock.calls.map(([m]) => [m.intent, m.locale, m.requestId])).toEqual([
    ["select", "ko", 2], ["select", "zh-Hans", 3], ["confirm", undefined, 4],
  ]);
});

it.each([
  { setting: { status: "error" } },
  { setting: { status: "invalid" } },
  { setting: { status: "ready", locale: null, revision: "a" } },
  { setting: { status: "ready", locale: "en", revision: "b" }, issue: "loadFailed" },
] satisfies Partial<LanguageState>[])("처음 선택이나 복구를 취소한 뒤에도 설정을 다시 열 수 있다 ($setting.status)", next => {
  const { settings, send, button, radio, sceneName } = setup();
  settings(1, next);
  radio("en").dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
  expect(send).toHaveBeenLastCalledWith({ type: "languageIntent", generation: 1, requestId: 1, intent: "cancel" });
  settings(2, { open: false, issue: null });
  expect(radio("en").closest("[hidden]")).not.toBeNull();
  expect(button("open").hidden).toBe(false);
  button("open").click();
  expect(send).toHaveBeenLastCalledWith({ type: "languageIntent", generation: 1, requestId: 2, intent: "open" });
  expect(sceneName()).toBeUndefined();
});

it("취소 의도를 보낸 뒤 옛 응답이 오면 화면과 저장에 반영할 응답을 보내지 않는다", () => {
  const { app, settings, data, button, sceneName, send } = setup();
  app.receive({ type: "state", view: seaView(), online: true });
  settings(1, { pending: "en" });
  button("cancel").click();
  data(1, "en");
  expect(sceneName()).toBeUndefined();
  expect(send.mock.calls.map(([m]) => m.type)).toEqual(["languageIntent"]);
});

it.each(["Escape", "cancel", "select"] as const)("확정 직후 호스트의 새 번호보다 먼저 받은 %s를 잃지 않는다", async (change) => {
  const { app, send, radio, button, sceneName } = setup();
  const hostMessages: LanguageToFrame[] = [], frameMessages: LanguageFromFrame[] = [];
  const save = vi.fn(async () => ({ status: "error" as const }));
  const host = createLanguageSession({ post: m => { hostMessages.push(m); }, load: async locale => ({ json: locales[locale] }), save, reload() {} });
  send.mockImplementation((m: FromFrame) => { if (m.type === "languageIntent" || m.type === "languageResult") frameMessages.push(m); });
  host.online(true);
  host.settings({ status: "ready", locale: null, revision: "1" });
  host.ready();
  app.receive({ type: "state", view: portView(), online: true });
  app.receive(hostMessages.shift()!);

  button("confirm").click();
  const confirm = frameMessages.shift()!;
  host.receive(confirm);
  if (change === "Escape") document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
  else if (change === "cancel") button("cancel").click();
  else radio("ko").click();
  expect(frameMessages).toEqual([]);
  await Promise.resolve();

  const pending = hostMessages.shift()!;
  expect(pending).toMatchObject({ type: "languageState", requestId: confirm.requestId + 1, state: { pending: "en" } });
  app.receive(pending);
  const next = frameMessages.shift()!;
  expect(next).toMatchObject({ type: "languageIntent", requestId: pending.requestId, intent: change === "select" ? "select" : "cancel" });
  for (const message of hostMessages.splice(0)) app.receive(message);
  expect(frameMessages).toEqual([]);
  host.receive(next);
  app.receive(hostMessages.shift()!);
  expect(host.state()).toMatchObject({ applied: null, pending: null, ...(change === "select" ? { draft: "ko", open: true } : { open: false }) });
  expect(sceneName()).toBeUndefined();
  expect(save).not.toHaveBeenCalled();
});

it("동기 호스트가 검사 결과에 바로 응답해도 승인된 본문으로 시작한다", async () => {
  const { app, send, sceneName } = setup();
  const host = createLanguageSession({
    post: app.receive, load: async locale => ({ json: locales[locale] }),
    save: async () => ({ status: "error" }), reload() {},
  });
  send.mockImplementation((m: FromFrame) => {
    if (m.type === "languageResult") {
      expect(sceneName()).toBeUndefined();
      host.receive(m);
    }
  });
  app.receive({ type: "state", view: portView(), online: true });
  host.online(true);
  host.settings({ status: "ready", locale: "ko", revision: "1" });
  host.ready();
  await Promise.resolve();
  expect(sceneName()).toBe("port");
  expect(document.documentElement.lang).toBe("ko");
});

it("프레임 진입점은 다른 창과 잘못된 언어 봉투를 거부하고 모바일의 빈 출처는 받는다", async () => {
  const root = document.createElement("div");
  root.id = "app";
  document.body.replaceChildren(root);
  const post = vi.spyOn(window.parent, "postMessage").mockImplementation(() => {});
  try {
    // The entry point starts on import and must see the attached root and parent transport.
    await import("../../frame/main");
    expect(post).toHaveBeenCalledWith({ type: "ready" }, "*");
    const state: LanguageState = {
      setting: { status: "ready", locale: null, revision: "r" }, recommended: "en", draft: "en", applied: null,
      temporary: null, open: true, pending: null, issue: null, online: true,
    };
    const valid = { type: "languageState", generation: 1, requestId: 1, state };
    const deliver = (data: unknown, source: MessageEventSource | null) => window.dispatchEvent(new MessageEvent("message", { data, source }));
    const confirm = root.querySelector<HTMLButtonElement>("[data-intent=confirm]")!;
    const { port1, port2 } = new MessageChannel();
    deliver(valid, port1);
    port1.close();
    port2.close();
    deliver({ ...valid, state: { ...state, draft: "fr" } }, window.parent);
    deliver({ ...valid, requestId: 0 }, null);
    expect(confirm.hidden).toBe(true);
    window.dispatchEvent(Object.assign(new Event("pagehide"), { persisted: true }));
    window.dispatchEvent(new Event("pageshow"));
    deliver(valid, null);
    expect(confirm.hidden).toBe(false);
    confirm.click();
    expect(post).toHaveBeenLastCalledWith({ type: "languageIntent", generation: 1, requestId: 1, intent: "confirm" }, "*");
    window.dispatchEvent(Object.assign(new Event("pagehide"), { persisted: false }));
    post.mockClear();
    deliver({ ...valid, requestId: 2, state: { ...state, pending: "en" } }, null);
    deliver({ type: "languageData", generation: 1, requestId: 2, locale: "en", json: locales.en }, null);
    expect(post).not.toHaveBeenCalled();
    expect(root.querySelector("[data-language-dialog]")).toBeNull();
  } finally {
    post.mockRestore();
  }
});
