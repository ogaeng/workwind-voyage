import type { LanguageToFrame, ToFrame } from "../shared/frame-protocol";
import { packsFor } from "../shared/game/view";
import type { Pack, View } from "../shared/schema";
import { createPacks } from "./packs";

type Snapshot = { readyCount: number; view: View | null; seq: number; epoch?: string | null; online: boolean; saver: boolean | null };

/** 창마다 하나. 새로 열린 프레임은 상태와 그림을 다시 받되 그림 요청은 공유한다. */
export function createFrameLink(call: (pack: Pack) => Promise<{ json: string }>, post: (message: ToFrame) => void) {
  const packs = createPacks(call, (json) => post({ type: "art", json }));
  // 이 프레임에서 한 번 청한 묶음은 목록에서 빠졌다 돌아와도 실패한 경우에만 다시 부른다.
  const requested = new Set<Pack>();
  let ready = 0, seq = -1;
  let attached = false;
  let online = false, saver: boolean | null = null;
  const basic: readonly Pack[] = ["near"];

  function sync(next: Snapshot): void {
    const { view } = next;
    const opened = next.readyCount !== ready;
    const updated = next.seq !== seq || next.online !== online;
    if (!opened && !updated && next.saver === saver) return;

    if (opened) {
      attached = next.readyCount > 0;
      requested.clear();
      if (view) post({ type: "state", view, online: next.online, ...(next.epoch ? { epoch: next.epoch } : {}) });
    }
    if (next.readyCount > 0 && (opened || updated)) {
      for (const pack of view ? packsFor(view) : basic) {
        if (!requested.has(pack)) {
          requested.add(pack);
          packs.send(pack);
        } else if (next.online) packs.retry(pack);
      }
    }
    if (updated && !opened && view) post({ type: "state", view, online: next.online, ...(next.epoch ? { epoch: next.epoch } : {}) });
    if (next.readyCount > 0 && next.saver !== null && (opened || saver !== next.saver)) {
      post({ type: "prefs", saver: next.saver });
    }
    ready = next.readyCount;
    seq = next.seq;
    online = next.online;
    saver = next.saver;
  }
  return {
    sync,
    isReady: () => attached,
    detachFrame() { attached = false; },
    postLanguage(message: LanguageToFrame) {
      if (attached) post(message);
    },
  };
}
