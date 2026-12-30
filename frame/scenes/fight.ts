import { habitOf } from "../../shared/game/fight";
import { seaOf } from "../../shared/game/hints";
import { CREW, MOVES, RULES, SKILLS } from "../../shared/game/rules";
import type { CrewId, Move, Side, Skill, View } from "../../shared/schema";
import type { Env, Scene } from "../app";
import type { Copy } from "../copy";
import { drawFight, type Blow, type FightArt } from "../draw/fight";
import { lightNow } from "../draw/light";
import { isSaver } from "../draw/screen";
import { blow as breeze, newWind } from "../draw/sea";
import { lookOf } from "../draw/ship";
import { mountStage, overlap } from "../draw/stage";
import { icon, type IconName } from "../draw/icons";
import { actButton, gotLines, make, sayBox, syncRows, topBar } from "./bits";

type FightView = NonNullable<NonNullable<View["sea"]>["fight"]>;
type FightCopy = Copy["T"]["fight"];
const SIDES = ["hull", "sail", "crew"] as const;
const MEND_SIDES = ["hull", "sail"] as const;
const ICON: Record<keyof Side, IconName> = { hull: "heart", sail: "sail", crew: "crew" };
const BLOW_MS = 600, TRICK_MS = 1_100; // 한 수와 재주가 그림에 보이는 시간
const TWICE_MS = 500; // 이 안에 다시 누르면 두 번 누른 것이다

/** 못 하는 까닭. 할 수 있으면 null. */
function whyNot(F: FightCopy, f: FightView, m: Move): string | null {
  if (f.can.includes(m)) return null;
  if (m === "chain") return F.why.far;
  if (m === "grape" || m === "board") return F.why.near;
  if (m === "mend") return F.why.mends;
  if (f.me.sail <= 0) return F.why.sail;
  return m === "close" ? F.why.nearest : F.why.farthest;
}
/** 이어서 하면 약해지는 행동의 귀띔. */
function againNote(F: FightCopy, f: FightView, m: Move): string | null {
  if (f.mine !== m) return null;
  if (m === "iron" || m === "chain" || m === "grape") return F.again.half;
  return m === "dodge" ? F.again.dodge : m === "board" ? F.again.board : null;
}
const skillOf = (m: Move): Skill | null => SKILLS.find((s) => s === m) ?? null;
type Change = [keyof Side, number];
function changes(h: Partial<Side>, sides: readonly (keyof Side)[] = SIDES): Change[] {
  const out: Change[] = [];
  for (const k of sides) {
    const n = h[k] ?? 0;
    if (n > 0) out.push([k, n]);
  }
  return out;
}
/** 맞은 만큼을 그리는 동안에는 이미 만든 글만 쓴다. */
function lossesOf(F: FightCopy, h: Side): string[] {
  const out: string[] = [];
  for (const k of SIDES) if (h[k] > 0) out.push(F.damage(F.side[k], h[k]));
  return out;
}
/** 재주를 쓰면 보이는 행동대로일 때 벌어질 일. */
function aidNotes(F: FightCopy, f: FightView, m: Skill): Note[] {
  const g = f.guess[m], out: Note[] = [];
  if (g === undefined) return out;
  const gains = g.mend === undefined ? [] : changes(g.mend), give = changes(g.them), take = changes(g.me);
  if (gains.length > 0) out.push({ by: gains, repair: true });
  if (give.length > 0) out.push({ who: F.foe, by: give });
  out.push(take.length > 0 ? { who: F.we, by: take } : F.safe);
  if (m === "bribe") out.push(F.stunned(F.foe));
  // 우리만 돛을 잃으면 바람은 상대 편이 된다.
  const sailless = f.me.sail - g.me.sail <= 0 && f.them.sail - g.them.sail > 0;
  // 쏙 빠지기는 큰 포격과 올라타기를 피할 때, 그리고 상대 편 바람에서 포격을 피할 때 바람을 가져온다.
  const slips = f.shown === "heavy" || f.shown === "board" || (f.wind < 0 && (f.shown === "iron" || f.shown === "chain" || f.shown === "grape"));
  if (m === "tack" || (m === "slip" && slips)) out.push(sailless ? F.windNone : F.windUs);
  if (m === "haul") out.push(F.moreLoot);
  return out;
}
/** 마지막 싸움에서 짐을 빼앗겼나. */
function robbed(v: View): boolean {
  const e = v.log.findLast((x) => x.k === "fight");
  return e?.k === "fight" && (e.got?.lost ?? 0) > 0;
}
/** 단추에 붙는 한 줄. 글이거나, 앞말과 그림 붙은 수(선체·돛·선원의 늘고 줄 것)다. */
type Note = string | { who?: string; by: Change[]; repair?: boolean; tail?: string };
/** 단추에 붙는 글: 못 하는 까닭이나, 보이는 행동대로일 때 주고받을 것. */
function notesOf(F: FightCopy, f: FightView, m: Move): Note[] {
  const why = whyNot(F, f, m);
  if (why !== null) return [why];
  const out: Note[] = [], g = f.guess[m], again = againNote(F, f, m);
  if (m === "close") out.push(F.nearer);
  if (m === "open") out.push(F.farther);
  if (m === "mend") {
    const gains = g?.mend === undefined ? [] : changes(g.mend, MEND_SIDES);
    if (gains.length > 0) out.push({ by: gains, repair: true, tail: F.mends(f.mends) });
    else out.push(F.mendNone, F.mends(f.mends));
  }
  if (g !== undefined) {
    const give = changes(g.them), take = changes(g.me);
    if (give.length > 0) out.push({ who: F.foe, by: give });
    if (take.length > 0) out.push({ who: F.we, by: take });
    else if (m === "dodge") out.push(F.safe);
  }
  if (again !== null) out.push(again);
  return out;
}

