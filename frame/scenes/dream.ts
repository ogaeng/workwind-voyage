import { DREAMS } from "../../shared/game/rules";
import { seaOf } from "../../shared/game/hints";
import { isWanted } from "../../shared/game/wanted";
import type { DreamId, View } from "../../shared/schema";
import type { Env, Scene } from "../app";
import { lightNow } from "../draw/light";
import { isSaver } from "../draw/screen";
import { blow, drawSea, newWind, type SeaState } from "../draw/sea";
import { lookOf } from "../draw/ship";
import { mountStage } from "../draw/stage";
import { actButton, make, sayBox, syncTitle, titleRow } from "./bits";
import { nameBox, type NameDraft } from "./name";

/** 큰 꿈 고르기. ask: 안개 해역의 항구에 처음 들어온 뒤 저절로 뜬다(그림이 있고 미룰 수 있다), panel: 선장 칸에서 연다. */
export function dreamScene(mode: "ask" | "panel"): (env: Env) => Scene {
  /** 저절로 뜬 화면에서 고르던 것. 창을 좁혔다 넓히면 화면을 새로 만들므로 밖에 둔다. */
  let kept: { captain: number; picked: DreamId | null; name: NameDraft } | null = null;
  return (env: Env): Scene => {
    const el = make("section", "scene"), panel = make("div", "panel"), body = make("div", "body");
    el.dataset.scene = mode === "ask" ? "ask" : "dream";
    panel.append(body);
    let picked: DreamId | null = kept?.picked ?? null, last: View | null = null, online = false, copyRevision = -1;

    // ── 그림: 닻을 내리고 바라보는 바다 ──
    let art: SeaState | null = null, stop = (): void => {};
    if (mode === "ask") {
      const canvas = make("canvas"), wind = newWind();
      el.append(canvas);
      stop = mountStage(canvas, el, panel, "rest", (g, ms) => {
        if (art === null) return;
        blow(wind, true, ms, isSaver());
        drawSea(g, env.art, art, ms, wind);
      });
    }
    el.append(panel);

    const bosun = sayBox(env);
    bosun.el.classList.add("tight");
    // ── 꿈 셋: 누르면 걸음이 펼쳐진다 ──
    const cards = make("div", "dreams");
    cards.setAttribute("role", "group");
    const rows = DREAMS.map((id) => {
      const card = make("div", "item dream"), btn = actButton("", () => { picked = picked === id ? null : id; draw(); }), name = make("b"), now = make("span", "tag"), steps = make("ol"), line = make("span"), last = make("p", "dim");
      card.dataset.dream = id;
      btn.className = "fold";
      btn.removeAttribute("data-act");
      const head = make("span", "who");
      head.append(name, now);
      btn.append(head, line);
      card.append(btn, steps, last);
      cards.append(card);
      return { id, card, btn, name, line, now, steps, last };
    });
    const naming = nameBox(env, () => draw(), kept?.name);
    const note = make("p", "dim"), swap = make("p", "lead");
    const close = (): void => (env.back ?? (() => env.open("log", "captain")))();
    const pick = actButton("pickDream", () => {
      if (picked === null || last === null) return;
      const name = last.captain.name === null ? naming.value() : null;
      if (env.act({ type: "dream", dream: picked, ...(name === null ? {} : { name }) }) && mode === "panel") close();
    });
    pick.className = "act";
    const later = actButton("dreamLater", () => env.act({ type: "dreamLater" }));
    later.className = "act quiet";
    later.hidden = mode === "panel";
    const acts = make("div", "acts");
    acts.append(pick, later);
    const title = mode === "panel" ? titleRow(env, env.copy.T.dream.title) : make("h2");
    body.append(title, bosun.el, cards, naming.el, note, swap, acts);

    function draw(): void {
      if (last === null) return;
      if (mode === "ask") kept = { captain: last.captain.n, picked, name: naming.draft() };
      const { T } = env.copy, D = T.dream;
      const c = last.captain, docked = last.port !== null, fixed = c.me !== null || (c.dream !== null && c.changed);
      if (picked === c.dream) picked = null;
      for (const r of rows) {
        const on = r.id === picked;
        r.btn.setAttribute("aria-expanded", String(on));
        r.card.classList.toggle("on", on);
        r.steps.hidden = r.last.hidden = !on;
        r.now.hidden = c.dream !== r.id;
        r.btn.disabled = c.dream === r.id;
      }
      naming.el.hidden = picked === null || c.name !== null;
      swap.hidden = picked === null || c.dream === null || fixed;
      swap.textContent = c.dream === "fleet" && last.jobs.some((j) => isWanted(j.foe)) ? D.swapHunt() : D.swap; // 수배는 붉은 돛 꿈을 버릴 때만 떨어진다
      note.hidden = docked && !fixed;
      note.textContent = docked ? T.captain.changed : T.captain.atPort;
      pick.disabled = !online || picked === null || !docked || fixed || (c.name === null && naming.bad());
      later.disabled = !online;
    }
    return {
      el,
      update(v, on) {
        if (kept !== null && kept.captain !== v.captain.n) { kept = null; picked = null; naming.reset(); }
        const { T, DREAM_TEXT, LINES } = env.copy, D = T.dream;
        if (copyRevision !== env.copyRevision) {
          copyRevision = env.copyRevision;
          if (mode === "panel") syncTitle(title, env, D.title);
          else title.textContent = D.title;
          cards.setAttribute("aria-label", D.title);
          pick.textContent = D.pick; later.textContent = D.later;
          for (const r of rows) {
            const d = DREAM_TEXT[r.id];
            r.name.textContent = d.name; r.line.textContent = d.line; r.now.textContent = D.now; r.last.textContent = D.last(d.last);
            r.steps.replaceChildren(...d.steps.map((s) => make("li", "", s)));
          }
        }
        last = v;
        online = on;
        art = { share: 0, blowing: true, light: lightNow(v, seaOf(v)), region: seaOf(v), event: null, scene: null, ship: lookOf(v), bond: 1, step: 0 };
        bosun.set("face-bosun", T.port.bosun, LINES.dreamAsk);
        bosun.el.hidden = v.captain.dream !== null;
        naming.update(v, true); // 끊겨도 쓰던 이름과 초점을 지킨다. 정하는 단추만 막힌다
        draw();
      },
      picture: () => art,
      destroy: () => stop(),
    };
  };
}
