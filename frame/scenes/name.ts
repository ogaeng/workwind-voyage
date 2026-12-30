import type { View } from "../../shared/schema";
import { okName } from "../../shared/game/name";
import type { Env } from "../app";
import { actButton, make } from "./bits";

/** 한 번에 보이는 이름 후보의 수. */
const SHOWN = 3;

/** 좁은 칸의 표시와 실제 입력 요소의 읽기 이름을 따로 둔다. */
export function fitWriteLabel(visual: HTMLElement, control: HTMLButtonElement | HTMLInputElement, full: string, short?: string): void {
  control.setAttribute("aria-label", full);
  if (short === undefined || short === full) {
    visual.textContent = full;
    return;
  }
  const long = make("span", "name-write-full", full), compact = make("span", "name-write-short", short);
  long.setAttribute("aria-hidden", "true");
  compact.setAttribute("aria-hidden", "true");
  visual.replaceChildren(long, compact);
}

/** 짓던 이름. 화면을 다시 만들어도 이어서 쓴다. */
export type NameDraft = { picked: string | null; typed: string; index: number | null; order: number[]; from: number };
/** 선장 이름 짓기: 후보 셋에서 고르거나 직접 쓴다. */
export function nameBox(env: Env, onChange: () => void, start?: NameDraft) {
  const el = make("div", "naming"), row = make("div", "names"), field = make("label", "field"), input = make("input"), hint = make("small"), head = make("h3"), label = make("span", "dim");
  el.dataset.naming = "";
  row.setAttribute("role", "group");
  input.type = "text";
  input.value = start?.typed ?? "";
  input.autocomplete = "off";
  input.spellcheck = false;
  input.enterKeyHint = "done";
  field.append(label, input, hint);
  let order = start?.order ?? [], from = start?.from ?? 0, picked = start?.picked ?? null, index = start?.index ?? null;
  let pool: number[] = [], used = new Set<string>(), copyRevision = -1;

  /** 언어가 아니라 원래 후보 번호를 섞는다. */
  function deal(): void {
    order = env.copy.NAMES.map((_, i) => ({ i, at: Math.random() })).sort((a, b) => a.at - b.at).map((x) => x.i);
    from = 0;
    filter();
  }
  function filter(): void {
    pool = order.filter((i) => i === index || !used.has(env.copy.NAMES[i]));
    if (from >= pool.length) from = 0;
  }
  const btns = Array.from({ length: SHOWN }, (_, i) => {
    const b = actButton("name", () => {
      const slot = pool[from + i];
      if (slot === undefined) return;
      if (index !== slot) { index = slot; picked = env.copy.NAMES[slot]; }
      input.value = "";
      draw();
      onChange();
    });
    b.className = "act quiet";
    return b;
  });
  const again = actButton("again", () => {
    from += SHOWN;
    if (input.value === "") { picked = null; index = null; }
    if (from >= pool.length) deal();
    else filter();
    draw();
    onChange();
  });
  again.className = "act quiet";
  row.append(...btns);
  // 조합 중인 입력값은 바꾸지 않는다.
  input.addEventListener("input", () => { picked = null; index = null; filter(); draw(); onChange(); });
  el.append(head, row, again, field);

  const typed = (): string | null => { const s = input.value.trim(); return okName(s) ? s : null; };
  const bad = (): boolean => input.value.trim() !== "" && typed() === null;
  function draw(): void {
    btns.forEach((b, i) => {
      const slot = pool[from + i];
      const selected = index !== null && slot === index;
      const name = selected ? picked ?? "" : env.copy.NAMES[slot] ?? "";
      if (b.textContent !== name) b.textContent = name;
      b.hidden = name === "";
      b.setAttribute("aria-pressed", String(selected));
    });
    hint.classList.toggle("warn", bad());
  }
  return {
    el, bad,
    draft: (): NameDraft => ({ picked, typed: input.value, index, order, from }),
    value: (): string | null => (input.value === "" ? picked : typed()),
    reset() { picked = index = null; input.value = ""; order = []; },
    update(v: View, online: boolean) {
      if (copyRevision !== env.copyRevision) {
        copyRevision = env.copyRevision;
        const { T: { dream: D }, short } = env.copy;
        head.textContent = D.name; row.setAttribute("aria-label", D.name); again.textContent = D.again; hint.textContent = D.writeHint;
        fitWriteLabel(label, input, D.write, short.get("ui/dream/write"));
      }
      used = new Set([...v.captain.past.map((p) => p.name), v.captain.name].filter((n) => n !== null));
      if (order.length === 0) deal();
      else filter();
      for (const b of [...btns, again, input]) b.disabled = !online;
      draw();
    },
  };
}
