import type { Copy } from "../copy";
import { departHints, type Hint, moreTales } from "../../shared/game/hints";
import { type JobRow, jobRows, lowMemo } from "../../shared/game/jobstate";
import { FOES, RULES } from "../../shared/game/rules";
import type { Job, View } from "../../shared/schema";
import type { Env } from "../app";
import { actButton, focusOn, make, portName, syncRows } from "./bits";

const SURE_MS = 500;

/** 덤이 무엇인지. 돈은 맡긴 항구의 해역에서 불어난 만큼이다. 들을 섬 이야기가 남지 않았으면 이야기 대신 받을 돈을 적는다. */
export function giftText(v: View, { gift, from }: Job, { T, GOOD_TEXT, PART_TEXT }: Copy): string {
  const P = T.port;
  if (gift === null) return "";
  if (gift.kind === "money") return P.giftMoney(RULES.event.money[gift.size] * RULES.region[v.ports.find((p) => p.id === from)?.region ?? "near"].rich);
  if (gift.kind === "goods") return P.giftGoods(GOOD_TEXT[gift.good].name, RULES.event.goods[gift.size]);
  if (gift.kind === "clue") return moreTales(v) ? P.giftClue : P.giftMoney(RULES.event.money.m * RULES.region.far.rich); // 어느 항구의 의뢰든 먼 바다의 값이다
  return P.giftPart(PART_TEXT[gift.part].name);
}

/** 의뢰의 갈 곳 글: 나르기·태워주기는 목적지, 현상금은 가는 길에 마주칠 상대와 센 정도, 찾아오기는 찾을 물건과 개수. 거기가 바로 가는 곳인지도 붙인다. */
export function jobWhere(v: View, copy: Copy, job: Job): string {
  const { T, cat, GOOD_TEXT } = copy, P = T.port;
  if (job.kind === "errand") return P.errandNote(portName(v, copy, job.to));
  const here = v.port?.id;
  // 바로 가는 곳인지. 지금 항구가 목적지면 뺀다. 칸 수는 적지 않는다.
  const direct = here === undefined || here === job.to ? "" : ` · ${v.routes.some(([a, b]) => (a === here && b === job.to) || (b === here && a === job.to)) ? P.near : P.far}`;
  if (job.kind === "fetch") return job.good === null ? "" : `${P.fetchJob(portName(v, copy, job.to), GOOD_TEXT[job.good].name, job.count)}${direct}`;
  if (job.kind === "hunt" && job.foe !== null) return `${P.hunt(portName(v, copy, job.to), foeName(cat, job))} · ${P.huntFoe(FOES[job.foe].hull, FOES[job.foe].crew)}${direct}`;
  return `${P.carry(portName(v, copy, job.to), job.cells)}${direct}`;
}

const foeName = (cat: Copy["cat"], job: Job): string => cat.foes.find((f) => f.id === job.foe)?.name ?? "";

/** 의뢰의 이름. 구해 오기는 물건과 모은 수다. */
export function jobName({ T, cat, GOOD_TEXT }: Copy, { job, state }: JobRow): string {
  const J = T.jobs;
  if (job.kind === "fetch") return job.good === null ? "" : J.progress(GOOD_TEXT[job.good].name, state.k === "gather" ? state.have : job.count, job.count);
  if (job.kind === "hunt") return J.hunt(foeName(cat, job));
  return job.kind === "carry" ? J.carry : job.kind === "ride" ? J.ride : T.hold.errand;
}

/** 고르는 자리에 적는 짧은 말: 거기로 가면 무엇을 하는지, 모자라면 몇 개인지. */
export function jobBrief(copy: Copy, row: JobRow): string {
  const { job, state } = row, { T, GOOD_TEXT } = copy, J = T.jobs;
  if (state.k === "hunt") return J.foe;
  if (job.kind !== "fetch" || job.good === null) return J.reward(jobName(copy, row), job.pay);
  const name = GOOD_TEXT[job.good].name;
  return state.k === "gather" ? J.short(name, job.count - state.have) : J.reward(J.give(name, job.count), job.pay);
}

/** 여럿이면 앞의 하나와 나머지의 수. 없으면 빈 글. */
export const briefOf = (copy: Copy, rows: JobRow[]): string => (rows.length === 0 ? "" : copy.T.jobs.brief(jobBrief(copy, rows[0]), rows.length - 1));

/** 그 항구로 가면 무엇이 있는지. skip: 곁에 따로 적어 두어 뺄 것. */
export function hintLines(v: View, copy: Copy, to: string, skip: Hint["k"][] = []): string[] {
  const { T, GOOD_TEXT, CREW_TEXT } = copy, H = T.port.hint, J = T.jobs;
  return departHints(v, to).filter((h) => !skip.includes(h.k)).map((h) => {
    if (h.k === "job") return briefOf(copy, h.rows);
    if (h.k === "get") return J.getAt(GOOD_TEXT[h.good].name);
    if (h.k === "cargo") return H.cargo(GOOD_TEXT[h.good].name, h.n, h.won);
    if (h.k === "lead") return H.lead(GOOD_TEXT[h.good].name);
    if (h.k === "grow") return H.grow(h.step);
    if (h.k === "mate") return H.mate(CREW_TEXT[h.crew].name, h.n, RULES.dream.sailed);
    if (h.k === "wanted") return H.wanted;
    if (h.k === "red") return H.red;
    if (h.k === "ship4") return H.ship4;
    if (h.k === "off") return H.off;
    if (h.k === "gate") return H.gate[h.region];
    return h.k === "rumor" ? H.rumor(GOOD_TEXT[h.good].name, h.dir === "up") : H.fresh;
  });
}

