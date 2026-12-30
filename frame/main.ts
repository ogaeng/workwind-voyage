import type { ToFrame } from "../shared/frame-protocol";
import { isLanguageToFrame } from "../shared/language-protocol";
import { mountApp } from "./app";
import { createScenes } from "./scenes";

const root = document.getElementById("app");
if (root !== null) {
  const app = mountApp(root, (m) => {
    window.parent.postMessage(m, "*");
  }, createScenes());
  window.addEventListener("message", (e: MessageEvent) => {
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
    // 여기서 걸러 온 것만 온다. ToFrame은 부품 쪽 약속이다.
    const msg = m as ToFrame;
    app.receive(msg);
  });
  window.parent.postMessage({ type: "ready" }, "*");
}