/** 그림과 수. 그림의 이름은 화면을 읽는 기기에 글로 들린다. */
function mark(F: FightCopy, k: keyof Side, n: number, repair: boolean): HTMLElement {
  const el = make("span", "mark"), value = make("span", "", repair ? F.gain(n) : F.loss(n));
  value.setAttribute("aria-hidden", "true");
  el.append(icon(ICON[k], 10), make("i", "sr", repair ? F.repair(F.side[k], n) : F.damage(F.side[k], n)), value);
  return el;
}
function noteLine(F: FightCopy, n: Note): HTMLElement {
  if (typeof n === "string") return make("span", "", n);
  const el = make("span", "", n.who === undefined ? "" : `${n.who} `);
  for (const [k, by] of n.by) el.append(mark(F, k, by, n.repair === true));
  if (n.tail !== undefined) el.append(` ${n.tail}`);
  return el;
}

/** 해상 전투. 상대가 다음 수를 예고하고, 하나를 고르면 둘이 함께 벌어진다. */
export function fightScene(): (env: Env) => Scene {
  return (env: Env): Scene => {
    const el = make("section", "scene");
    el.dataset.scene = "fight";
    const canvas = document.createElement("canvas"), hud = topBar([]);
    const panel = make("div", "panel"), body = make("div", "body");
    panel.append(body);

    // ── 두 배의 형편: 그림 위, 저마다의 배 쪽에 얹는다. 글 상자는 고를 것에만 쓴다 ──
    const sides = make("div", "sides");
    const row = (who: "me" | "them") => {
      const line = make("div", "side"), name = make("b");
      line.dataset.side = who;
      line.append(name);
      const cells = SIDES.map((k) => {
        const box = make("span"), label = make("small"), n = make("strong"), minus = make("em", "down");
        box.append(icon(ICON[k], 20), label, n, minus);
        line.append(box);
        return { k, label, n, minus };
      });
      sides.append(line);
      return (F: FightCopy, title: string, now: Side, hit: Side | null, languageChanged: boolean): void => {
        name.textContent = title;
        for (const c of cells) {
          if (languageChanged) c.label.textContent = `${F.side[c.k]} `;
          c.n.textContent = String(now[c.k]);
          c.minus.textContent = hit !== null && hit[c.k] > 0 ? ` ${F.loss(hit[c.k])}` : "";
        }
      };
    };
    const me = row("me"), them = row("them");
    const place = make("span", "place"), did = make("p", "dim did");
    hud.el.append(place);
    // ── 선원의 재주: 그림의 하늘에 얼굴로 얹는다. 누르면 무엇을 하는지 먼저 보이고, [쓰기]를 눌러야 쓴다 ──
    const aids = make("div", "aids"), aidRow = make("div", "faces"), card = make("div", "aid"), cardText = make("div", "mid"), cardName = make("b"), cardWhat = make("span"), cardNotes = make("small");
    aids.setAttribute("role", "group");
    let chosen: Skill | null = null;
    const use = actButton("aid", () => { const m = chosen; if (m !== null) fire(() => env.act({ type: "fight", move: m })); });
    use.className = "act";
    cardText.append(cardName, cardWhat, cardNotes);
    card.append(cardText, use);
    aids.append(aidRow, card);
    type AidRow = { btn: HTMLButtonElement; label: HTMLElement; face: HTMLImageElement | null; copyRevision: number };
    const aidBtns = new Map<CrewId, AidRow>();
    function aidButton(id: CrewId): AidRow {
      const btn = make("button", "face"), label = make("i", "sr"), skill = CREW[id].skill;
      btn.dataset.aid = skill;
      btn.append(label);
      btn.addEventListener("click", () => { chosen = chosen === skill ? null : skill; if (lastAids !== null) showAids(...lastAids); });
      return { btn, label, face: null, copyRevision: -1 };
    }
    let lastAids: [View, FightView, boolean] | null = null, placed: Skill | null = null;
    /** 탄 선원의 얼굴. 이미 썼거나 풀이 죽어 못 쓰는 사람은 흐리게 남는다. */
    function showAids(v: View, f: FightView, online: boolean): void {
      const { T: { fight: F }, CREW_TEXT, SKILL_TEXT } = env.copy;
      lastAids = [v, f, online];
      const aboard = f.end !== null ? [] : v.crew.filter((m) => m.aboard);
      aids.hidden = aboard.length === 0;
      if (chosen !== null && !f.can.includes(chosen)) chosen = null;
      syncRows(aidRow, aboard.map(({ id }) => {
        let row = aidBtns.get(id);
        if (row === undefined) aidBtns.set(id, (row = aidButton(id)));
        const skill = CREW[id].skill, art = row.face === null ? env.art(`face-${id}`) : null;
        if (art !== null) { row.face = make("img"); row.face.alt = ""; row.face.src = art.src; row.btn.prepend(row.face); }
        if (row.copyRevision !== env.copyRevision) {
          row.copyRevision = env.copyRevision;
          row.label.textContent = F.skillLabel(CREW_TEXT[id].name, F.move[skill]);
        }
        row.btn.disabled = !online || !f.can.includes(skill);
        row.btn.setAttribute("aria-expanded", String(chosen === skill));
        return row.btn;
      }));
      card.hidden = chosen === null;
      if (chosen === null) { placed = null; return; }
      const skill = chosen, who = aboard.find((m) => CREW[m.id].skill === skill);
      cardName.textContent = who === undefined ? F.move[skill] : F.skill(CREW_TEXT[who.id].name, F.move[skill]);
      cardWhat.textContent = SKILL_TEXT[skill];
      cardNotes.replaceChildren(...aidNotes(F, f, skill).map((note) => noteLine(F, note)));
      use.disabled = !online;
      if (placed !== skill) { placed = skill; aids.append(card); }
      keepClear();
    }
    /** 카드가 두 배의 형편을 덮으면 글 상자 맨 위로 옮긴다. 펴 둔 동안 알림이 뜨거나 창이 낮아질 수도 있어 그릴 때마다 본다. 한 번 옮기면 접을 때까지 그대로다. */
    function keepClear(): void {
      if (placed === null || card.parentElement !== aids) return;
      if (card.getBoundingClientRect().bottom > sides.getBoundingClientRect().top) {
        const held = card.contains(document.activeElement);
        panel.insertBefore(card, body);
        if (held && !use.disabled && document.activeElement !== use) use.focus({ preventScroll: true });
      }
    }
    panel.prepend(sides); // 글 상자 바로 위의 물에 뜬다. 읽는 순서도 행동보다 앞이다
    el.append(canvas, hud.el, aids, panel);

    // ── 갑판장의 예고와 처음 하는 사람을 위한 한 줄 ──
    const lead = make("p", "lead"), next = make("p", "omen"), bosun = sayBox(env);
    bosun.el.classList.add("tight");
    bosun.el.lastElementChild!.prepend(next); // 다음 수와 그 귀띔을 얼굴 곁에 함께 둔다
    const title = make("h2"), lines = make("div");

    // ── 행동 ──
    let tappedAt = -Infinity;
    /** 답이 금세 와도 두 번 누른 것이 두 수가 되지 않게 한다. */
    function fire(go: () => boolean): void {
      const now = Date.now();
      if (now - tappedAt < TWICE_MS) return;
      if (go()) tappedAt = now;
    }
    const once = (go: () => boolean) => (): void => fire(go);
    const moves = make("div", "moves");
    const btns = MOVES.map((m) => {
      const btn = make("button", "act"), label = make("span"), notes = make("small");
      btn.dataset.move = m;
      btn.append(label, notes);
      btn.addEventListener("click", once(() => env.act({ type: "fight", move: m })));
      moves.append(btn);
      return { m, btn, label, notes, sig: "" };
    });
    const mate = actButton("mate", once(() => env.act({ type: "mate" })));
    mate.className = "act quiet";
    const mateLabel = make("span"), mateNote = make("small");
    mate.append(mateLabel, mateNote);
    moves.append(mate); // 아홉 번째 칸
    const go = actButton("fightSeen", once(() => env.act({ type: "fightSeen" })));
    go.className = "act";
    const acts = make("div", "acts");
    acts.append(moves, go);
    body.append(lead, title, bosun.el, did, lines, acts);

    // ── 그림 ──
    const air = newWind();
    let art: FightArt | null = null, blow: Blow | null = null, since: number | null = null;
    const stop = mountStage(canvas, el, panel, "rest", (g, ms) => {
      keepClear();
      if (art === null) return;
      breeze(air, true, ms, isSaver());
      if (blow !== null && since === null) since = ms;
      const p = since === null ? 1 : (ms - since) / (blow?.crew === undefined ? BLOW_MS : TRICK_MS);
      if (p >= 1 || isSaver()) { blow = null; since = null; }
      const low = ((overlap() + sides.offsetHeight) * canvas.height) / Math.max(1, canvas.offsetHeight);
      drawFight(g, env.art, art, ms, air, blow, p, low);
    });

    let last: { turn: number; range: 0 | 1 | 2 } | null = null; // 새 수가 왔을 때만 그림이 벌어진다
    let resultSig = "", copyRevision = -1;

    function showEnd(v: View, f: FightView, to: string): void {
      const copy = env.copy, { T, cat, PART_TEXT, LINES } = copy;
      const at = v.log.map((e) => e.k).lastIndexOf("fight"), log = v.log[at], got = log?.k === "fight" ? (log.got ?? {}) : {};
      const fled = f.end !== "win" && v.jobs.some((j) => j.kind === "hunt" && j.foe === f.foe && j.to === to);
      // 이긴 자리에서 끝난 현상금은 싸움 바로 뒤에 적힌다.
      const hunts = at < 0 ? [] : v.log.slice(at + 1).flatMap((e) => (e.k === "job" ? [{ pay: e.pay ?? 0, thanks: cat.jobs.find((j) => j.id === e.text)?.thanks ?? "" }] : []));
      const sig = JSON.stringify([copyRevision, f.foe, f.end, got, fled, hunts]);
      if (sig === resultSig || f.end === null) return;
      resultSig = sig;
      title.textContent = T.fight.end[f.end];
      const out = [...hunts.flatMap((h) => (h.thanks === "" ? [T.port.bounty(h.pay)] : [T.port.bounty(h.pay), h.thanks])), ...gotLines(v, copy, got)];
      if (got.part !== undefined) out.push(T.sea.part(PART_TEXT[got.part].name));
      if (got.part === "gun-red") out.push(LINES.redCannon);
      if (fled) out.push(LINES.fled);
      lines.replaceChildren(...out.map((s) => make("p", "dim", s)));
    }

    function update(v: View, online: boolean): void {
      const s = v.sea, f = s?.fight ?? null;
      if (s === null || f === null) return;
      const { cat, T, LINES } = env.copy, F = T.fight;
      const languageChanged = copyRevision !== env.copyRevision;
      if (languageChanged) {
        copyRevision = env.copyRevision;
        aids.setAttribute("aria-label", F.aids);
        use.textContent = F.use;
        mateLabel.textContent = F.mate;
        go.textContent = F.go;
        for (const b of btns) b.label.textContent = F.move[b.m];
      }
      const foe = cat.foes.find((x) => x.id === f.foe), name = foe?.name ?? f.foe, over = f.end !== null;
      hud.title(name, F.turn(Math.min(RULES.fight.turns, f.turn + (over ? 0 : 1)), RULES.fight.turns));
      me(F, F.us, f.me, f.hits?.me ?? null, languageChanged);
      them(F, name, f.them, f.hits?.them ?? null, languageChanged);
      place.textContent = F.conditions(F.range[f.range], f.wind > 0 ? F.wind.us : f.wind < 0 ? F.wind.them : F.wind.none);
      did.hidden = over || f.mine === null || f.last === null;
      did.textContent = f.mine === null || f.last === null ? "" : F.did(F.move[f.mine], f.mine === "bribe" ? F.stun : F.foeMove[f.last]);
      showAids(v, f, online);
      mateNote.textContent = f.aids.length > 0 ? F.mateBare : F.mateNote; // 부선장은 선원의 재주를 쓰지 않는다

      // 첫 전투에는 하는 법을 한 수에 한 줄씩, 다음부터는 첫 수에 만났을 때의 말을 보인다.
      // 선원을 처음 태운 뒤의 첫 전투에는 재주를 쓰는 법도 알린다. 모두 풀이 죽었거나 다 썼으면 말하지 않는다.
      const first = !v.log.some((e) => e.k === "fight"), hired = v.log.findIndex((e) => e.k === "crew"), skill = f.aids.length > 0 && hired !== -1 && !v.log.slice(hired).some((e) => e.k === "fight");
      const tip = over ? undefined : first ? [LINES.fight, LINES.again, f.aids.length > 0 ? LINES.mate : LINES.mateAlone, ...(skill ? [LINES.skill] : [])][f.turn] : f.turn === 0 ? (skill ? LINES.skill : foe?.meet) : undefined;

      next.hidden = over;
      next.textContent = F.next(F.foeMove[f.shown]);
      // 속임수를 쓰는 상대의 막기에는 늘 낌새를 붙인다. 진짜인지는 화면도 모른다.
      const feint = f.shown === "brace" && habitOf(f.foe, f.turn).feint > 0;
      // 한 줄 귀띔은 다음 수의 이야기 자리에 넣어 글 상자가 높아지지 않게 한다. 낌새는 빠뜨리면 안 되니 그때만 둘 다 보인다.
      const both = tip !== undefined && feint;
      lead.hidden = !both;
      if (both && lead.textContent !== tip) lead.textContent = tip;
      bosun.set("face-bosun", T.port.bosun, foe === undefined ? "" : f.end !== null ? foe[f.end === "lose" && !robbed(v) ? "bare" : f.end] : feint ? `${foe.tell.brace} ${foe.hint}` : (tip ?? foe.tell[f.shown]));

      title.hidden = lines.hidden = !over;
      if (over) showEnd(v, f, s.to);
      const held = el.contains(document.activeElement) && document.activeElement instanceof HTMLButtonElement ? document.activeElement : null;
      moves.hidden = over;
      go.hidden = !over;
      for (const b of btns) {
        const can = f.can.includes(b.m), notes = notesOf(F, f, b.m), sig = JSON.stringify(notes);
        b.btn.disabled = !online || !can;
        if (!languageChanged && sig === b.sig) continue;
        b.sig = sig;
        b.notes.replaceChildren(...notes.map((note) => noteLine(F, note)));
      }
      mate.disabled = go.disabled = !online;
      // 누른 단추가 막히거나 숨으면 초점을 이어 준다. 끊긴 동안에는 그대로 둔다.
      if (online && held !== null && (held.disabled || held.closest("[hidden]") !== null)) (over ? go : (btns.find((b) => !b.btn.disabled)?.btn ?? mate)).focus({ preventScroll: true });
      if (over && last !== null && last.turn !== f.turn) body.scrollTop = 0; // 끝난 수에는 결과가 먼저 보인다

      if (isSaver()) {
        // 그림이 같으면 다음 장이 없으므로 끝난 수의 연출을 여기에서 비운다.
        blow = null;
        since = null;
      } else if (last !== null && f.turn > last.turn && f.hits !== null && f.mine !== null && f.last !== null) {
        const skill = skillOf(f.mine), who = v.crew.find((m) => m.aboard && CREW[m.id].skill === skill);
        blow = { mine: f.mine, ...(who === undefined ? {} : { crew: who.id }), theirs: f.last, hits: f.hits, from: last.range,
          losses: { me: lossesOf(F, f.hits.me), them: lossesOf(F, f.hits.them) } };
        since = null;
      } else if (languageChanged && blow !== null) {
        blow.losses = { me: lossesOf(F, blow.hits.me), them: lossesOf(F, blow.hits.them) };
      }
      last = { turn: f.turn, range: f.range };
      art = { foe: f.foe, ship: { ...lookOf(v), hull: f.me.hull }, range: f.range, wind: f.wind, region: seaOf(v), light: lightNow(v, seaOf(v)), foeHull: f.them.hull, end: f.end };
    }

    return { el, update, picture: () => art, destroy: stop };
  };
}
