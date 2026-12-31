import { language } from "../../shared/generated/language";
import { bondOf } from "../../shared/game/bond";
import { fits } from "../../shared/game/clue";
import { RULES } from "../../shared/game/rules";
import type { Cell, View } from "../../shared/schema";
import type { Env } from "../app";
import type { Copy } from "../copy";
import { drawIsleMap, namesAbove, nameWidth } from "../draw/chart";
import { icon } from "../draw/icons";
import { actButton, focusOn, make, portName, searchShip, supplyNote, supplyWarn, syncRows, tripTime } from "./bits";

const COLS = 8, ROWS = 6, MOVE_THRESHOLD = 8;
export const MIN_CELL_SIZE = 44;
type Clue = View["clues"][number];

/** 이야기와 맞고 아직 뒤지지 않은 칸들. 열쇠는 "가로,세로"다. */
export function fitCells(v: View, clue: Clue): Set<string> {
  const ports = v.ports.filter((p) => p.region === "far"), done = new Set([...v.tried, ...v.isles.map((d) => d.cell)].map(String)), out = new Set<string>();
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (!done.has(`${x},${y}`) && fits(clue.hint, ports, v.marks, [x, y])) out.add(`${x},${y}`);
  return out;
}

/** 들은 이야기 하나의 글: 별명, 방향과 거리와 표시, 몇째까지 들었고 맞는 자리가 몇 곳인지. 해도의 목록과 주점이 함께 쓴다. */
export function clueLines(v: View, copy: Copy, c: Clue): HTMLElement[] {
  const I = copy.T.isles, { dir, dist, mark } = c.hint, line = make("span", "told");
  if (dir !== undefined) line.append(make("span", "", I.dir(portName(v, copy, dir.port), I.side[dir.side])));
  if (dist !== undefined) line.append(make("span", "", I.dist(portName(v, copy, dist.port), dist.band)));
  if (mark !== undefined) { const at = make("span", "", I.near(I.mark[mark])); at.prepend(icon(mark)); line.append(at); }
  return [make("b", "", copy.cat.discoveries.find((d) => d.id === c.id)?.tale ?? ""), line, make("small", "", `${I.steps(Object.keys(c.hint).length)} · ${I.fit(fitCells(v, c).size)}`)];
}

export function explorationGrid(env: Env, off: boolean, onPick: (at: Cell, event: MouseEvent) => void) {
  const scroll = make("div", "map-scroll"), grid = make("div", off ? "chart grid off" : "chart grid"), paper = make("canvas"), note = make("p", "dim map-scroll-note");
  scroll.tabIndex = 0;
  scroll.setAttribute("role", "group");
  scroll.append(grid);
  paper.width = COLS * 40;
  paper.height = ROWS * 40;
  paper.setAttribute("aria-hidden", "true");
  grid.append(paper);
  const cells = Array.from({ length: COLS * ROWS }, (_, i) => {
    const at: Cell = [i % COLS, Math.floor(i / COLS)], btn = make("button"), key = String(at);
    btn.type = "button";
    btn.dataset.cell = key;
    btn.addEventListener("click", (e) => onPick(at, e));
    grid.append(btn);
    return { at, key, btn };
  });
  // 스크롤은 브라우저에 맡기고, 끌다가 끝난 포인터 입력만 칸 선택에서 제외한다.
  let down: { id: number; x: number; y: number; moved: boolean } | null = null;
  function wentFar(e: MouseEvent, x: number, y: number): boolean {
    return Math.max(Math.abs(e.clientX - x), Math.abs(e.clientY - y)) >= MOVE_THRESHOLD;
  }
  scroll.addEventListener("pointerdown", (e) => {
    if (e.button === 0) down = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
  });
  scroll.addEventListener("pointermove", (e) => {
    if (down?.id === e.pointerId && wentFar(e, down.x, down.y)) down.moved = true;
  });
  scroll.addEventListener("pointercancel", (e) => { if (down?.id === e.pointerId) down.moved = true; });
  scroll.addEventListener("click", (e) => {
    if (e.detail === 0 || down === null) return; // 키보드와 보조 기기의 활성화
    if (down.moved || wentFar(e, down.x, down.y)) e.stopPropagation();
    down = null;
  }, { capture: true });
  function reveal(at: Cell): void {
    const btn = cells[at[1] * COLS + at[0]].btn, left = grid.clientLeft + btn.offsetLeft, right = left + btn.offsetWidth;
    if (left < scroll.scrollLeft) scroll.scrollLeft = left;
    else if (right > scroll.scrollLeft + scroll.clientWidth) scroll.scrollLeft = right - scroll.clientWidth;
  }
  let current = "", revision = -1;
  return { scroll, grid, paper, note, cells, reveal, update(at: Cell | undefined) {
    if (revision !== env.copyRevision) {
      revision = env.copyRevision;
      const { T, locale } = env.copy;
      scroll.setAttribute("aria-label", off ? T.offmap.map : T.isles.map);
      note.textContent = language[locale].scrollMap;
    }
    const key = String(at);
    if (key === current) return;
    if (at !== undefined) {
      if (scroll.clientWidth === 0) return;
      reveal(at);
    }
    current = key;
  } };
}

