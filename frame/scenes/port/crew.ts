import { CREW, RULES, TRIPS } from "../../../shared/game/rules";
import type { CrewId, Mate, View } from "../../../shared/schema";
import type { Env } from "../../app";
import type { Copy } from "../../copy";
import { actButton, make, syncRows } from "../bits";
import type { PortView } from "./tab";

/** 사연을 넷 다 들은 선원은 항해 재주가 자란다. */
const TALES = 4;

/** 재주 두 줄. 항해에서 늘 듣는 것과 전투에서 한 번 쓰는 것. */
function talents(id: CrewId, tale: number) {
  const el = make("p", "talents");
  function row() {
    const span = make("span"), lead = make("i"), line = document.createTextNode("");
    span.append(lead, line);
    el.append(span);
    return (label: string, text: string): void => { lead.textContent = label; line.data = text; };
  }
  const sail = row(), fight = row(), { trip, skill } = CREW[id];
  return { el, update({ T, TRIP_TEXT, SKILL_TEXT }: Copy) {
    sail(T.port.crew.sail, TRIP_TEXT[trip](TRIPS[trip][tale >= TALES ? 2 : 1]));
    fight(T.port.crew.fight, `${T.fight.move[skill]} · ${SKILL_TEXT[skill]}`);
  } };
}
/** 얼굴 그림. 나중에 올 수 있어 update 때마다 확인한다. */
export function faceOf(env: Env, id: CrewId): { el: HTMLElement; update(): void } {
  const el = make("div", "bust");
  return { el, update() {
    const art = el.firstElementChild === null ? env.art(`face-${id}`) : null;
    if (art === null) return;
    const im = make("img");
    im.alt = ""; im.src = art.src;
    el.append(im);
  } };
}
/** 말하는 사람의 이름과 직책. */
export function nameLine(id: CrewId, copy: Copy): HTMLElement {
  const el = make("p", "who");
  el.append(make("b"), make("span", "tag"));
  syncNameLine(el, id, copy);
  return el;
}

export function syncNameLine(el: HTMLElement, id: CrewId, { CREW_TEXT, ROLE_TEXT }: Copy): void {
  el.children[0].textContent = CREW_TEXT[id].name;
  el.children[1].textContent = ROLE_TEXT[CREW[id].role];
}

/** 약속을 좇을 때만: 함께한 항해. 아니면 null. */
export const togetherOf = (v: View, id: CrewId, { T }: Copy): string | null => {
  const s = v.captain.sailed.find((x) => x.crew === id);
  return s === undefined || v.captain.me !== null ? null : T.captain.sailed(Math.min(s.n, RULES.dream.sailed), RULES.dream.sailed);
};

/** 우리 선원 한 사람: 얼굴, 이름, 직책, 사기, 재주. note는 이름 아래의 한마디(없으면 null). 주점과 내 배가 함께 쓴다. */
export function mateCard(env: Env, id: CrewId, tale: number): { row: HTMLElement; update(m: Mate, note: string | null, together?: string | null): void } {
  const row = make("div", "item mate"), face = faceOf(env, id), text = make("div", "mid"), said = make("p", "said"), mood = make("span", "bar"), moodText = make("i", "sr"), head = nameLine(id, env.copy), sad = make("span", "dim warn"), sailed = make("span", "dim"), skills = talents(id, tale);
  let revision = -1;
  row.dataset.mate = id;
  const cells = Array.from({ length: RULES.crew.mood }, () => make("i"));
  mood.append(...cells);
  mood.setAttribute("aria-hidden", "true");
  head.append(moodText, mood, sailed);
  text.append(head, said);
  row.append(face.el, text, skills.el, sad);
  return { row, update(m, note, together = null) {
    const copy = env.copy, C = copy.T.port.crew;
    if (revision !== env.copyRevision) {
      revision = env.copyRevision;
      syncNameLine(head, id, copy);
      skills.update(copy);
      sad.textContent = C.down;
    }
    sailed.textContent = together ?? "";
    sailed.hidden = together === null;
    face.update();
    said.textContent = note ?? "";
    said.hidden = note === null;
    cells.forEach((c, i) => c.classList.toggle("on", i < m.mood));
    moodText.textContent = ` ${C.morale(m.mood, RULES.crew.mood)}`;
    sad.hidden = m.mood > 0;
  } };
}

