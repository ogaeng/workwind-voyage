import type { Env } from "../app";
import type { Copy } from "../copy";
import { bondOf } from "../../shared/game/bond";
import { goalOf } from "../../shared/game/hints";
import { nameAt } from "../../shared/game/names";
import type { Cell, Got, GoodId, View } from "../../shared/schema";
import { RULES } from "../../shared/game/rules";
import { rememberPicture } from "../draw/screen";
import { drawable, drawMini, lookOf } from "../draw/ship";
import { icon, type IconName } from "../draw/icons";
import { play } from "./motion";

/**
 * 대화 상자. 얼굴 그림은 env.art에 있으면 맨 앞에 넣고, 없으면 글만 나온다.
 * 그림은 나중에 올 수 있으므로 set할 때마다 다시 확인한다.
 */
export function sayBox(env: Env): { el: HTMLElement; set(face: string | null, name: string, text: string): void } {
  const el = document.createElement("div");
  el.className = "say";
  const body = document.createElement("div");
  const name = document.createElement("b");
  const line = document.createElement("span");
  body.append(name, line);
  el.append(body);
  let face: HTMLImageElement | null = null, revision = env.copyRevision;
  return {
    el,
    set(nextFace, nextName, nextText) {
      if (name.textContent !== nextName) name.textContent = nextName;
      const old = line.textContent, fresh = old !== nextText;
      const animate = fresh && (old === "" || revision === env.copyRevision);
      revision = env.copyRevision;
      if (fresh) line.textContent = nextText;
      const art = nextFace === null ? null : env.art(nextFace);
      if (art === null) {
        face?.remove();
        face = null;
        return;
      }
      if (face === null) {
        face = document.createElement("img");
        face.className = "face";
        face.alt = "";
        el.prepend(face);
      }
      if (face.src !== art.src) face.src = art.src;
      if (animate) play(face, "talk");
    },
  };
}

/** 그림 위의 띠. 이름과 이름표, 작은 그림과 값의 뜻은 화면을 읽는 기기에도 들린다. */
export function topBar(items: { icon: IconName; label: string }[]): { el: HTMLElement; title(text: string, tag?: string): void; values: HTMLElement[]; labels(labels: readonly string[]): void } {
  const el = document.createElement("div");
  el.className = "hud";
  const heading = make("div", "hud-heading");
  const name = document.createElement("b");
  const mark = document.createElement("em");
  mark.hidden = true;
  heading.append(name, mark);
  el.append(heading);
  const stats = items.length ? make("div", "hud-stats") : null;
  if (stats !== null) el.append(stats);
  const fields = items.map((it) => {
    const box = document.createElement("span");
    const label = document.createElement("i");
    label.className = "sr";
    label.textContent = `${it.label} `;
    const value = document.createElement("span");
    box.title = it.label;
    box.append(icon(it.icon), label, value);
    stats?.append(box);
    return { box, label, value };
  });
  return {
    el, values: fields.map((f) => f.value),
    labels(labels) {
      fields.forEach(({ box, label }, i) => {
        if (box.title === labels[i]) return;
        box.title = labels[i];
        label.textContent = `${labels[i]} `;
      });
    },
    title(text, tag = "") {
      name.title = name.textContent = text;
      mark.title = mark.textContent = tag;
      mark.hidden = tag === "";
    },
  };
}

/** 해도와 일지와 내 배의 제목 줄. 닫기가 제목 옆에 있다. */
export function titleRow(env: Env, text: string): HTMLElement {
  const el = document.createElement("div");
  el.className = "title";
  const h = document.createElement("h2");
  h.textContent = text;
  const back = actButton("back", () => (env.back ?? (() => env.open(null)))());
  back.className = "small";
  back.textContent = env.copy.T.chart.back;
  el.append(h, back);
  return el;
}

export function syncTitle(row: HTMLElement, env: Env, text: string): void {
  const head = row.firstElementChild!, back = row.lastElementChild!, label = env.copy.T.chart.back;
  if (head.textContent !== text) head.textContent = text;
  if (back.textContent !== label) back.textContent = label;
}

/** 글이 든 요소 하나. */
export function make<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", text = ""): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (cls !== "") el.className = cls;
  if (text !== "") el.textContent = text;
  return el;
}

