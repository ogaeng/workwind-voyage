import { CREW, RULES, TRIPS } from "../../../shared/game/rules";
import type { LogEntry, View } from "../../../shared/schema";
import type { Env } from "../../app";
import { actButton, gotLines, make } from "../bits";
import { clueLines } from "../explore";
import { faceOf, nameLine, syncNameLine } from "./crew";
import type { PortView } from "./tab";

type Corner = { el: HTMLElement; update(v: View, port: PortView, online: boolean): void };

/** 이번 정박에 들은 사연. 없으면 undefined. */
const heardTale = (v: View): Extract<LogEntry, { k: "tale" }> | undefined => v.log.flatMap((e) => (e.k === "tale" && e.n === v.arrivals ? [e] : [])).at(-1);

/** 큰 바다로 나갈 배를 갖기 전에 들었나. 들은 정박에서 배를 바꿔도 들은 때를 따른다. */
const early = (v: View, told: LogEntry): boolean => v.grade < 3 || v.log.slice(v.log.indexOf(told) + 1).some((e) => e.k === "grade" && e.grade === 3);

/** 주점의 사연: 할 말이 있는 선원이 있으면 묻고, 듣고 나면 그 정박 동안 이야기를 펴 둔다. */
export function taleCorner(env: Env): Corner {
  const el = make("div"), lead = make("p", "lead");
  let sig = "", revision = -1;
  function makeCard(now: NonNullable<PortView["tale"]>, read: boolean) {
    const id = now.crew, card = make("div", "item guest tale"), face = faceOf(env, id), text = make("div", "mid");
    const who = nameLine(id, env.copy), prose = make("div"), reward = make("div");
    card.dataset.tale = id;
    text.append(who);
    card.append(face.el, text);
    const btn = read ? null : actButton("tale", () => env.act({ type: "tale", crew: id }));
    const label = make("span"), speaker = make("small");
    if (btn !== null) {
      btn.className = "act";
      btn.append(label, speaker);
      card.append(btn);
    } else {
      card.tabIndex = -1;
      text.append(prose);
      card.append(reward);
    }
    return { card, face, who, prose, reward, btn, label, speaker };
  }
  let row: ReturnType<typeof makeCard> | null = null;
  function update(v: View, port: PortView, online: boolean): void {
    const told = heardTale(v), now = told ?? port.tale, next = JSON.stringify([told ?? null, port.tale]);
    const changed = next !== sig;
    el.hidden = now === null;
    if (changed) {
      const held = row?.btn != null && row.btn === document.activeElement;
      sig = next;
      row = now === null ? null : makeCard(now, told !== undefined);
      if (row === null) el.replaceChildren();
      else if (told === undefined) el.replaceChildren(lead, row.card);
      else {
        const { card } = row;
        el.replaceChildren(card);
        if (held) queueMicrotask(() => card.focus({ preventScroll: true }));
      }
    }
    if (row === null || now === null) return;
    if (changed || revision !== env.copyRevision) {
      revision = env.copyRevision;
      const copy = env.copy, { T, CREW_TEXT, LINES, TALES, TRIP_TEXT } = copy, P = T.port;
      const id = now.crew;
      syncNameLine(row.who, id, copy);
      if (told === undefined) {
        lead.textContent = LINES.taleOpen;
        row.label.textContent = P.tale.hear;
        row.speaker.textContent = CREW_TEXT[id].name;
      } else {
        const tale = TALES[id][now.part], { trip } = CREW[id], grown = told.part === TALES[id].length - 1;
        row.prose.replaceChildren(make("h3", "", tale?.title ?? ""), ...(tale?.said ?? []).map((s) => make("p", "said", s)));
        const got = [
          ...(told.got === undefined ? [] : gotLines(v, copy, told.got)),
          ...(told.part === 2 && told.got?.clue === undefined ? [early(v, told) ? P.tale.early : T.sea.got.clueKnown] : []),
          ...(grown ? [P.tale.grown(TRIP_TEXT[trip](TRIPS[trip][2]))] : []),
        ];
        row.reward.replaceChildren(...got.map((line) => make("p", "gain", line)), ...(grown ? [make("p", "lead", LINES.taleAll)] : []));
      }
    }
    row.face.update();
    if (row.btn !== null) row.btn.disabled = !online;
  }
  return { el, update };
}

/** 이 정박에 처음 본 이야기의 수. 늘어난 것이 방금 들은 이야기다. 해도에 다녀와도 남게 항구 화면이 맡아 둔다. */
export type Heard = { stay: string; before: Map<string, number> };

/** 주점의 숨은 섬 이야기: 돈을 내고 한 정박에 하나씩 듣는다. 먼 바다의 항구에만 있다. */
export function clueCorner(env: Env, heard: Heard): Corner {
  const el = make("div"), lead = make("p", "lead"), ask = actButton("askClue", () => env.act({ type: "askClue" })), cost = make("small"), poor = make("span", "dim");
  const got = make("div"), map = actButton("isles", () => env.open("chart", "isles")), label = make("span"), head = make("h3");
  let revision = -1;
  el.dataset.clues = "";
  ask.className = "act";
  ask.append(label, cost);
  map.className = "act quiet";
  el.append(head, lead, ask, poor, got, map);
  function update(v: View, port: PortView, online: boolean): void {
    const c = port.clue;
    el.hidden = c === null;
    if (c === null) return;
    const copy = env.copy, { T, LINES } = copy, P = T.port;
    if (revision !== env.copyRevision) {
      revision = env.copyRevision;
      head.textContent = P.clue.title;
      label.textContent = P.clue.ask;
      map.textContent = P.clue.map;
      poor.textContent = P.poor;
    }
    const count = (x: View["clues"][number]): number => Object.keys(x.hint).length, key = `${port.id}|${v.arrivals}`;
    if (key !== heard.stay) { heard.stay = key; heard.before = new Map(v.clues.map((x) => [x.id, count(x)])); }
    lead.textContent = c.state === "ask" ? LINES.clueOpen : c.state === "asked" ? LINES.clueRest : v.isles.length >= RULES.farFound ? LINES.clueDone : LINES.clueAll;
    const held = document.activeElement === ask;
    ask.hidden = c.state !== "ask";
    ask.disabled = !online || v.money < c.price;
    cost.textContent = P.won(c.price);
    poor.hidden = ask.hidden || v.money >= c.price;
    const fresh = v.clues.filter((x) => count(x) > (heard.before.get(x.id) ?? 0));
    got.replaceChildren(...(fresh.length === 0 ? [] : [make("h3", "", P.clue.got)]), ...fresh.map((x) => { const box = make("div", "clue"); box.dataset.heard = x.id; box.append(...clueLines(v, copy, x)); return box; }));
    map.hidden = v.clues.length === 0;
    if (held && ask.hidden && !map.hidden) map.focus({ preventScroll: true });
  }
  return { el, update };
}
