import { DREAMS, RULES } from "../../shared/game/rules";
import { storyOf } from "../../shared/game/story";
import type { Past, View } from "../../shared/schema";
import type { Env } from "../app";
import type { Copy } from "../copy";
import { rememberPicture } from "../draw/screen";
import { drawable, drawMini, type ShipLook } from "../draw/ship";
import { actButton, make, portName, syncRows } from "./bits";

/** 선장의 이름. 짓지 않았으면 '첫 선장'이다. */
export const captainName = (c: { name: string | null }, copy: Copy): string => c.name ?? copy.T.captain.first;

/** 이름과 몇째인지. 이름이 없는 첫 선장은 이름이 곧 차례다. */
const title = (c: { n: number; name: string | null }, copy: Copy): HTMLElement[] =>
  [make("b", "", captainName(c, copy)), ...(c.name === null ? [] : [make("span", "tag", copy.T.captain.nth(c.n))])];

/** 채비 하나를 적은 줄. */
export function needLine(k: keyof Copy["T"]["last"]["need"], n: number, max: number, copy: Copy): HTMLElement {
  const { last } = copy.T;
  const met = n >= max, el = make("li", met ? "up" : ""), text = last.requirement(last.need[k], n, max, k === "money");
  el.dataset.need = k;
  el.append(make("span", "", `${met ? "✓" : "·"} ${text}`), ...(met ? [make("i", "sr", ` ${last.ready}`)] : []));
  return el;
}