/** 의뢰의 둘째 줄: 어떻게 하면 끝나는지. */
function endOf(v: View, copy: Copy, { job, state }: JobRow): string {
  const J = copy.T.jobs;
  const port = portName(v, copy, job.to);
  if (state.k === "hand") return state.either ? J.either : "";
  if (state.k === "hunt") return J.endHunt(port);
  if (state.k === "carry") return J.endCarry(port);
  if (state.k === "ready" || job.good === null) return J.endHand(port);
  const low = lowMemo(v, job.good);
  return `${J.endHand(port)} · ${low === null ? J.lowNone : J.low(portName(v, copy, low.to))}`;
}

type Row = {
  el: HTMLElement; id: string; fold: HTMLButtonElement; tag: HTMLElement; name: HTMLElement; pay: HTMLElement; end: HTMLElement; gift: HTMLElement;
  hand: HTMLButtonElement; more: HTMLElement; ask: HTMLElement; from: HTMLElement; where: HTMLElement; side: [HTMLElement, HTMLElement] | null;
  map: HTMLButtonElement | null; abandon: HTMLButtonElement;
};
export type JobList = {
  el: HTMLElement;
  /** 맡은 의뢰와 심부름을 그린다. 몇 줄인지 돌려준다. */
  update(v: View, online: boolean): number;
  /** 이 의뢰를 펴고 보이는 자리로 올린다. */
  show(id: string): void;
  /** 그만두기 확인을 푼다. */
  leave(): void;
};

/**
 * 맡은 의뢰의 목록. 일지와 부두가 함께 쓴다. 한 줄에 상태와 삯이 보이고, 누르면 하나만 펼쳐진다.
 * head: 보던 의뢰가 없어지고 남은 줄도 없을 때 초점이 갈 곳. 그때 보이는 것이어야 한다.
 * map: 해도에서 보기를 누르면 부른다. 없으면 그 단추가 없다. pack: 지금 건넬 것만 보이고 나머지는 한 줄로 묶는다.
 */