/** 보유 수만 보이고 나머지 말은 화면을 읽는 기기에 들린다. */
export function ownedBadge(env: Env): { el: HTMLElement; update(n: number): void } {
  const el = make("span", "count"), count = make("span"), text = document.createTextNode("");
  count.append(text);
  let revision = -1, last = -1;
  return { el, update(n) {
    if (revision === env.copyRevision && n === last) return;
    const { copy } = env, pattern = copy.uiKo.port.owned;
    if (revision !== env.copyRevision || (typeof pattern !== "string" && n !== last)) {
      el.replaceChildren(...copy.parts(pattern, { count: n }).map((piece) => typeof piece === "string" ? make("i", "sr", piece) : count));
      revision = env.copyRevision;
    }
    last = n;
    text.data = String(n);
  } };
}

/** 물건 그림이 놓이는 칸. 그림은 나중에 올 수 있어 update 때마다 확인한다. 개수는 모서리에 붙는다. */
export function goodPic(env: Env, good: GoodId): { el: HTMLElement; icon(): HTMLImageElement | null; update(have: number): void } {
  const el = make("div", "pic");
  const badge = ownedBadge(env);
  el.append(badge.el);
  let im: HTMLImageElement | null = null;
  return {
    el,
    icon: () => im,
    update(have) {
      badge.el.hidden = have === 0;
      badge.update(have);
      const art = im === null ? env.art(`good-${good}`) : null;
      if (art === null) return;
      im = make("img", "icon");
      im.alt = "";
      im.src = art.src;
      el.prepend(im);
    },
  };
}

/** 평판 막대. 가운데가 0이고, 왼쪽은 미움 오른쪽은 정이다. 눈금은 단계가 갈리는 곳. */
export function repBar(): { el: HTMLElement; update(n: number): void } {
  const el = make("div", "rep"), fill = make("i"), { max, at } = RULES.rep;
  el.setAttribute("aria-hidden", "true");
  el.append(fill, ...Object.values(at).map((n) => { const tick = make("s"); tick.style.left = `${50 + (n / max) * 50}%`; return tick; }));
  return { el, update(n) {
    const w = (Math.abs(n) / max) * 50;
    fill.style.left = `${n < 0 ? 50 - w : 50}%`;
    fill.style.width = `${w}%`;
    fill.className = n < 0 ? "minus" : "plus";
  } };
}

/** 다음 목표의 제목과 줄. 이룬 줄에는 ✓가 붙는다. */
export function goalLines(env: Env): { el: HTMLElement; update(v: View): void } {
  const el = make("div", "goals"), host = make("div"), title = make("b");
  el.append(title, host);
  let sig = "";
  return {
    el,
    update(v) {
      const copy = env.copy, { T, LINES } = copy;
      const g = goalOf(v), left = g.k === "bond" ? v.ports.filter((p) => bondOf(v, p.id) !== 3).map((p) => portName(v, copy, p.id)) : [];
      const next = JSON.stringify([env.copyRevision, g, left]);
      if (next === sig) return;
      sig = next;
      title.textContent = T.goal.title;
      const line = (text: string, done: boolean): HTMLElement => {
        const p = make("p", done ? "up" : "", `${done ? "✓" : "·"} ${text}`);
        p.dataset.done = String(done);
        return p;
      };
      // 지도 밖에 갈 배와 그 값.
      const ship4 = (): HTMLElement[] => [line(T.goal.ship4(T.port.won(RULES.grade4Price)), false), make("p", "dim", T.goal.ship4Note)];
      if (g.k === "fog") host.replaceChildren(line(T.goal.ship, g.ship), line(T.goal.find(g.found), g.found >= RULES.goalFound), make("p", "dim", T.goal.fog));
      else if (g.k === "dream") {
        const d = T.goal.dream[g.dream];
        const step = (): HTMLElement => line(`${d.name}: ${d.steps[g.step - 1]}`, false);
        // 지도 밖에 갈 배가 없으면 걸음 대신 배를 말한다.
        if (g.lack === "off") host.replaceChildren(...ship4());
        else host.replaceChildren(...(g.lack === "big" ? [line(T.goal.big, false)] : g.lack === "name" ? [line(T.goal.toName, false)] : []), step());
      }
      else if (g.k === "big") host.replaceChildren(line(T.goal.big, false), make("p", "dim", T.goal.bigNote));
      else if (g.k === "isles") host.replaceChildren(line(T.goal.isles(g.n, g.max), false));
      else if (g.k === "shards") host.replaceChildren(line(T.goal.shards(g.n, g.max), false));
      else if (g.k === "ship4") host.replaceChildren(...ship4());
      else if (g.k === "off") host.replaceChildren(line(T.goal.off(g.n, g.max), false));
      else if (g.k === "bond") host.replaceChildren(line(T.goal.bond(g.n, g.max), false), make("p", "dim", T.goal.bondLeft(T.list(left))));
      else host.replaceChildren(make("p", "", LINES.bondAll));
    },
  };
}