/** 일지의 선장 칸: 이름과 꿈, 세 걸음, 꿈 고르기·바꾸기·은퇴하기, 지난 선장들. */
export function captainPart(env: Env): { el: HTMLElement; update(v: View, online: boolean): void } {
  const el = make("div"), me = make("div", "item"), head = make("p", "who"), dream = make("p"), line = make("p", "dim"), steps = make("ol", "steps");
  me.dataset.captain = "";
  me.append(head, dream, line, steps);
  const button = (act: string, onClick: () => void, cls = "act"): HTMLButtonElement => { const b = actButton(act, onClick); b.className = cls; return b; };
  const choose = button("chooseDream", () => env.open("dream")), change = button("changeDream", () => env.open("dream"), "act quiet"), retire = button("openRetire", () => env.open("retire"));
  const note = make("p", "dim"), acts = make("div", "acts"), pastHead = make("h3"), dreams = make("p", "dim"), pastHost = make("div");
  acts.append(retire, choose, change);
  el.append(me, acts, note, pastHead, dreams, pastHost);

  let sig = "", copyRevision = -1;
  function drawMe(v: View): void {
    const copy = env.copy, { T, DREAM_TEXT } = copy, C = T.captain;
    const c = v.captain, next = JSON.stringify([env.copyRevision, c, v.port?.last?.needs, c.dream === "trade" ? v.invested : null]);
    if (next === sig) return;
    sig = next;
    head.replaceChildren(...title(c, copy));
    if (c.dream === null) {
      dream.textContent = C.noDream;
      line.textContent = c.ask === "no" ? C.noAsk : "";
      line.hidden = c.ask !== "no";
      steps.replaceChildren();
      return;
    }
    const d = DREAM_TEXT[c.dream], titles = T.goal.dream[c.dream].steps, all = c.steps.every((s) => s.n >= s.max);
    dream.textContent = d.name;
    line.hidden = false;
    line.textContent = c.me !== null ? C.done : d.line;
    steps.replaceChildren(...titles.map((title, i) => {
      const s = c.steps[i], met = s === undefined ? c.me !== null : s.n >= s.max, li = make("li", met ? "met" : ""), top = make("p", "who");
      li.dataset.step = String(i + 1);
      // 셋째는 마지막 항해다. 저마다 이름이 있다.
      top.append(make("b", "", s === undefined ? T.dream.last(d.last) : title), make("span", met ? "tag done" : "tag", met ? `✓ ${C.met}` : s === undefined ? "" : i === 0 && c.dream === "trade" ? C.best(T.port.won(s.n)) : C.step(s.n, s.max)));
      if (!met && s === undefined) top.lastElementChild!.remove();
      li.append(top);
      if (!met) li.append(make("p", "dim", d.steps[i]));
      // 상단의 꿈 둘째 걸음: 해역마다 가장 키운 항구. 투자를 시작한 뒤에만 적는다.
      if (c.dream === "trade" && i === 1 && !met && Object.keys(v.invested).length > 0) {
        const built = make("ul", "needs");
        built.append(...(["near", "fog", "far"] as const).map((r) => {
          const best = Object.entries(v.invested).filter(([id]) => v.ports.find((p) => p.id === id)?.region === r).sort((a, b) => b[1] - a[1])[0], done = best !== undefined && best[1] >= 3, li = make("li", done ? "up" : "");
          li.append(make("span", "", `${done ? "✓" : "·"} ${C.built(T.chart.region[r], best === undefined ? null : portName(v, copy, best[0]), best?.[1] ?? 0)}`));
          return li;
        }));
        li.append(built);
      }
      if (s === undefined && !met && all && v.port?.last != null) {
        const needs = make("ul", "needs");
        needs.append(...v.port.last.needs.map((n) => needLine(n.k, n.n, n.max, copy)));
        li.append(needs);
      }
      return li;
    }));
  }

  // ── 지난 선장들: 한 줄씩, 누르면 배와 이야기 ──
  type Row = { el: HTMLElement; update(past: readonly Past[]): void };
  const rows = new Map<number, Row>();
  function pastRow(p: Past): Row {
    const row = make("div", "item past"), more = make("div"), ship = make("canvas", "ship"), lines = make("div"), btn = actButton("", () => { more.hidden = !more.hidden; btn.setAttribute("aria-expanded", String(!more.hidden)); draw(); });
    const look: ShipLook = { ...p.look, hold: "hold-plain", plate: "plate-plain", gun: "gun-plain", hull: RULES.hullMax, found: p.found.length, fog: true };
    let drawn = false, language = -1;
    row.dataset.past = String(p.n);
    btn.removeAttribute("data-act");
    btn.className = "fold";
    btn.setAttribute("aria-expanded", "false");
    const top = make("span", "who"), label = make("span", "dim");
    btn.append(top, label);
    ship.width = 240; ship.height = 200; ship.hidden = true;
    ship.setAttribute("aria-hidden", "true");
    more.hidden = true;
    more.append(ship, lines);
    row.append(btn, more);
    /** 그림은 나중에 올 수 있다. 그 배의 그림이 없으면 다른 배를 대신 보이지 않는다. */
    function draw(): void {
      if (drawn || more.hidden || drawable(env.art, look).ship !== look.ship) return;
      rememberPicture(ship, paint);
    }
    function paint(): boolean {
      drawn = drawMini(ship, env.art, look);
      ship.hidden = !drawn;
      return drawn;
    }
    return { el: row, update(past) {
      if (language !== env.copyRevision) {
        language = env.copyRevision;
        const copy = env.copy;
        top.replaceChildren(...title(p, copy));
        label.textContent = copy.T.captain.row(copy.DREAM_TEXT[p.dream].name, p.arrivals);
        lines.replaceChildren(...storyOf(p, copy, past).map((s) => make("p", "", s)));
      }
      draw();
    } };
  }

  return { el, update(v, online) {
    const c = v.captain, docked = v.port !== null, C = env.copy.T.captain;
    if (copyRevision !== env.copyRevision) {
      copyRevision = env.copyRevision;
      choose.textContent = C.choose; change.textContent = C.change; retire.textContent = C.retire; pastHead.textContent = C.past;
    }
    drawMe(v);
    choose.hidden = c.dream !== null || c.ask === "no";
    change.hidden = c.dream === null || c.me !== null || c.changed;
    retire.hidden = c.me === null;
    for (const b of [choose, change, retire]) b.disabled = !online || !docked;
    const any = !choose.hidden || !change.hidden || !retire.hidden;
    note.textContent = any && !docked ? C.atPort : !retire.hidden ? C.retireNote : !change.hidden ? C.changeNote : c.changed && c.me === null ? C.changed : "";
    note.hidden = note.textContent === "";
    const made = new Set([...c.past.map((p) => p.dream), ...(c.me !== null && c.dream !== null ? [c.dream] : [])]);
    dreams.textContent = C.dreams(made.size, DREAMS.length);
    dreams.hidden = made.size === 0;
    pastHead.hidden = c.past.length === 0;
    syncRows(pastHost, [...c.past].reverse().map((p) => {
      let row = rows.get(p.n);
      if (row === undefined) rows.set(p.n, (row = pastRow(p)));
      row.update(c.past);
      return row.el;
    }));
  } };
}

/** 이번 정박에 갑판장이 알릴 선장의 일. 없으면 null. retire면 은퇴하기를 함께 보인다. */
export function captainNews(v: View, copy: Copy): { text: string; retire: boolean } | null {
  const c = v.captain, { DREAM_TEXT, LINES } = copy;
  if (c.dream !== null && c.me !== null) return { text: DREAM_TEXT[c.dream].done, retire: true };
  const met = v.log.flatMap((e) => (e.k === "step" && e.n === v.arrivals && e.dream === c.dream ? [e.step] : []));
  if (c.steps.length > 0 && c.steps.every((s) => s.n >= s.max)) {
    if (v.port?.last?.ok) return { text: LINES.lastReady, retire: false };
    const back = v.log.findLast((e) => e.k === "voyage");
    if (back?.k === "voyage" && back.n === v.arrivals && back.last !== undefined && !back.last.won) return { text: LINES.lastLost, retire: false };
  }
  if (met.length === 0) return null;
  return { text: c.steps.every((s) => s.n >= s.max) ? LINES.step2 : LINES.step1, retire: false };
}
