import type { ToFrame } from "../shared/frame-protocol";
import { isLanguageToFrame } from "../shared/language-protocol";
import { mountApp } from "./app";
import { createScenes } from "./scenes";

const root = document.getElementById("app");
if (root !== null) {
  const app = mountApp(root, (m) => {
    window.parent.postMessage(m, "*");
  }, createScenes());
  function message(e: MessageEvent): void {
    // 휴대폰의 웹뷰는 보낸 창(source)을 비워 보낼 수 있다.
    if (e.source !== null && e.source !== window.parent) return;
    // zod를 묶음에 넣지 않는다. 종류와 자리만 보고 넘긴다.
    const m: unknown = e.data;
    if (m === null || typeof m !== "object" || !("type" in m)) return;
    const type: unknown = m.type;
    if (type === "languageState" || type === "languageData") {
      if (isLanguageToFrame(m)) app.receive(m);
      return;
    }
    if (type !== "state" && type !== "art" && type !== "prefs") return;
    // 실행 번호가 없는 Paseo 상태는 받지 않는다.
    if (type === "state" && !("epoch" in m && typeof m.epoch === "string")) return;
    // 여기서 걸러 온 것만 온다. ToFrame은 부품 쪽 약속이다.
    const msg = m as ToFrame;
    app.receive(msg);
  }
  // 임시 이탈(bfcache)에서는 아무것도 버리지 않는다. 최종 pagehide에서만 구독을 해제하고 정리한다.
  function leave(e: PageTransitionEvent): void {
    if (e.persisted) return;
    window.removeEventListener("message", message);
    window.removeEventListener("pagehide", leave);
    app.destroy();
  }
  window.addEventListener("message", message);
  window.addEventListener("pagehide", leave);
  window.parent.postMessage({ type: "ready" }, "*");
}