export function jobList(env: Env, { head, map, pack = false }: { head: () => HTMLElement; map?: (job: Job) => void; pack?: boolean }): JobList {
  const el = make("div", "jobs-list"), rows = new Map<string, Row>();
  let lastV: View | null = null, lastOnline = true;
  /** 펼친 의뢰, 그만두기를 한 번 누른 의뢰와 그때. */
  let opened: string | null = null, armed: string | null = null, armedAt = 0;
  let spread = !pack; // 묶음을 폈나
  const again = (): void => { if (lastV !== null) update(lastV, lastOnline); };

  // 펴거나 한 줄을 펼치면 편 것이 화면 밖에 숨지 않게 필요한 만큼만 내린다.
  const group = actButton("jobs", () => { spread = !spread; armed = null; again(); if (spread) group.nextElementSibling?.scrollIntoView?.({ block: "nearest" }); }), groupText = make("span", "mid"), groupMark = make("small");
  group.className = "act quiet group";
  group.append(groupText, groupMark);

  function rowOf(job: Job): Row {
    let row = rows.get(job.id);
    if (row !== undefined) return row;
    const box = make("div", "item job"), id = job.id;
    box.dataset.job = id;
    const fold = actButton("job", () => { opened = opened === id ? null : id; armed = null; again(); if (opened === id) box.scrollIntoView?.({ block: "nearest" }); });
    fold.className = "fold";
    const line = make("span", "line"), tag = make("em", "tag"), name = make("span", "name"), pay = make("b"), under = make("span", "under"), end = make("span"), gift = make("span");
    name.id = `job-${pack ? "pier" : "log"}-${id}`; // 단추가 어느 의뢰의 것인지 들려준다
    line.append(tag, name, pay);
    under.append(end, gift);
    fold.append(line, under);
    const hand = actButton("hand", () => env.act({ type: "hand", job: id }));
    hand.className = "act";
    // 펼친 자리
    const more = make("div", "about"), ask = make("p"), facts = make("p", "facts"), from = make("span"), where = make("span");
    const side: Row["side"] = job.side === undefined ? null : [make("span", "up"), make("span", "down")];
    facts.append(from, where, ...(side ?? []));
    const goMap = map === undefined ? null : actButton("map", () => map(job));
    const abandon = actButton("abandon", () => {
      // 첫 누름은 확인, 두 번째에 보낸다. 묻는 글을 읽을 새도 없이 이어 누른 것은 넘긴다.
      if (armed === id && Date.now() - armedAt < SURE_MS) return;
      armed = armed === id ? null : id;
      armedAt = Date.now();
      again();
      if (armed === null) env.act({ type: "abandon", job: id });
    });
    abandon.className = "act quiet";
    more.append(ask, facts);
    if (goMap !== null) { goMap.className = "act quiet"; more.append(goMap); }
    more.append(abandon);
    for (const btn of [hand, goMap, abandon]) btn?.setAttribute("aria-describedby", name.id);
    box.append(fold, hand, more);
    row = { el: box, id, fold, tag, name, pay, end, gift, hand, more, ask, from, where, side, map: goMap, abandon };
    rows.set(id, row);
    return row;
  }

  function update(v: View, online: boolean): number {
    lastV = v;
    lastOnline = online;
    const copy = env.copy, { T, cat, FACTION_TEXT } = copy, P = T.port, J = T.jobs;
    const list = jobRows(v), ids = list.map((r) => r.job.id);
    if (!online || (armed !== null && !ids.includes(armed)) || v.port === null) armed = null;
    if (opened !== null && !ids.includes(opened)) opened = null;
    for (const r of list) {
      const { job, state } = r, row = rowOf(job), open = opened === job.id;
      row.el.dataset.state = state.k;
      row.tag.textContent = J.state[state.k];
      row.name.textContent = jobName(copy, r);
      row.pay.textContent = P.won(job.pay); // 삯은 태운 선원에 따라 달라진다
      row.end.textContent = endOf(v, copy, r);
      row.gift.textContent = giftText(v, job, copy);
      row.gift.className = "tag want";
      row.gift.hidden = job.gift === null;
      row.fold.setAttribute("aria-expanded", String(open));
      row.hand.hidden = state.k !== "hand";
      row.hand.textContent = P.hand;
      row.hand.disabled = !online;
      row.more.hidden = !open;
      if (!open) continue;
      row.ask.textContent = cat.jobs.find((t) => t.id === job.text)?.ask ?? "";
      row.ask.hidden = row.ask.textContent === "";
      if (row.side !== null && job.side !== undefined) {
        row.side[0].textContent = P.likes(FACTION_TEXT[job.side.up].name);
        row.side[1].textContent = P.dislikes(FACTION_TEXT[job.side.down].name);
      }
      if (row.map !== null) row.map.textContent = J.toMap;
      row.from.textContent = J.from(portName(v, copy, job.from));
      row.where.textContent = jobWhere(v, copy, job);
      row.abandon.hidden = v.port === null; // 바다에서 그만두어도 현상금의 상대는 만난다. 항구에서만 그만둔다
      row.abandon.disabled = !online;
      row.abandon.textContent = armed === job.id ? P.abandonSure : P.abandon;
    }
    // 보던 의뢰가 없어지면 초점은 그 자리에 온 줄(묶음이면 그 단추)로, 남은 줄이 없으면 head로 옮긴다.
    const held = [...el.children].findIndex((c) => c.contains(document.activeElement));
    const now = list.filter((r) => r.state.k === "hand"), rest = list.filter((r) => r.state.k !== "hand");
    group.hidden = !pack || rest.length === 0;
    if (!group.hidden) {
      const first = rest.find((r) => r.state.k === "gather") ?? rest[0]; // 여기서 살 수도 있으니 모자란 것을 먼저 보인다
      const others = rest.filter((r) => r !== first), errand = others.some((r) => r.job.kind === "errand"), n = others.length - Number(errand); // 심부름은 세 개까지 맡는 의뢰에 들지 않는다
      groupText.textContent = `${T.log.count(P.mine, v.jobs.length, RULES.jobsMax)} · ${J.brief(jobName(copy, first), n)}${errand ? ` · ${T.hold.errand}` : ""}`;
      groupMark.textContent = spread ? "▲" : "▼"; // 편 것인지는 aria-expanded가 말한다
      group.setAttribute("aria-expanded", String(spread));
    }
    syncRows(el, [...now.map((r) => rowOf(r.job).el), ...(group.hidden ? [] : [group]), ...(spread || !pack ? rest.map((r) => rowOf(r.job).el) : [])]);
    const spotNow = document.activeElement;
    if (held >= 0 && !el.contains(spotNow)) {
      const next = el.children[Math.min(held, el.children.length - 1)], btn = next === group ? group : next?.querySelector("button");
      if (btn) btn.focus({ preventScroll: true });
      else focusOn(head());
    } else if (held >= 0 && spotNow?.closest("[hidden]")) spotNow.closest("[data-job]")?.querySelector("button")?.focus({ preventScroll: true }); // 누르던 단추만 숨었다
    for (const id of rows.keys()) if (!ids.includes(id)) rows.delete(id);
    return list.length;
  }

  return {
    el, update,
    show(id) {
      opened = id;
      spread = true;
      again();
      rows.get(id)?.el.scrollIntoView?.({ block: "nearest" });
    },
    leave() { armed = null; again(); },
  };
}