export function mapLabel(tag: HTMLElement, shown: string, full: string, x: number, line: number): void {
  if (shown === full) {
    if (tag.textContent !== full || tag.childElementCount !== 0) tag.textContent = full;
  } else if (tag.firstElementChild?.textContent !== shown || tag.lastElementChild?.textContent !== full) {
    const visible = make("span", "", shown);
    visible.setAttribute("aria-hidden", "true");
    tag.replaceChildren(visible, make("i", "sr", full));
  }
  const half = `min(${nameWidth(shown) / 2}px, 50%)`;
  tag.style.left = `clamp(${half}, ${((x + 0.5) / COLS) * 100}%, 100% - ${half})`;
  tag.style.top = `${(line / ROWS) * 100}%`;
  tag.dataset.line = line === 0 ? "top" : line === ROWS ? "bottom" : "";
}

export function showExplorationPick(event: MouseEvent, go: HTMLButtonElement, what: HTMLElement): void {
  const canGo = !go.hidden, next = canGo ? go : what;
  if (event.detail === 0 && event.currentTarget === document.activeElement) {
    if (canGo && !go.disabled) go.focus({ preventScroll: true });
    else focusOn(what);
  }
  next.scrollIntoView({ block: "nearest" });
}

/** 먼 바다의 섬 찾기: 들은 이야기를 누르면 맞는 칸이 밝아지고, 칸을 골라 떠난다. */
export function isleMap(env: Env) {
  const el = make("div", "isles"), hint = make("p", "dim");
  el.dataset.isles = "";
  const names = new Map<string, HTMLElement>(), mini = searchShip(env, COLS, ROWS);
  const clues = new Map<string, HTMLButtonElement>(), heard = make("h3"), none = make("p", "dim"), foundHead = make("h3"), foundText = make("p");
  let lastV: View | null = null, lastOnline = true, chosen: string | null | undefined, cell: Cell | null = null, drawn = "", listed = "";
  const again = (): void => { if (lastV !== null) update(lastV, lastOnline); };
  const board = explorationGrid(env, false, (at, event) => {
    cell = String(cell) === String(at) ? null : at;
    again();
    if (cell !== null) showExplorationPick(event, go, what);
  });
  const { grid, paper, cells } = board;
  paper.addEventListener("contextrestored", () => { drawn = ""; again(); });
  grid.append(mini.el);

  // ── 고른 칸 ──
  const pick = make("div", "picked"), what = make("h3"), told = make("p"), why = make("p", "dim"), warn = make("p", "dim warn");
  const go = actButton("explore", () => { if (cell !== null && env.act({ type: "explore", cell })) env.open(null); });
  const text = make("span", "mid"), verb = make("span"), notes = make("span", "hints"), time = make("small");
  go.className = "act";
  text.append(verb, notes);
  go.append(text, time);
  pick.append(what, told, why, warn, go);

  // ── 들은 이야기와 찾은 섬 ──
  const list = make("div"), clueRows = make("div"), rest = make("p", "dim"), found = make("div");
  list.append(heard, none, clueRows);
  found.append(foundHead, foundText);
  el.append(hint, board.note, board.scroll, pick, list, rest, found);

  function update(v: View, online: boolean): void {
    lastV = v; lastOnline = online;
    const copy = env.copy, { T, LINES, cat } = copy, I = T.isles;
    const far = v.ports.filter((p) => p.region === "far"), clue = (): Clue | undefined => v.clues.find((c) => c.id === chosen);
    // 처음에는 가장 많이 들은 섬을 펴 둔다. 찾아서 없어진 이야기는 놓는다.
    if (chosen === undefined || (chosen !== null && clue() === undefined)) chosen = [...v.clues].sort((a, b) => Object.keys(b.hint).length - Object.keys(a.hint).length)[0]?.id ?? (chosen === undefined ? undefined : null);
    const now = clue(), fit = now === undefined ? null : fitCells(v, now);
    const home = far.find((p) => p.id === v.sea?.from), target = home ? v.sea?.explore ?? null : null;
    const all = v.isles.length >= RULES.farFound; // 모두 찾았으면 더 떠날 곳도 들을 이야기도 없다
    hint.textContent = all ? LINES.farAll : v.clues.length > 0 ? LINES.pick : LINES.guess;
    verb.textContent = I.go;

    // ── 해도 ──
    const isles = far.map((p) => ({ cell: p.cell, known: p.known, bond: bondOf(v, p.id) })), sig = JSON.stringify([v.marks, v.tried, v.isles, isles, fit === null ? null : [...fit]]);
    if (sig !== drawn) { drawn = sig; drawIsleMap(paper, v, isles, fit); }
    const ports = far.map((p) => {
      const full = portName(v, copy, p.id);
      return { ...p, full, name: copy.short.get(`ports/${p.id}/${p.known ? "name" : "dim"}`) ?? full };
    });
    const above = namesAbove(ports, grid.clientWidth / COLS || MIN_CELL_SIZE);
    for (const p of ports) {
      let tag = names.get(p.id);
      if (tag === undefined) { tag = make("span", "name"); names.set(p.id, tag); grid.append(tag); }
      mapLabel(tag, p.name, p.full, p.cell[0], p.cell[1] + (above.has(p.id) ? 0 : 1));
      tag.toggleAttribute("data-here", v.port?.id === p.id);
    }
    const tried = new Set(v.tried.map(String)), isleAt = new Map(v.isles.map((d) => [String(d.cell), d.id])), nameOf = (id: string): string => cat.discoveries.find((d) => d.id === id)?.name ?? "";
    const markOf = (at: Cell): string => { const m = v.marks[at[0] + at[1] * COLS] ?? null; return m === null ? I.bare : I.near(I.mark[m]); };
    const say = (at: Cell): string => { const key = String(at), id = isleAt.get(key); return id !== undefined ? I.isle(nameOf(id)) : tried.has(key) ? I.tried : markOf(at); };
    for (const c of cells) {
      c.btn.hidden = far.some((p) => String(p.cell) === c.key);
      c.btn.setAttribute("aria-pressed", String(String(cell) === c.key));
      c.btn.toggleAttribute("data-fit", fit?.has(c.key) ?? false);
      c.btn.toggleAttribute("data-target", target !== null && String(target) === c.key);
      const label = I.cellLabel(c.at[0] + 1, c.at[1] + 1, say(c.at));
      if (c.btn.getAttribute("aria-label") !== label) c.btn.setAttribute("aria-label", label);
    }
    mini.update(v, home?.cell);
    board.update(target ?? far.find((p) => p.id === v.port?.id)?.cell);

    // ── 고른 칸: 무엇이 있고, 어느 이야기와 맞고, 떠날 수 있는지 ──
    pick.hidden = cell === null;
    if (cell !== null) {
      const key = String(cell), at: Cell = cell, open = !tried.has(key) && !isleAt.has(key), trip = (far.some((p) => p.id === v.port?.id) ? v.port?.explore : null) ?? null, going = target !== null && String(target) === key;
      const match = open ? v.clues.filter((c) => fits(c.hint, far, v.marks, at)).map((c) => cat.discoveries.find((d) => d.id === c.id)?.tale ?? "") : [];
      what.textContent = I.cellLabel(at[0] + 1, at[1] + 1, say(at));
      told.textContent = match.length === 0 ? "" : I.match(T.list(match));
      told.hidden = match.length === 0;
      go.hidden = !open || trip === null;
      go.disabled = !online;
      why.textContent = going ? I.seeking : open && trip === null && !all ? I.notHere : "";
      why.hidden = why.textContent === "";
      const bad = trip === null || !open ? [] : [v.supply < trip.supply ? supplyWarn(v, copy) : "", v.hull < RULES.hullMax / 2 ? T.port.wornHull : ""].filter((x) => x !== "");
      warn.textContent = bad.join(" · ");
      warn.hidden = bad.length === 0;
      time.textContent = trip === null ? "" : tripTime(trip, copy);
      notes.textContent = trip === null ? "" : [...supplyNote(trip, copy), I.back].join("\n");
    }

    // ── 이야기 목록 ──
    const next = JSON.stringify([env.copyRevision, v.clues, far.map((p) => portName(v, copy, p.id)), v.tried, v.isles]);
    if (next !== listed) {
      listed = next;
      list.hidden = all;
      heard.textContent = I.heard;
      none.textContent = I.none;
      none.hidden = v.clues.length !== 0;
      for (const id of clues.keys()) if (!v.clues.some((c) => c.id === id)) clues.delete(id);
      syncRows(clueRows, v.clues.map((c) => {
        const id = c.id;
        let btn = clues.get(id);
        if (btn === undefined) {
          btn = make("button", "clue");
          btn.dataset.clue = id;
          btn.addEventListener("click", () => { chosen = chosen === id ? null : id; again(); });
          clues.set(id, btn);
        }
        btn.replaceChildren(...clueLines(v, copy, c));
        return btn;
      }));
      const unheard = RULES.farFound - v.clues.length - v.isles.length;
      rest.textContent = unheard > 0 ? I.left(unheard) : "";
      rest.hidden = unheard <= 0;
      foundHead.textContent = I.found(v.isles.length, RULES.farFound);
      foundText.textContent = v.isles.map((d) => nameOf(d.id)).join(" · ");
      foundText.hidden = v.isles.length === 0;
    }
    for (const btn of list.querySelectorAll<HTMLElement>("[data-clue]")) btn.setAttribute("aria-pressed", String(btn.dataset.clue === chosen));
  }
  return { el, update, progress(v: View) { lastV = v; mini.progress(v); } };
}
