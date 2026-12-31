import { createFrameLink } from "../client/frame-link";
import { createLanguageSession } from "../client/language";
import { recommend, type Locale } from "../shared/copy/locale";
import { language as languageCopy } from "../shared/generated/language";
import { createPanel } from "../orca/panel";
import { stampSchema } from "../orca/protocol";
import { mountApp } from "./app";
import { createScenes } from "./scenes";

type Bridge = {
  request(name: string, input: unknown, options: { timeoutMs: number; signal: AbortSignal }): Promise<unknown>;
  on(name: string, listen: (data: unknown) => void): { dispose(): void };
};
type Orca = { readonly plugin: Bridge; readonly locale: string; on: Bridge["on"] };

declare global {
  interface Window {
    readonly orca?: Orca;
  }
}

function showIsolationNotice(root: HTMLElement, orca: Orca) {
  const notice = document.createElement("p");
  notice.className = "problem";
  notice.setAttribute("role", "alert");
  function show() {
    const locale = recommend(orca.locale, navigator.language);
    if (notice.lang === locale) return;
    document.documentElement.lang = notice.lang = locale;
    notice.textContent = languageCopy[locale].orcaIsolation;
  }
  show();
  root.replaceChildren(notice);
  // 첫 테마 통지와 함께 Orca의 앱 언어가 기기 언어보다 늦게 올 수 있다.
  const theme = orca.on("theme", show);
  // 임시 이탈(bfcache)에서는 테마 구독을 유지한다. 최종 pagehide에서만 해제한다.
  function leave(e: PageTransitionEvent): void {
    if (e.persisted) return;
    window.removeEventListener("pagehide", leave);
    theme.dispose();
  }
  window.addEventListener("pagehide", leave);
}

function startGame(root: HTMLElement, orca: Orca) {
  const bridge = orca.plugin;
  const policy = { localNotices: true, partial: false, prefsFailed: false, unavailable: false };
  const app = mountApp(root, message => {
    if (message.type === "prefs") panel.choose(message.saver);
    if (message.type === "goto") void panel.change(message);
    if (message.type === "action") void panel.change(message).finally(app.unlock);
    if (message.type === "languageIntent" || message.type === "languageResult") language.receive(message);
  }, createScenes(), policy);
  const link = createFrameLink(async pack => {
    const response = await fetch(`art/${pack}.json`);
    if (!response.ok) throw Error("art");
    return { json: await response.text() };
  }, app.receive);
  let seq = 0;
  let connected = false;
  const files: Record<Locale, string> = {
    ko: "locales/ko.json",
    en: "locales/en.json",
    "zh-Hans": "locales/zh-Hans.json",
    "zh-Hant": "locales/zh-Hant.json",
    ja: "locales/ja.json",
  };
  const fileLife = new AbortController();
  async function load(locale: Locale) {
    const response = await fetch(files[locale], { signal: fileLife.signal });
    if (!response.ok) throw Error("language");
    return { json: await response.text() };
  }
  const language = createLanguageSession({
    load,
    loadOffline: load,
    post: app.receive,
    save: (locale, revision) => panel.saveLanguage(locale, revision),
    reload: () => { void panel.refresh(true); },
  });
  function recommendLanguage() {
    language.recommendation(orca.locale, navigator.language);
  }
  const panel = createPanel((q, signal) => bridge.request("voyage", q, {
    timeoutMs: q.type === "act" ? 30000 : 5000, signal,
  }), s => {
    policy.unavailable = false;
    policy.partial = s.partial;
    if (!connected) {
      connected = true;
      recommendLanguage();
    }
    language.online(s.online);
    link.sync({ ...s, readyCount: 1, seq: ++seq });
  }, reason => {
    if (reason === "offline") {
      language.online(false);
      policy.unavailable = true;
    } else policy.prefsFailed = reason === "prefs";
    app.render();
  }, language.settings);
  const theme = orca.on("theme", recommendLanguage);
  const sub = bridge.on("voyage.changed", raw => { if (stampSchema.safeParse(raw).success) void panel.refresh(); });
  recommendLanguage();
  language.ready();
  void panel.refresh();
  function resume(): void { void panel.refresh(); }
  // 임시 이탈(bfcache)에서는 아무것도 버리지 않는다. 최종 pagehide에서만 구독을 해제하고 정리한다.
  function leave(e: PageTransitionEvent): void {
    if (e.persisted) return;
    window.removeEventListener("pageshow", resume);
    window.removeEventListener("pagehide", leave);
    panel.stop();
    language.close();
    fileLife.abort();
    sub.dispose();
    theme.dispose();
    app.destroy();
  }
  window.addEventListener("pageshow", resume);
  window.addEventListener("pagehide", leave);
}

const orca = window.orca;
const root = document.getElementById("app");
if (orca && root) {
  // Orca의 비격리 패널은 srcdoc의 connect-src 'none'에서 설치 파일을 읽지 못한다.
  if (location.href === "about:srcdoc") showIsolationNotice(root, orca);
  else startGame(root, orca);
}
