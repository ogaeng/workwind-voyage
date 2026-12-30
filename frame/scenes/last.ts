import { seaOf } from "../../shared/game/hints";
import type { View } from "../../shared/schema";
import type { Env, Scene } from "../app";
import { lightNow } from "../draw/light";
import { isSaver } from "../draw/screen";
import { blow, drawSea, newWind, type SeaState } from "../draw/sea";
import { lookOf } from "../draw/ship";
import { mountStage } from "../draw/stage";
import { LAST_ISLE } from "../../shared/game/names";
import { actButton, make, sayBox, topBar } from "./bits";
import { namingBox } from "./naming";

/** 마지막 항해의 장면이 그 바다의 화면을 덮을 때인가. 전투는 전투 화면이 맡는다. */
export const inLast = (v: View): boolean => v.sea?.last !== undefined && v.sea.fight === null && (v.sea.last.scene === "open" || v.sea.last.scene === "name" || v.sea.last.scene === "result");

/** 마지막 장면: 그림 한 장과 글. 상단과 약속은 셋 가운데 고르고, 붉은 돛은 맞서기뿐이다. */
export function lastScene(): (env: Env) => Scene {
  return (env: Env): Scene => {
    const el = make("section", "scene"), canvas = make("canvas"), hud = topBar([]), panel = make("div", "panel"), body = make("div", "body");
    el.dataset.scene = "last";
    panel.append(body);
    el.append(canvas, hud.el, panel);
    const wind = newWind();
    let art: SeaState | null = null;
    const stop = mountStage(canvas, el, panel, "rest", (g, ms) => {
      if (art === null) return;
      blow(wind, true, ms, isSaver());
      drawSea(g, env.art, art, ms, wind);
    });
    const title = make("h2"), bosun = sayBox(env), acts = make("div", "acts"), isle = namingBox(env, { ask: () => env.copy.T.naming.askLast });
    body.append(title, bosun.el, isle.el, acts);
    let naming = false;
    const enter = actButton("enter", () => {
      if (!naming) { env.act({ type: "enter" }); return; }
      const lastName = isle.first();
      if (lastName !== undefined) env.act({ type: "enter", lastName });
    });
    enter.className = "act quiet";
    const next = actButton("lastSeen", () => env.act({ type: "lastSeen" }));
    next.className = "act";
    let sig = "", choices: HTMLButtonElement[] = [], copyRevision = -1;

    return {
      el,
      update(v, online) {
        const s = v.sea, last = s?.last;
        if (s === null || last === undefined) return;
        const { T, cat, DREAM_TEXT, LINES } = env.copy;
        const translated = copyRevision !== env.copyRevision, ev = s.events[0], eventIndex = ev?.index ?? 0;
        const text = cat.events.find((e) => e.id === `last-${last.dream}`), open = last.scene === "open";
        naming = last.scene === "name";
        hud.title(T.last.title);
        title.textContent = DREAM_TEXT[last.dream].last;
        const out = ev?.choice == null ? undefined : text?.choices[ev.choice]?.outcomes[0];
        bosun.set("face-bosun", T.port.bosun, open ? (text?.text ?? "") : last.dream === "chart" && !naming ? LINES.namedLast : (out?.text ?? LINES.fleetWon));
        isle.update(v, last.dream === "chart" && !open ? LAST_ISLE : null, online);
        // 고르는 것이 그대로인 동안 단추를 지킨다. 초점이 사라지지 않는다.
        const now = `${last.dream}|${last.scene}|${eventIndex}`;
        const changed = now !== sig, held = changed && acts.contains(document.activeElement);
        if (changed) {
          sig = now;
          choices = !open ? [] : (text?.choices ?? []).map((_, i) => {
            const b = make("button", "act");
            b.dataset.choice = String(i);
            b.addEventListener("click", () => env.act({ type: "choose", event: eventIndex, choice: i }));
            return b;
          });
          acts.replaceChildren(...choices, ...(open || naming ? [] : [next]));
        }
        if ((changed || translated) && text !== undefined) {
          for (const [i, b] of choices.entries()) b.textContent = text.choices[i].label;
        }
        if (translated) { copyRevision = env.copyRevision; enter.textContent = T.last.enter; next.textContent = T.last.next; }
        // 붉은 돛은 맞서야만 끝나므로 입항하기가 없다. 고르던 단추는 그대로 두고 뒤에 붙인다.
        // 이름을 적기 전에는 '계속' 대신 입항하기가 다음으로 넘긴다.
        if ((open || naming) && s.arrived && last.dream !== "fleet") { if (enter.parentElement !== acts) acts.append(enter); } else enter.remove();
        if (held) acts.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
        for (const b of [...choices, next]) b.disabled = !online;
        enter.disabled = !online || (naming && isle.first() === undefined);
        const foe = open && last.dream === "fleet"; // 기함은 바다에서 마주 온다
        art = { share: 0.5, blowing: true, light: lightNow(v, seaOf(v)), region: seaOf(v), event: foe ? { id: "last-fleet", kind: "ship" } : null, scene: foe ? null : `last-${last.dream}`, ship: lookOf(v), bond: 1, step: 0 };
      },
      picture: () => art,
      destroy: stop,
    };
  };
}