/** 보급품을 한 개보다 많이 쓰는 길에만 몇 개인지 적는다. */
export const supplyNote = (d: { supply: number }, { T }: Copy): string[] => (d.supply > 1 ? [T.port.useSupply(d.supply)] : []);

/** 선원이 타고 있으면 보급품이 모자란 것은 사기까지 떨어질 수 있다. */
export const supplyWarn = (v: View, { T }: Copy): string => (v.crew.some((m) => m.aboard) ? T.port.noSupplyCrew : T.port.noSupply);

/** 가는 데 걸리는 시간. 모인 순풍이 있으면 쓴 뒤의 시간도 적는다. */
export function tripTime(d: { ms: number; tailwindMs: number }, { T }: Copy): string {
  const min = (ms: number): number => Math.ceil(ms / 60_000);
  const all = Math.max(1, min(d.ms)), left = min(d.ms - d.tailwindMs);
  return left < all ? `${T.port.minutes(all)} · ${T.port.tailwind(left)}` : T.port.minutes(all);
}

/** data-act 단추. 누르면 onClick. 글은 화면이 update에서 채운다. */
export function actButton(act: string, onClick: () => void): HTMLButtonElement {
  const b = document.createElement("button");
  b.dataset.act = act;
  b.addEventListener("click", onClick);
  return b;
}

/**
 * 열쇠 순서대로 줄을 맞춘다. 없는 것은 집어넣고, 목록에 없는 것은 치운다.
 * 있던 자리는 건드리지 않는다(초점과 스크롤이 사라지지 않게). 치울 것을 먼저 치워야 남은 줄이 제자리로 온다.
 * 차례가 바뀐 줄은 떼었다 붙이므로 거기 있던 초점을 돌려놓는다.
 */
export function syncRows(host: HTMLElement, nodes: HTMLElement[]): void {
  const held = document.activeElement, keep = new Set<Element>(nodes);
  for (const old of [...host.children]) if (!keep.has(old)) old.remove();
  let cursor: Element | null = host.firstElementChild;
  for (const node of nodes) {
    if (node !== cursor) host.insertBefore(node, cursor);
    cursor = node.nextElementSibling;
  }
  if (held instanceof HTMLElement && held !== document.activeElement && host.contains(held)) held.focus({ preventScroll: true });
}

/** 누를 수 없는 것에 초점을 둔다. 보던 단추가 사라졌을 때 읽던 자리를 잃지 않게 한다. */
export function focusOn(el: HTMLElement): void {
  el.tabIndex = -1;
  el.focus({ preventScroll: true });
}

/** 사라졌거나 숨었거나 막혀서 초점을 지닐 수 없다. */
const lost = (el: Element): boolean => !el.isConnected || el.closest("[hidden]") !== null || el.matches(":disabled");
/** 보이는 글이 하나도 없다. 단추가 빠진 껍데기는 초점이 가도 어디인지 알 수 없다. */
const blank = (el: Element): boolean => ![...el.childNodes].some((n) => (n instanceof HTMLElement ? !n.hidden && !blank(n) : (n.textContent ?? "").trim() !== ""));

/** el 안을 고친다. 누른 단추가 사라지면 초점을 그것이 있던 줄로 잇는다. 옆 단추로 옮기면 이어 누른 글쇠가 엉뚱한 것을 누른다. */
export function keepFocus(el: HTMLElement, change: () => void): void {
  const at = document.activeElement, around: HTMLElement[] = [];
  if (at !== null && at !== el && el.contains(at)) for (let p = at.parentElement; p !== null; p = p === el ? null : p.parentElement) around.push(p);
  change();
  if (around.length === 0 || !lost(at!)) return;
  const now = document.activeElement;
  if (now !== at && now !== null && el.contains(now)) return; // 스스로 옮겼다
  const row = around.find((p) => p === el || (!lost(p) && !blank(p)));
  if (row !== undefined) focusOn(row);
}