/** 주점의 선원 칸: 기다리는 손님과 우리 선원. 큰 배부터 보인다. */
export function crewCorner(env: Env): { el: HTMLElement; update(v: View, port: PortView, online: boolean): void } {
  const el = make("div"), open = make("p", "lead"), guestHost = make("div"), guestHead = make("h3"), oursHead = make("h3"), oursHost = make("div");
  const low = make("p", "lead"), first = make("p", "dim"), cheers = make("p", "lead");
  let revision = -1;
  /** 한턱낸 정박. 낸 뒤의 말을 그 정박에만 보인다. */
  let treated = "", stay = "";
  const treat = actButton("treat", () => { treated = stay; env.act({ type: "treat" }); });
  const treatLabel = make("span"), treatCost = make("small"), treatPoor = make("span", "dim");
  treatPoor.dataset.treatPoor = "";
  treat.className = "act";
  treat.append(treatLabel, treatCost);
  el.append(open, guestHost, oursHead, oursHost, cheers, low, treat, treatPoor, first);

  // ── 기다리는 손님 ──
  function makeGuest(id: CrewId, tale: number) {
    const card = make("div", "item guest"), face = faceOf(env, id), text = make("div", "mid"), said = make("p", "said");
    card.dataset.guest = id;
    const btn = actButton("hire", () => env.act({ type: "hire", crew: id })), label = make("span"), cost = make("small"), note = make("span", "dim");
    btn.className = "act";
    btn.append(label, cost);
    const head = nameLine(id, env.copy), who = make("p", "dim"), skills = talents(id, tale);
    text.append(head, said);
    card.append(face.el, text, who, skills.el, btn, note);
    return { card, face, said, btn, label, cost, note, head, who, skills, revision: -1 };
  }
  const guests = new Map<string, ReturnType<typeof makeGuest>>();

  // ── 우리 선원 ──
  const mates = new Map<string, ReturnType<typeof mateCard>>();

  function update(v: View, port: PortView, online: boolean): void {
    el.hidden = v.grade === 1 && !v.crew.some((m) => m.aboard); // 물려받은 선원은 작은 배에도 탄다
    if (el.hidden) return;
    const copy = env.copy, { T, LINES, CREW_TEXT } = copy, P = T.port, C = P.crew;
    if (revision !== env.copyRevision) {
      revision = env.copyRevision;
      open.textContent = LINES.crewOpen;
      guestHead.textContent = C.guest;
      low.textContent = LINES.moodLow;
      first.textContent = LINES.crewFirst;
      treatLabel.textContent = C.treat;
      treatPoor.textContent = P.poor;
    }
    stay = `${port.id}|${v.arrivals}`;
    const aboard: Mate[] = v.crew.filter((m) => m.aboard);
    open.hidden = v.crew.length > 0 || port.guest === null;
    const g = port.guest;
    if (g === null) guestHost.replaceChildren();
    else {
      // 전에 태웠던 사람이면 그때 자란 재주를 그대로 지닌다. 앞 선장에게 사연을 다 들려준 사람도 같다.
      const tale = g.tale, key = `${g.id}|${tale >= TALES}`;
      let card = guests.get(key);
      if (card === undefined) guests.set(key, (card = makeGuest(g.id, tale)));
      if (guestHost.lastElementChild !== card.card) guestHost.replaceChildren(guestHead, card.card);
      if (card.revision !== revision) {
        card.revision = revision;
        syncNameLine(card.head, g.id, copy);
        card.who.textContent = CREW_TEXT[g.id].who;
        card.skills.update(copy);
      }
      card.face.update();
      card.said.textContent = CREW_TEXT[g.id][v.crew.some((m) => m.id === g.id) ? "back" : "hello"];
      card.label.textContent = g.swap === null ? C.hire : C.swap;
      card.cost.textContent = g.fee === 0 ? "" : P.won(g.fee);
      const poor = v.money < g.fee;
      card.btn.disabled = !online || poor;
      // 약속 꿈에서는 내리는 선원과 함께한 항해가 꿈의 걸음이다. 내려도 그 수는 남는다고 알린다.
      const kept = v.captain.dream === "promise" ? v.crew.find((m) => m.id === g.swap)?.sailed ?? 0 : 0;
      card.note.textContent = poor ? P.poor : g.swap === null ? "" : kept > 0 ? `${C.out(CREW_TEXT[g.swap].name)} · ${C.kept(kept)}` : C.out(CREW_TEXT[g.swap].name);
      card.note.hidden = card.note.textContent === "";
    }
    // 정박마다 한 사람씩 돌아가며 말을 한다
    const talker = aboard.length === 0 ? null : aboard[v.arrivals % aboard.length].id;
    oursHead.textContent = C.ours(aboard.length);
    oursHead.hidden = aboard.length === 0;
    syncRows(oursHost, aboard.map((m) => {
      const key = `${m.id}|${m.tale >= TALES}`;
      let row = mates.get(key);
      if (row === undefined) mates.set(key, (row = mateCard(env, m.id, m.tale)));
      const lines = CREW_TEXT[m.id].aboard;
      row.update(m, m.id === talker ? lines[v.arrivals % lines.length] : null, togetherOf(v, m.id, copy));
      return row.row;
    }));
    treat.hidden = port.treat === null;
    treatCost.textContent = port.treat === null ? "" : P.won(port.treat);
    treat.disabled = !online || (port.treat ?? 0) > v.money;
    treatPoor.hidden = (port.treat ?? 0) <= v.money;
    cheers.hidden = treated !== stay || port.treat !== null || aboard.length === 0;
    cheers.textContent = LINES.treat[v.arrivals % LINES.treat.length];
    low.hidden = aboard.every((m) => m.mood > 0);
    first.hidden = aboard.length !== 1;
  }
  return { el, update };
}
