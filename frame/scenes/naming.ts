import { namesFor } from "../../shared/copy/place";
import { okName } from "../../shared/game/name";
import { cleanPlaceName, placeNameIssue, takenNames } from "../../shared/game/names";
import type { View } from "../../shared/schema";
import type { Env } from "../app";
import { actButton, make } from "./bits";
import { fitWriteLabel } from "./name";

/** 한 번에 보이는 이름 후보의 수. */
const SHOWN = 3;
/** 보낸 이름의 답을 기다리는 시간. 넘으면 적지 못한 것으로 친다. */
const WAIT_MS = 3000;

/** 이 선장이 그곳에 적은 이름. */
export const nameHere = (v: View, at: string): string | undefined => v.captain.names.find((x) => x.id === at)?.name;

/** 이름을 쓰는 중인가: 보이는 쓰는 칸에 초점이나 글이 있다. */
export const writingIn = (el: HTMLElement): boolean => [...el.querySelectorAll<HTMLInputElement>("[data-nameplace] input")].some((i) => i.closest("[hidden]") === null && (i.value !== "" || i === document.activeElement));
/** 보이고 누를 수 있는 첫 단추. */
export const firstButton = (el: HTMLElement): HTMLElement | undefined => [...el.querySelectorAll<HTMLElement>("button:not(:disabled)")].find((b) => b.closest("[hidden]") === null);

/**
 * 찾은 곳에 이름 짓기: 후보 셋에서 고르거나 직접 쓴다. 물려받은 이름은 그대로 둘 수 있고, 적은 이름은 고칠 수 있다.
 * plain이면 적은 이름을 다시 말하지 않는다(곁에 이미 보이는 곳). later가 있으면 [나중에 짓기]도 보이고, 누르거나 다 적으면 later를 부른다.
 */