/** 항구 이름. 가본 항구면 name, 아니면 dim. 자료에 없으면 '항구'로 대신한다. */
export function portName(v: View, { cat, T }: Copy, id: string | undefined): string {
  const text = id === undefined ? undefined : cat.ports.find((p) => p.id === id);
  if (text === undefined) return T.label.somePort;
  return v.ports.some((p) => p.id === id && p.known) ? text.name : text.dim;
}

/** 발견한 곳을 부르는 말: 그 선장(없으면 이 선장)이 지은 이름, 앞 선장이 지은 이름, 생김새의 차례다. 이름을 짓지 않는 곳은 늘 제 이름이다. */
export function placeName(v: View, { cat }: Copy, id: string, n = v.captain.n): string {
  return nameAt([...v.captain.past, { n: v.captain.n, names: v.captain.names }], id, n)?.name ?? cat.discoveries.find((d) => d.id === id)?.name ?? "";
}

/** 들은 섬 이야기 한 줄: 별명과 몇째 이야기인지. */
const clueText = ({ cat, T }: Copy, { id, step }: NonNullable<Got["clue"]>): string => T.sea.got.clue(cat.discoveries.find((d) => d.id === id)?.tale ?? T.tag.clue, step);

/** 실제로 얻고 잃은 것을 한 줄씩. */
export function gotLines(v: View, copy: Copy, got: Got): string[] {
  const { GOOD_TEXT, T } = copy, G = T.sea.got, out: string[] = [];
  if (got.paid !== undefined) out.push(G.paid(got.paid));
  if (got.money !== undefined) out.push(G.money(got.money));
  if (got.goods !== undefined) {
    const { good, n, of } = got.goods, name = GOOD_TEXT[good].name;
    out.push(n === 0 ? G.none : n < of ? G.some(name, n) : G.goods(name, n));
  }
  if (got.rumor !== undefined) out.push(G.heard(portName(v, copy, got.rumor.port), GOOD_TEXT[got.rumor.good].name, got.rumor.dir === "up"), G.rumor);
  if (got.clue !== undefined) out.push(clueText(copy, got.clue), G.clueWhere);
  if (got.hurt !== undefined) out.push(got.hurt === 0 ? G.worn : G.hurt(got.hurt));
  if (got.lost !== undefined) out.push(got.lost === 0 ? G.lostNone : G.lost(got.lost));
  return out;
}

/** 의뢰의 덤으로 받은 것. 없으면 null. */
export function giftLine(copy: Copy, got: Got | undefined): string | null {
  const { T, GOOD_TEXT } = copy;
  if (got?.clue !== undefined) return T.port.giftClueGot(clueText(copy, got.clue));
  if (got?.goods !== undefined) return T.port.giftGot(null, GOOD_TEXT[got.goods.good].name, got.goods.n, got.goods.of);
  return got?.money === undefined ? null : T.port.giftGot(got.money, "", 0, 0);
}

/** 해도와 뱃길 위의 작은 배. 지금 배를 줄여 그리고, 그림이 아직 없으면 네모다. */
export function miniShip(env: Env, w: number, h: number): { el: HTMLCanvasElement; update(v: View): void } {
  const el = document.createElement("canvas");
  el.dataset.ship = "";
  el.setAttribute("aria-hidden", "true");
  el.width = w * 2; el.height = h * 2;
  el.style.width = `${w}px`; el.style.height = `${h}px`;
  let sig = "";
  return {
    el,
    update(v) {
      const look = lookOf(v), next = JSON.stringify(drawable(env.art, look));
      if (next === sig) return;
      const paint = () => {
        const ok = drawMini(el, env.art, look);
        el.toggleAttribute("data-bare", !ok);
        sig = ok ? next : "";
        return ok;
      };
      rememberPicture(el, paint);
    },
  };
}

