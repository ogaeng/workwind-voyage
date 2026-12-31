import type { Copy } from "../copy";
import { bondOf } from "../../shared/game/bond";
import { LAST_ISLE } from "../../shared/game/names";
import { RULES } from "../../shared/game/rules";
import type { Cell, View } from "../../shared/schema";
import type { Env } from "../app";
import { drawOffMap, namesAbove, placeLabels } from "../draw/chart";
import { icon } from "../draw/icons";
import { actButton, make, placeName, portName, searchShip, supplyNote, supplyWarn, syncRows, tripTime } from "./bits";
import { MIN_CELL_SIZE, explorationGrid, mapLabel, showExplorationPick } from "./explore";
import { nameHere, namingBox } from "./naming";

const COLS = 8, ROWS = 6;
type Offmap = NonNullable<View["offmap"]>;
type Part = { el: HTMLElement; update(v: View, online: boolean): void };

/** 그 번호의 선장을 부르는 말. */
export const captainAt = (v: View, n: number, copy: Copy): string => {
  const c = n === v.captain.n ? v.captain : v.captain.past.find((p) => p.n === n);
  return c?.name ?? copy.T.captain.nth(n);
};
/** 마지막으로 어른거린 쪽. */
const sideOf = (glow: NonNullable<Offmap["glow"]>, copy: Copy): string => copy.T.isles.side[`${glow.south ? "s" : "n"}${glow.east ? "e" : "w"}`];

/** 배를 사기 전의 잠긴 장: 옛 해도 조각 넷의 자리와 배 값. */
export function shardPage(env: Env): Part {
  const el = make("div", "shards"), head = make("h3"), list = make("ul"), enough = make("p", "dim"), ship = make("p", "lead"), where = make("p", "dim");
  el.dataset.shards = "";
  el.append(head, list, enough, ship, where);
  const rows = (["isle", "isle2", "fog", "kin"] as const).map((k) => {
    const li = make("li"), got = make("b"), how = make("span");
    li.dataset.shard = k;
    li.append(how, got);
    list.append(li);
    return { k, li, got, how };
  });
  return { el, update(v) {
    const { T } = env.copy, O = T.offmap;
    const s = v.shards ?? { far: 0, fog: false, kin: false, n: 0 }, has = { isle: s.far > 0, isle2: s.far > 1, fog: s.fog, kin: s.kin };
    head.textContent = O.shards(s.n, rows.length);
    where.textContent = O.where;
    for (const r of rows) {
      r.li.toggleAttribute("data-got", has[r.k]); r.got.hidden = !has[r.k];
      r.got.textContent = O.got; r.how.textContent = O.way[r.k];
    }
    enough.textContent = O.enough(RULES.shards);
    enough.hidden = s.n >= RULES.shards;
    ship.textContent = O.ship(T.port.won(RULES.grade4Price));
  } };
}