export function namingBox(env: Env, o: { ask?: () => string; plain?: boolean; later?: () => void } = {}) {
  const el = make("div", "naming place"), head = make("h3"), done = make("p"), note = make("p", "dim"), warn = make("p", "dim warn");
  el.dataset.nameplace = "";
  warn.setAttribute("role", "alert");
  let at: string | null = null, last: View | null = null, on = false, from = 0, fixing = false, fresh = false, writing = false;
  let error: "bad" | "taken" | "failed" | null = null;
  let candidates: string[] = [], copyRevision = -1;
  let sent: { name: string } | null = null, tried = "";
  let wasIn = false; // 보낼 때 초점이 상자 안에 있었나. 답을 기다리는 동안 단추를 막으면 브라우저가 초점을 놓는다
  const button = (act: string, onClick: () => void, cls = "act quiet"): HTMLButtonElement => { const b = actButton(act, onClick); b.className = cls; return b; };

  /** 적어 달라고 보낸다. 쓸 수 없으면 까닭을 적고, 쓴 글은 지우지 않는다. */
  function put(raw: string): void {
    if (last === null || at === null || sent !== null) return;
    const name = cleanPlaceName(raw);
    wasIn = el.contains(document.activeElement);
    const issue = placeNameIssue(name, takenNames(last, last.captain.past, at));
    error = issue === "invalid" ? "bad" : issue === "duplicate" ? "taken" : null;
    if (error === null && name === nameHere(last, at)) return finish();
    if (error === null) {
      if (env.act({ type: "name", at, name })) {
        const mine = (sent = { name });
        tried = name;
        setTimeout(() => { if (sent !== mine) return; sent = null; error = "failed"; draw(); if (wasIn && !el.contains(document.activeElement)) firstButton(el)?.focus({ preventScroll: true }); wasIn = false; }, WAIT_MS);
      } else error = "failed";
    }
    draw();
  }
  function finish(): void {
    const was = fixing, held = wasIn || el.contains(document.activeElement);
    wasIn = false;
    fixing = fresh = writing = false;
    error = null;
    input.value = "";
    draw();
    if (held) fix.focus({ preventScroll: true });
    if (!was) o.later?.();
  }

  // ── 물려받은 이름: 그대로 두거나 새로 짓는다 ──
  const old = make("div", "names two"), keepName = make("small"), keep = actButton("nameKeep", () => { const kept = entry()?.kept; if (kept != null) put(kept); });
  keep.className = "act";
  const keepLabel = make("span"), freshBtn = button("nameFresh", () => { fresh = true; draw(); firstButton(el)?.focus({ preventScroll: true }); });
  keep.append(keepLabel, keepName);
  old.append(keep, freshBtn);
  // ── 후보 셋 ──
  const row = make("div", "names"), btns = Array.from({ length: SHOWN }, (_, i) => button("namePick", () => { const name = candidates[from + i]; if (name !== undefined) put(name); }));
  row.setAttribute("role", "group");
  row.append(...btns);
  const again = button("nameAgain", () => { from += SHOWN; if (from >= candidates.length) from = 0; draw(); });
  const write = button("nameWrite", () => { writing = true; error = null; draw(); input.focus({ preventScroll: true }); el.scrollIntoView({ block: "nearest" }); });
  const later = button("nameLater", () => { fresh = writing = false; error = null; o.later?.(); });
  // ── 직접 쓰기. 조합 중인 입력값은 바꾸지 않는다 ──
  const field = make("label", "field"), input = make("input"), hint = make("small"), label = make("span", "sr");
  input.type = "text"; input.autocomplete = "off"; input.spellcheck = false; input.enterKeyHint = "done";
  field.append(label, input, hint);
  input.addEventListener("input", () => { error = null; draw(); });
  input.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); if (!putBtn.disabled) put(input.value); } });
  const putBtn = button("namePut", () => put(input.value), "act"), pickOne = button("nameChoose", () => { writing = false; error = null; draw(); write.focus({ preventScroll: true }); });
  const tools = make("div", "names tools");
  tools.append(again, write, pickOne, later);
  const fix = button("nameFix", () => { fixing = true; writing = false; input.value = ""; from = 0; draw(); firstButton(el)?.focus({ preventScroll: true }); });
  const stop = button("nameStop", () => { fixing = writing = false; error = null; draw(); fix.focus({ preventScroll: true }); });
  tools.append(stop);
  el.append(head, done, old, row, field, warn, putBtn, tools, fix, note);

  const entry = () => last?.naming.find((x) => x.at === at);
  function draw(): void {
    const e = entry(), mine = last === null || at === null ? undefined : nameHere(last, at);
    el.hidden = e === undefined;
    if (e === undefined) return;
    const N = env.copy.T.naming;
    const open = mine === undefined || fixing, asking = open && e.kept !== null && mine === undefined && !fresh, picking = open && !asking && !writing, typing = open && writing;
    head.hidden = !open;
    done.hidden = open || o.plain === true; note.hidden = open || mine === undefined;
    const said = mine === undefined ? "" : N.done(mine);
    if (done.textContent !== said) done.textContent = said;
    old.hidden = !asking;
    keepName.textContent = e.kept ?? "";
    row.hidden = !picking;
    btns.forEach((b, i) => { const name = candidates[from + i] ?? ""; if (b.textContent !== name) b.textContent = name; b.hidden = name === ""; });
    field.hidden = putBtn.hidden = pickOne.hidden = !typing;
    again.hidden = !picking || candidates.length <= SHOWN;
    write.hidden = !picking;
    later.hidden = o.later === undefined || !open || fixing;
    stop.hidden = !fixing;
    tools.hidden = !open;
    fix.hidden = open;
    const message = error === null ? "" : N[error];
    warn.hidden = error === null;
    if (warn.textContent !== message) warn.textContent = message;
    hint.classList.toggle("warn", input.value.trim() !== "" && !okName(cleanPlaceName(input.value)));
    const stuck = !on || sent !== null;
    for (const b of [keep, ...btns]) b.disabled = stuck;
    putBtn.disabled = stuck || input.value.trim() === "";
  }
  return { el, first: (): string | undefined => candidates[0], update(v: View, id: string | null, online: boolean) {
    const changed = id !== at, translated = copyRevision !== env.copyRevision, refresh = translated || changed || last !== v;
    if (changed) { at = id; from = 0; fixing = fresh = writing = false; error = null; tried = ""; sent = null; input.value = ""; }
    last = v; on = online;
    if (translated) {
      copyRevision = env.copyRevision;
      const { T: { naming: N }, short } = env.copy, ask = o.ask?.() ?? N.ask;
      head.textContent = ask; row.setAttribute("aria-label", ask);
      keepLabel.textContent = N.keep; freshBtn.textContent = N.fresh; again.textContent = N.again; label.textContent = N.write;
      fitWriteLabel(write, write, N.write, short.get("ui/naming/write"));
      later.textContent = N.later; hint.textContent = N.hint; putBtn.textContent = N.put; pickOne.textContent = N.pickOne; fix.textContent = N.fix; stop.textContent = N.stop; note.textContent = N.note;
    }
    if (refresh) {
      const e = entry();
      candidates = e === undefined ? [] : namesFor(v, e, env.copy);
      if (from >= candidates.length) from = 0;
    }
    if (tried !== "" && at !== null && nameHere(v, at) === tried) { // 늦게 온 답도 받는다
      const other = sent === null && writing && input.value !== "" && cleanPlaceName(input.value) !== tried; // 그사이에 다른 이름을 쓰고 있었으면 상자를 닫지 않는다
      sent = null; tried = "";
      if (!other) return finish();
      fixing = true; error = null;
    }
    draw();
  } };
}