/** 섬 찾기와 지도 밖 모두 항해의 절반에 목표 칸을 찍고 되돌아온다. */
export function searchShip(env: Env, cols: number, rows: number) {
  const mini = miniShip(env, 34, 29);
  let home: Cell | undefined;
  function progress(v: View): void {
    const s = v.sea;
    if (!home || !s?.explore) return;
    const f = s.lengthMs <= 0 ? 1 : Math.min(1, s.sailedMs / s.lengthMs);
    const out = f < 0.5 ? f * 2 : 2 - f * 2;
    const x = home[0] + (s.explore[0] - home[0]) * out + 0.5;
    const y = home[1] + (s.explore[1] - home[1]) * out + 0.5;
    mini.el.style.left = `${(x / cols) * 100}%`;
    mini.el.style.top = `${(y / rows) * 100}%`;
  }
  return {
    el: mini.el, progress,
    update(v: View, from: Cell | undefined) {
      home = from;
      mini.el.hidden = !home || !v.sea?.explore;
      if (mini.el.hidden) return;
      mini.update(v);
      progress(v);
    },
  };
}

/** 화면 안의 칸을 고르는 단추 줄. mark는 까닭이 있을 때 느낌표를 붙인다. */
export function tabRow<K extends string>(names: Record<K, string>, label: string, onPick: (name: K) => void): { el: HTMLElement; sync(now: K): void; mark(name: K, why: string | null): void; labels(names: Record<K, string>, label: string): void } {
  const el = make("div", "regions inner"), btns = new Map<K, HTMLButtonElement>();
  el.setAttribute("role", "group");
  el.setAttribute("aria-label", label);
  for (const name of Object.keys(names) as K[]) {
    const btn = make("button");
    btn.append(document.createTextNode(names[name]));
    btn.dataset.part = name;
    btn.addEventListener("click", () => onPick(name));
    btns.set(name, btn);
    el.append(btn);
  }
  return {
    el,
    sync(now) { for (const [name, btn] of btns) btn.setAttribute("aria-pressed", String(name === now)); },
    mark(name, why) { markOf(btns.get(name)!, why); },
    labels(next, title) {
      if (el.getAttribute("aria-label") !== title) el.setAttribute("aria-label", title);
      for (const [name, btn] of btns) {
        const text = btn.firstChild as Text;
        if (text.data !== next[name]) text.data = next[name];
      }
    },
  };
}

/** 단추 모서리의 느낌표. 색만으로 알리지 않고, 까닭은 화면을 읽는 기기에 들린다. */
export function markOf(btn: HTMLElement, why: string | null): void {
  const old = btn.querySelector<HTMLElement>(":scope > .bang");
  if ((old?.title ?? null) === why) return;
  old?.remove();
  if (why === null) return;
  const bang = make("span", "bang"), mark = make("i", "", "!");
  bang.title = why;
  mark.setAttribute("aria-hidden", "true");
  bang.append(mark, make("i", "sr", ` ${why}`));
  btn.append(bang);
}

/** 선체 막대. 수는 곁의 글이 말한다. */
export function hullBar(): { el: HTMLElement; update(n: number): void } {
  const el = make("div", "bar"), cells = Array.from({ length: RULES.hullMax }, () => make("i"));
  el.setAttribute("aria-hidden", "true");
  el.append(...cells);
  return { el, update(n) { cells.forEach((c, i) => c.classList.toggle("on", i < n)); } };
}

/** 특징: 빠르기·칸·튼튼함·포의 쓸모. 좋아지는 것과 나빠지는 것은 색과 부호로 함께 가른다. */
export function traitsOf(spec: { speed: number; cells: number; guard: number; iron: number; chain: number; grape: number; far: number }, { T }: Copy): HTMLElement {
  const traits = make("p", "traits"), add = (s: string, good: boolean): void => { traits.append(make("span", good ? "up" : "down", s)); };
  if (spec.speed !== 0) add(T.port.speed(Math.round(spec.speed * 100)), spec.speed > 0);
  if (spec.cells !== 0) add(T.port.cells(spec.cells), spec.cells > 0);
  if (spec.guard >= 2) add(T.port.guard2, true);
  else if (spec.guard === 1) add(T.port.guard, true);
  if (spec.far !== 0) add(T.port.shotFar(spec.far), true);
  if (spec.iron !== 0) add(T.port.shot(T.fight.move.iron, spec.iron), true);
  if (spec.chain !== 0) add(T.port.shot(T.fight.move.chain, spec.chain), true);
  if (spec.grape !== 0) add(T.port.shot(T.fight.move.grape, spec.grape), true);
  if (traits.childElementCount === 0) traits.append(make("span", "dim", T.port.noTrait));
  return traits;
}