/** 지도 밖의 찾기: 빈칸을 골라 떠나면 둘레까지 그려진다. 찾은 곳은 이름으로 부른다. */
export function offMap(env: Env) {
  const el = make("div", "isles"), hint = make("p", "dim");
  el.dataset.offmap = "";
  const tags = new Map<string, HTMLElement>(), places = new Map<string, { btn: HTMLButtonElement; text: HTMLElement; at: Cell }>();
  const mini = searchShip(env, COLS, ROWS);
  let lastV: View | null = null, lastOnline = true, cell: Cell | null = null, drawn = "", listed = "";
  const again = (): void => { if (lastV !== null) update(lastV, lastOnline); };
  const board = explorationGrid(env, true, (at, event) => {
    cell = String(cell) === String(at) ? null : at;
    again();
    if (cell !== null) showExplorationPick(event, go, what);
  });
  const { grid, paper, cells } = board;
  paper.addEventListener("contextrestored", () => { drawn = ""; again(); });
  grid.append(mini.el);
  const glow = make("p", "dim");

  // ── 고른 칸 ──
  const pick = make("div", "picked"), what = make("h3"), by = make("p", "dim"), looks = make("p", "dim"), why = make("p", "dim"), warn = make("p", "dim warn"), pic = make("img", "spot");
  pic.alt = "";
  const go = actButton("explore", () => { if (cell !== null && env.act({ type: "explore", cell })) env.open(null); });
  const text = make("span", "mid"), verb = make("span"), notes = make("span", "hints"), time = make("small");
  go.className = "act";
  text.append(verb, notes);
  go.append(text, time);
  const naming = namingBox(env, { plain: true });
  pick.append(what, by, looks, naming.el, why, warn, go, pic);

  // ── 적은 이름과 마지막 섬들. 해도에 못 적은 이름도 여기에는 모두 있다 ──
  const list = make("div"), listHead = make("h3"), rows = make("div", "places"), room = make("p", "dim"), ends = make("div"), endName = namingBox(env, { plain: true }); // 이 선장의 마지막 섬은 돌아온 뒤에도 고친다
  list.append(listHead, rows);
  el.append(hint, board.note, board.scroll, glow, pick, list, room, ends, endName.el);

  function tagOf(id: string): HTMLElement {
    let tag = tags.get(id);
    if (tag === undefined) { tag = make("span", "name"); tag.dataset.tag = id; tags.set(id, tag); grid.append(tag); }
    return tag;
  }

  function update(v: View, online: boolean): void {
    lastV = v; lastOnline = online;
    const copy = env.copy, { T, cat, LINES } = copy, O = T.offmap, m = v.offmap;
    if (m === null) return;
    const ports = v.ports.filter((p) => p.region === "off"), docked = ports.some((p) => p.id === v.port?.id), trip = docked ? v.port?.explore ?? null : null;
    const home = ports.find((p) => p.id === v.sea?.from), target = home ? v.sea?.explore ?? null : null, all = m.left === 0;
    const nameOf = (id: string): string => placeName(v, copy, id);
    hint.textContent = all ? LINES.offAll : LINES.offPick;
    verb.textContent = O.go;
    glow.textContent = m.glow === null ? "" : O.glow(sideOf(m.glow, copy));
    glow.hidden = m.glow === null;

    // ── 해도 ──
    const isles = ports.map((p) => ({ cell: p.cell, known: p.known, bond: bondOf(v, p.id) })), sig = JSON.stringify([m.lit, m.stars, m.glow, m.places, isles]);
    if (sig !== drawn) { drawn = sig; drawOffMap(paper, m, isles); }
    // 항구의 이름은 늘 적고, 곳의 이름은 남은 자리에 겹치지 않는 것만 적는다.
    const unit = grid.clientWidth / COLS || MIN_CELL_SIZE, namedPorts = ports.map((p) => {
      const full = portName(v, copy, p.id);
      return { ...p, full, name: copy.short.get(`ports/${p.id}/${p.known ? "name" : "dim"}`) ?? full };
    });
    const above = namesAbove(namedPorts, unit);
    const fixed = namedPorts.map((p) => ({ ...p, line: p.cell[1] + (above.has(p.id) ? 0 : 1) }));
    const labels = placeLabels([...m.places].sort((a, b) => Number(b.found) - Number(a.found)).map((p) => ({ id: p.id, cell: p.cell, name: nameOf(p.id) })), fixed, unit);
    for (const p of fixed) {
      const tag = tagOf(p.id);
      mapLabel(tag, p.name, p.full, p.cell[0], p.line);
      tag.toggleAttribute("data-here", v.port?.id === p.id);
    }
    for (const p of m.places) {
      const line = labels.get(p.id);
      if (line === undefined) { tagOf(p.id).hidden = true; continue; }
      const tag = tagOf(p.id), name = nameOf(p.id);
      mapLabel(tag, name, name, p.cell[0], line);
      tag.hidden = false;
      tag.setAttribute("aria-hidden", "true"); // 같은 이름이 지도 칸과 아래 목록에 있다
      tag.toggleAttribute("data-faint", !p.found);
    }
    const lit = new Set(m.lit.map(String)), stars = new Set(m.stars.map(String)), placeAt = new Map(m.places.map((p) => [String(p.cell), p]));
    const say = (key: string): string => { const p = placeAt.get(key); return p !== undefined ? nameOf(p.id) : stars.has(key) ? O.star : lit.has(key) ? O.lit : O.blank; };
    for (const c of cells) {
      const p = placeAt.get(c.key);
      c.btn.hidden = ports.some((q) => String(q.cell) === c.key);
      c.btn.setAttribute("aria-pressed", String(String(cell) === c.key));
      c.btn.toggleAttribute("data-target", target !== null && String(target) === c.key);
      let label = T.isles.cellLabel(c.at[0] + 1, c.at[1] + 1, say(c.key));
      if (p !== undefined && !p.found) label += ` · ${O.kept}`;
      if (m.glow !== null && String(m.glow.from) === c.key) label += ` · ${O.glow(sideOf(m.glow, copy))}`;
      if (c.btn.getAttribute("aria-label") !== label) c.btn.setAttribute("aria-label", label);
    }
    mini.update(v, home?.cell);
    board.update(target ?? ports.find((p) => p.id === v.port?.id)?.cell);

    // ── 고른 칸: 누가 지은 이름인지, 떠날 수 있는지 ──
    pick.hidden = cell === null;
    if (cell !== null) {
      const key = String(cell), p = placeAt.get(key), open = p !== undefined ? !p.found : stars.has(key) || !lit.has(key), going = target !== null && String(target) === key;
      what.textContent = T.isles.cellLabel(cell[0] + 1, cell[1] + 1, say(key));
      by.textContent = p === undefined ? "" : p.by === null ? O.noName : p.by === v.captain.n ? O.mine : O.by(captainAt(v, p.by, copy));
      by.hidden = p === undefined;
      const look = p?.found === true && p.name !== null ? cat.discoveries.find((d) => d.id === p.id)?.name : undefined; // 가 보기 전에는 생김새를 말하지 않는다
      looks.textContent = look === undefined ? "" : O.looks(look);
      looks.hidden = look === undefined;
      const art = p?.found === true ? env.art(`find-${p.id}`) : null;
      pic.hidden = art === null;
      if (art !== null && pic.src !== art.src) pic.src = art.src;
      go.hidden = !open || trip === null;
      go.disabled = !online;
      why.textContent = [p !== undefined && !p.found ? O.kept : "", going ? T.isles.seeking : open && trip === null && !all ? O.notHere : ""].filter((x) => x !== "").join("\n");
      why.hidden = why.textContent === "";
      const bad = trip === null || !open ? [] : [v.supply < trip.supply ? supplyWarn(v, copy) : "", v.hull < RULES.hullMax / 2 ? T.port.wornHull : ""].filter((x) => x !== "");
      warn.textContent = bad.join(" · ");
      warn.hidden = bad.length === 0;
      time.textContent = trip === null ? "" : tripTime(trip, copy);
      notes.textContent = trip === null ? "" : [...supplyNote(trip, copy), T.isles.back].join("\n");
    }

    naming.update(v, cell === null ? null : placeAt.get(String(cell))?.id ?? null, online);
    endName.update(v, nameHere(v, LAST_ISLE) === undefined ? null : LAST_ISLE, online);

    // ── 이름 줄 ──
    const bare = m.places.filter((p) => p.found && nameHere(v, p.id) === undefined).length, free = RULES.named - v.captain.names.filter((x) => x.id !== LAST_ISLE).length;
    room.textContent = v.captain.dream !== "chart" || bare === 0 ? "" : free > 0 ? T.naming.left(Math.min(free, bare)) : T.naming.full;
    room.hidden = room.textContent === "";
    const next = JSON.stringify([env.copyRevision, m.places.map((p) => [p, nameOf(p.id)]), m.ends.map((e) => [captainAt(v, e.n, copy), e.name])]);
    if (next !== listed) {
      listed = next;
      list.hidden = m.places.length === 0;
      for (const id of places.keys()) if (!m.places.some((p) => p.id === id)) places.delete(id);
      syncRows(rows, m.places.map((p) => {
        let entry = places.get(p.id);
        if (entry === undefined) {
          const btn = make("button"), text = make("span"), current = { btn, text, at: p.cell };
          btn.dataset.place = p.id;
          btn.append(icon("flag"), text);
          btn.addEventListener("click", () => {
            cell = String(cell) === String(current.at) ? null : current.at;
            again();
            if (cell !== null) board.reveal(cell);
          });
          entry = current;
          places.set(p.id, current);
        }
        entry.at = p.cell;
        entry.btn.toggleAttribute("data-faint", !p.found);
        entry.text.textContent = nameOf(p.id);
        return entry.btn;
      }));
      listHead.textContent = O.namesFound(m.places.filter((p) => p.found).length);
      ends.hidden = m.ends.length === 0;
      ends.replaceChildren(make("h3", "", O.ends), ...m.ends.map((e) => { const line = make("p"); line.dataset.end = String(e.n); line.append(make("b", "", e.name), make("span", "dim", ` · ${captainAt(v, e.n, copy)}`)); return line; }));
    }
    for (const btn of list.querySelectorAll<HTMLElement>("[data-place]")) btn.setAttribute("aria-pressed", String(cell !== null && placeAt.get(String(cell))?.id === btn.dataset.place));
  }
  return { el, update, progress(v: View) { lastV = v; mini.progress(v); } };
}
