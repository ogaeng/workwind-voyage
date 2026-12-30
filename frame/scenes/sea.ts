import type { Catalog, EventText, Outcome } from "../../shared/content/types";
import { type ChoiceNote, choiceNotes, LAND_ROUND } from "../../shared/game/events";
import { LAST_ISLE } from "../../shared/game/names";
import { CREW, RULES } from "../../shared/game/rules";
import { moreTales, seaOf } from "../../shared/game/hints";
import { dueAt } from "../../shared/game/jobstate";
import type { GoodId, Got, View } from "../../shared/schema";
import type { Env, Scene } from "../app";
import { bondOf } from "../../shared/game/bond";
import { lightNow } from "../draw/light";
import { lookOf, type ShipLook } from "../draw/ship";
import { blow, drawSea, newWind, type SeaState } from "../draw/sea";
import { isSaver, repaint } from "../draw/screen";
import { mountStage } from "../draw/stage";
import { wipe } from "./motion";
import { actButton, goodPic, gotLines, make, miniShip, placeName, portName, sayBox, syncRows, topBar } from "./bits";
import { briefOf } from "./jobs";
import { firstButton, nameHere, namingBox } from "./naming";
import { captainAt } from "./offmap";

const MIN_MS = 60_000;
const READ_MS = 20_000; // 고른 결과를 읽을 틈. 그 안에 새 사건이 열리면 결과를 먼저 보인다
const TWICE_MS = 500; // 이 안에 다시 누르면 두 번 누른 것이다
const NEW_SHIP: ShipLook = { dye: null, grade: 1, ship: "plain", sail: "sail-plain", hold: "hold-plain", plate: "plate-plain", gun: "gun-plain", hull: RULES.hullMax, found: 0, fog: false };

type SeaView = NonNullable<View["sea"]>;
type SeaEvent = SeaView["events"][number];

/** 사건 글에서 고른 결과. 없으면 null. */
function outcomeOf(cat: Catalog, ev: SeaEvent): Outcome | null {
  const text = cat.events.find((e) => e.id === ev.id);
  if (text === undefined || ev.choice === null || ev.outcome === null) return null;
  const outcome: Outcome | undefined = text.choices[ev.choice]?.outcomes[ev.outcome];
  return outcome ?? null;
}

export function seaScene(): (env: Env) => Scene {
  const wind = newWind(); // 해도나 일지를 보고 와도 바다가 이어진다
  /** 이번 항해에서 지난 일. 해도를 보거나 싸우고 와도 이어진다. seen: 화면에 온 사건, done: 끝난 사건을 끝난 차례로, reading: 결과를 읽는 중인 사건, at: 고른 결과가 화면에 온 때, leaving: 탐사에서 고르지 않고 입항하기를 눌렀다. */
  let trail: { trip: string; seen: number[]; done: number[]; reading: number | null; at: number; leaving: boolean } = { trip: "", seen: [], done: [], reading: null, at: -Infinity, leaving: false };
  return (env: Env): Scene => {
    // ── 뼈대 ──
    const el = document.createElement("section");
    el.className = "scene";
    el.dataset.scene = "sea";
    const canvas = document.createElement("canvas");
    const hud = topBar([{ icon: "coin", label: "" }, { icon: "heart", label: "" }]);
    const panel = document.createElement("div");
    panel.className = "panel";
    const body = document.createElement("div");
    body.className = "body";
    panel.append(body);
    el.append(canvas, hud.el, panel);

    // ── 뱃길: 배와 사건 자리 ──
    const way = document.createElement("div");
    way.className = "way";
    way.dataset.way = "";
    const mini = miniShip(env, 30, 26), ship = mini.el;
    body.append(way);
    const marks = new Map<number, HTMLElement>();

    // ── 갑판장의 말과 알림 줄들 ──
    const bosun = sayBox(env);
    const tipLine = document.createElement("p");
    tipLine.className = "dim";
    tipLine.hidden = true;
    const shortLine = document.createElement("p");
    shortLine.className = "dim";
    shortLine.hidden = true;
    const tailLine = document.createElement("p");
    tailLine.className = "dim";
    tailLine.hidden = true;
    const calmLine = make("p", "calm");
    calmLine.hidden = true;
    // 닿기를 기다리는 동안: 도착하면 끝나는 의뢰와 실은 짐. 사건이 열리면 선택에 자리를 내준다.
    const todo = make("div", "todo");
    todo.dataset.todo = "";
    const todoJobs = make("p");
    const cargo = make("div", "cargo"), cargoHost = make("div", "goods"), cargoLabel = make("span", "dim");
    cargo.append(cargoLabel, cargoHost);
    todo.append(todoJobs, cargo);
    const cargoPics = new Map<GoodId, { el: HTMLElement; label: HTMLElement; update(have: number): void }>();
    function syncTodo(v: View, to: string, open: boolean): void {
      const { T, GOOD_TEXT } = env.copy;
      const rows = dueAt(v, to);
      const held = (Object.keys(GOOD_TEXT) as GoodId[]).filter((good) => (v.goods[good] ?? 0) > 0);
      todo.hidden = open || (rows.length === 0 && held.length === 0);
      todoJobs.hidden = rows.length === 0;
      todoJobs.textContent = rows.length === 0 ? "" : T.jobs.onEnter(briefOf(env.copy, rows));
      cargo.hidden = held.length === 0;
      syncRows(cargoHost, held.map((good) => {
        let pic = cargoPics.get(good);
        if (pic === undefined) {
          pic = { ...goodPic(env, good), label: make("i", "sr") };
          pic.el.prepend(pic.label);
          cargoPics.set(good, pic);
        }
        const name = GOOD_TEXT[good].name;
        if (pic.el.title !== name) {
          pic.el.title = name;
          pic.label.textContent = `${name} `;
        }
        pic.update(v.goods[good] ?? 0);
        return pic.el;
      }));
    }
    body.append(bosun.el, tipLine, calmLine, shortLine, tailLine);

    // ── 결과와 단추 ──
    const resultHost = document.createElement("div");
    const acts = document.createElement("div");
    acts.className = "acts";
    /** 탐사에서 찍은 자리에 닿았는데 아직 고르지 않은 사건. */
    const openLand = (v: View | null): SeaEvent | undefined => (v?.sea?.explore === undefined ? undefined : v.sea.events.find((e) => e.state === "open" && env.copy.cat.events.find((t) => t.id === e.id)?.kind === "land"));
    // 고르지 않은 탐사는 한 바퀴 돈 것으로 친다. 섬을 찾은 순간을 놓치지 않게 그 결과부터 보이고, 다시 누르면 들어간다.
    const enterBtn = actButton("enter", () => {
      if (Date.now() - trail.at < TWICE_MS) return; // 두 번 누른 것이 막 온 결과를 건너뛰지 않게 한다
      const land = openLand(lastV);
      if (land === undefined) env.act({ type: "enter" });
      else if (env.act({ type: "choose", event: land.index, choice: LAND_ROUND })) trail.leaving = true;
    });
    enterBtn.className = "act";
    const passing = make("small"), enterLabel = make("span"); // 고르지 않은 사건은 들어가면 사라진다
    enterBtn.append(enterLabel);
    enterBtn.hidden = true;
    // 넷째 꿈의 선장은 찾은 곳에 이름을 짓는다. 그림이 줄지 않게, 제목 옆의 단추를 누르면 글과 자리를 바꾼다.
    let naming = false;
    const nameBox = namingBox(env, { later: () => { naming = false; again(); (resultHost.querySelector<HTMLElement>('[data-act="nameOpen"]') ?? (enterBtn.hidden ? resultHost.querySelector<HTMLElement>("h2") : enterBtn))?.focus({ preventScroll: true }); } });
    const nameOpen = actButton("nameOpen", () => { naming = true; again(); firstButton(nameBox.el)?.focus({ preventScroll: true }); });
    nameOpen.className = "small";
    const again = (): void => { if (lastV !== null) update(lastV, lastOnline); };
    body.append(resultHost, nameBox.el, todo, acts);

    // 사건이 둘 다 열려 있을 때 하나를 고르면, 그 결과를 읽고 나서 다음 사건으로 넘어간다.
    let lastV: View | null = null, lastOnline = true;
    const nextBtn = make("button", "act");
    nextBtn.dataset.next = "";
    nextBtn.addEventListener("click", () => {
      trail.reading = null;
      again();
      if (isSaver()) repaint(); // 글 높이가 같아도 결과 그림에서 다음 사건 그림으로 넘어간다.
      choiceBtns.find((b) => !b.disabled)?.focus({ preventScroll: true });
    });

    // 선택 단추는 사건 글이 같은 동안 그대로 둔다(초점이 사라지지 않게).
    let foundId: string | null = null;
    let choiceSig = "";
    let choiceId = "";
    let choiceBtns: HTMLButtonElement[] = [];
    let choiceEvent = 0;
    let resultSig = "";
    let discovery: { id: string; head: HTMLElement; title: HTMLElement; count: HTMLElement; text: HTMLElement } | null = null;
    let copyRevision = -1;
    let seen = false;
    let art: SeaState = { share: 0, blowing: false, light: "day", region: "near", event: null, scene: null, ship: NEW_SHIP, bond: 1, step: 0 };
    const stop = mountStage(canvas, el, panel, "rest", (g, ms) => {
      blow(wind, art.blowing, ms, isSaver());
      drawSea(g, env.art, art, ms, wind);
    });

    function syncMarks(events: SeaEvent[], lengthMs: number): void {
      const nodes: HTMLElement[] = [ship];
      for (const e of events) {
        let m = marks.get(e.index);
        if (m === undefined) {
          m = document.createElement("i");
          m.dataset.event = String(e.index);
          marks.set(e.index, m);
        }
        m.style.left = `${Math.round((e.atMs / Math.max(1, lengthMs)) * 100)}%`;
        nodes.push(m);
      }
      // 사라진 사건의 자리는 치운다.
      for (const [index, m] of [...marks]) {
        if (!events.some((e) => e.index === index)) {
          m.remove();
          marks.delete(index);
        }
      }
      syncRows(way, nodes);
    }

    /** 선원에게 맡기는 선택이면 맡을 선원. 그 직책이 타고 있지 않으면 null이고, 아무나 하는 선택이면 undefined다. */
    const mateFor = (v: View, c: EventText["choices"][number]): string | null | undefined => {
      if (c.role === undefined) return undefined;
      const mate = v.crew.find((m) => m.aboard && CREW[m.id].role === c.role);
      const { T, ROLE_TEXT, CREW_TEXT } = env.copy;
      return mate === undefined ? null : T.sea.byMate(ROLE_TEXT[c.role], CREW_TEXT[mate.id].name);
    };
    /** 이 해역에 못 찾은 곳이 남았나. 한 항해에 두 번 나온 발견의 뒤쪽은 남은 곳이 없을 수 있다. */
    const moreSpots = (v: View): boolean => { const r = seaOf(v); return (r !== "near" && r !== "fog") || env.copy.cat.discoveries.filter((d) => (d.region ?? "near") === r && v.found.includes(d.id)).length < (r === "fog" ? RULES.fogFound : RULES.goalFound); };
    function syncChoices(v: View, openEv: SeaEvent | null, text: EventText | undefined, online: boolean): void {
      if (openEv === null || text === undefined) {
        choiceSig = "";
        choiceBtns = [];
        return;
      }
      const { T } = env.copy;
      const by = text.choices.map((c) => mateFor(v, c)), region = seaOf(v), more = moreTales(v), spots = moreSpots(v);
      const sig = JSON.stringify([copyRevision, openEv.id, region, more, spots, by]);
      if (sig !== choiceSig) {
        choiceSig = sig;
        const old = choiceId === openEv.id ? choiceBtns : [];
        choiceId = openEv.id;
        choiceBtns = text.choices.map((c, i) => {
          let btn = old[i];
          if (btn === undefined) {
            btn = make("button");
            btn.dataset.choice = String(i);
            btn.addEventListener("click", () => env.act({ type: "choose", event: choiceEvent, choice: i }));
          }
          btn.className = "act pick";
          btn.replaceChildren(make("span", "", c.label));
          // 치를 것과 위험과 얻을 것은 이름 아래에 조각으로. 없는 선택은 조용한 단추.
          const who = by[i], notes: (ChoiceNote | { k: "who"; text: string })[] = [...(who == null ? [] : [{ k: "who" as const, text: who }]), ...choiceNotes(T.tag, c, region, more, spots)];
          btn.hidden = who === null; // 맡길 선원이 없는 선택은 보이지 않는다
          if (notes.length > 0) {
            const small = make("small");
            notes.forEach((n, at) => {
              if (at > 0) small.append(make("i", "sr", " · ")); // 눈에는 조각 사이의 틈으로 갈린다
              small.append(make("span", n.k, n.text));
            });
            // 보급품이나 돈이 모자라 막혔으면 왜 못 누르는지, 상한 배로 싸움에 들면 그 경고를 끝에 적는다.
            const lack = make("span", "lack");
            lack.hidden = true;
            small.append(lack);
            btn.append(small);
          } else {
            btn.classList.add("quiet");
          }
          // 다시 만난 사건이면 지난번에 고른 선택에 작게 적는다. 조각이 없는 선택은 그때만 줄이 생긴다.
          const was = make("span", "was");
          was.hidden = true;
          (btn.querySelector("small") ?? btn.appendChild(make("small", "only"))).append(was);
          return btn;
        });
      }
      choiceEvent = openEv.index;
      const rich = RULES.region[seaOf(v)].rich;
      // 일지에 남은 항해 가운데 가장 최근에 이 사건에서 고른 것. 싸움을 연 선택은 일지에 남지 않아 다른 선택에 잘못 붙으니, 그런 사건에는 적지 않는다.
      const before = text.choices.some((c) => c.fight !== undefined) ? undefined : v.log.flatMap((e) => (e.k === "voyage" ? e.events.filter((x) => x.id === openEv.id) : [])).at(-1)?.choice;
      choiceBtns.forEach((btn, i) => {
        btn.disabled = !online || openEv.can[i] === false;
        const was = btn.querySelector<HTMLElement>(".was");
        if (was !== null) {
          was.hidden = before !== i;
          if (was.hidden) was.replaceChildren();
          else if (was.previousElementSibling === null) was.textContent = T.sea.was;
          else was.replaceChildren(make("i", "sr", " · "), T.sea.was); // 눈에는 조각 사이의 틈으로 갈린다
          if (was.parentElement?.classList.contains("only")) was.parentElement.hidden = was.hidden; // 조각 없는 선택에 빈 줄을 남기지 않는다
        }
        const lack = btn.querySelector<HTMLElement>(".lack"), cost = text.choices[i].cost;
        if (lack === null) return;
        // 누를 수 있어도 상한 배로 싸움에 드는 것은 미리 알린다. 출항 칸·해도와 같은 기준과 같은 말이다.
        const why = openEv.can[i] !== false ? (text.choices[i].fight !== undefined && v.hull < RULES.hullMax / 2 ? T.port.wornHull : "") : cost.supply !== undefined && v.supply < cost.supply ? T.tag.lack.supply : cost.money !== undefined && v.money < RULES.event.money[cost.money] * rich ? T.tag.lack.money : "";
        lack.hidden = why === "";
        if (why === "") lack.replaceChildren();
        else lack.replaceChildren(make("i", "sr", " · "), why); // 눈에는 조각 사이의 틈으로 갈린다
      });
    }

    function syncResult(v: View, done: SeaEvent | null): void {
      const copy = env.copy, { cat, T, PART_TEXT } = copy;
      const out = done === null ? null : outcomeOf(cat, done);
      // 이번 항해에 찾은 기록이 있어야 발견물을 보인다.
      let discId: string | null = null;
      if (out !== null && out.find) {
        // 찾은 것은 사건에 적혀 있다. 적기 전의 저장은 일지에서 찾되, 다른 사건이 찾은 것은 빼고 본다.
        const rec = [...v.log].reverse().find((e) => e.k === "found");
        const others = v.sea?.events.map((e) => e.got?.found) ?? [];
        if (done?.got?.found !== undefined) discId = done.got.found;
        else if (rec !== undefined && rec.k === "found" && rec.n === v.arrivals && !others.includes(rec.id)) discId = rec.id;
      }
      foundId = discId;
      const place = discId === null ? "" : placeName(v, copy, discId);
      const canName = discId !== null && v.naming.some((x) => x.at === discId) && nameHere(v, discId) === undefined;
      const sig = JSON.stringify([copyRevision, done === null ? null : [done.id, done.choice, done.outcome, done.got], discId, v.arrivals, v.found.length, place, canName]);
      if (sig === resultSig) return;
      resultSig = sig;
      if (out === null) {
        discovery = null;
        resultHost.replaceChildren();
        return;
      }
      const nodes: HTMLElement[] = [];
      const line = (text: string): void => { nodes.push(make("p", "dim", text)); };
      const got: Got = done?.got ?? {};
      if (!out.find) for (const text of gotLines(v, copy, got)) line(text);
      if (out.clue && got.clue === undefined) line(T.sea.got.clueKnown); // 이야기 대신 돈을 받았다
      // 찍은 자리에 섬이 없었으면 해도에 그은 것을 알린다.
      if (!out.find && cat.events.find((e) => e.id === done?.id)?.kind === "land") line(seaOf(v) === "off" ? T.offmap.drew : out.near ? T.sea.crossedNear : out.look ? T.sea.crossedAround : T.sea.crossed);
      if (out.find) {
        const disc = discId === null ? undefined : cat.discoveries.find((d) => d.id === discId);
        if (disc !== undefined) {
          if (discovery?.id !== disc.id) {
            const title = make("h2");
            title.tabIndex = -1; // 이름을 다 적으면 초점이 여기로 온다
            discovery = { id: disc.id, head: make("div", "title"), title, count: make("p", "dim"), text: make("p") };
          }
          const { head, title, count, text } = discovery;
          title.textContent = place;
          const mates = cat.discoveries.filter((d) => d.region === disc.region && v.found.includes(d.id)).length; // 그 해역에서 찾은 수
          count.textContent = T.sea.foundCount(mates, disc.region === "far" ? RULES.farFound : disc.region === "off" ? (v.offmap?.left ?? 0) + mates : disc.region === "fog" ? RULES.fogFound : RULES.goalFound);
          syncRows(head, [title, canName ? nameOpen : count]);
          text.textContent = disc.text;
          const by = v.offmap?.places.find((p) => p.id === disc.id)?.by ?? null;
          if (by !== null && by !== v.captain.n) text.prepend(make("b", "", T.offmap.by(captainAt(v, by, copy))), " · ");
          nodes.push(head, text);
          if (disc.gift.kind === "part" && got.money === undefined) line(T.sea.part(PART_TEXT[disc.gift.part].name));
        }
        // 모두 찾은 뒤의 발견은 돈으로 대신한다.
        for (const text of gotLines(v, copy, got)) line(text);
        if (disc === undefined && got.money !== undefined) line(T.sea.got.findKnown);
      }
      if (discId === null) discovery = null;
      syncRows(resultHost, nodes);
    }

    let heading = "", minutes = -1, approach = 0;
    function progress(v: View): void {
      const before = approach;
      art.share = position(v);
      if (isSaver() && art.scene === null && approach !== before) repaint();
    }

    function position(v: View): number {
      const s = v.sea;
      if (s === null) return 0;
      lastV = v;
      const left = Math.max(1, Math.ceil((s.lengthMs - s.sailedMs) / MIN_MS));
      if (!s.arrived && left !== minutes) {
        minutes = left;
        hud.title(heading, env.copy.T.port.minutes(left));
      }
      // 절전 중 수평선의 섬은 처음 보일 때와 폭이 두 칸쯤 커질 때만 그린다.
      // 120칸 커지는 마지막 20%를 최대 60단계로 나누되, 짧은 항해도 2초보다 촘촘히 그리지 않는다.
      const span = s.lengthMs / 5, elapsed = span - (s.lengthMs - s.sailedMs);
      approach = elapsed <= 0 ? 0 : Math.ceil(elapsed / Math.max(2000, span / 60));
      const share = s.lengthMs <= 0 ? 1 : Math.min(1, s.sailedMs / s.lengthMs);
      const pos = `${Math.round(share * 100)}%`;
      if (ship.style.left !== pos) ship.style.left = pos;
      return share;
    }

    function update(v: View, online: boolean): void {
      const s = v.sea;
      // 바다 자료가 없는 화면이면 아무것도 바꾸지 않는다.
      if (s === null) return;

      const copy = env.copy, { cat, T, LINES, TIPS } = copy;
      if (copyRevision !== env.copyRevision) {
        copyRevision = env.copyRevision;
        hud.labels([T.tag.gold, T.port.hullName]);
        shortLine.textContent = T.sea.short;
        calmLine.textContent = T.sea.calm;
        cargoLabel.textContent = T.sea.cargo;
        enterLabel.textContent = T.sea.enter;
        nameOpen.textContent = T.naming.open;
        nextBtn.textContent = T.fight.go;
      }
      const dest = portName(v, copy, s.to);
      // 처음 가는 곳은 이름이 길다. 이름은 줄여도 남은 시간은 잘리지 않게 이름표로 뗀다.
      if (s.arrived) hud.title(T.label.offPort(dest));
      else heading = s.last !== undefined ? T.last.title : s.explore === undefined ? T.sea.bound(dest) : seaOf(v) === "off" ? T.offmap.find : T.sea.seeking;
      minutes = -1;
      const share = position(v);
      hud.values[0].textContent = T.port.won(v.money);
      hud.values[1].textContent = T.port.of(v.hull, RULES.hullMax);

      mini.update(v);
      syncMarks(s.events, s.lengthMs);

      const waiting = s.events.find((e) => e.state === "open") ?? null;
      const held = [...choiceBtns, enterBtn].some((b) => b === document.activeElement);
      const ended = (i: number | null | undefined): SeaEvent | undefined => s.events.find((e) => e.index === i && e.state === "done");
      // 항해 도중에 처음 켰으면 이미 끝난 사건은 번호의 차례로 끝난 것으로 본다.
      const trip = `${s.from}|${s.to}|${v.arrivals}`, joined = trail.trip !== trip;
      if (joined) trail = { trip, seen: [], done: [], reading: null, at: -Infinity, leaving: false };
      trail.done = trail.done.filter((i) => ended(i) !== undefined);
      const chosen = s.events.filter((e) => e.state === "done" && !trail.done.includes(e.index));
      trail.done.push(...chosen.map((e) => e.index));
      const last = ended(trail.done.at(-1)), told = last !== undefined && outcomeOf(cat, last) !== null; // 싸움으로 끝난 사건에는 읽을 결과가 없다
      if (!joined && chosen.length > 0 && told) {
        trail.reading = last.index;
        trail.at = Date.now();
      }
      // 결과를 읽는 중에 새 사건이 막 열렸으면, 읽던 것을 덮지 않는다. 아직 안 열린 사건은 화면에 오지 않는다.
      const opened = !joined && waiting !== null && !trail.seen.includes(waiting.index);
      trail.seen = s.events.map((e) => e.index);
      if (opened && told && Date.now() - trail.at < READ_MS) trail.reading = last.index;
      if (waiting === null || ended(trail.reading) === undefined) trail.reading = null;
      const reading = trail.reading;
      lastOnline = online;
      const openEv = reading === null ? waiting : null;
      const openText = openEv === null ? undefined : cat.events.find((e) => e.id === openEv.id);
      const done = ended(reading) ?? last ?? null; // 번호가 아니라 마지막에 고른 것

      // 갑판장의 말: 열린 사건, 끝난 사건, 바람의 순서.
      let line: string;
      const doneOut = done === null ? null : outcomeOf(cat, done);
      let who: string = T.port.bosun;
      if (openText !== undefined) {
        line = openText.text;
        // 지난 항해에 만났던 사건이면 알아본다. 일지에 남은 항해만 본다. 이름 줄 옆에 두어 글 상자가 길어지지 않는다.
        const again = openText.kind in LINES.metAgain && v.log.some((e) => e.k === "voyage" && e.events.some((x) => x.id === openText.id));
        if (again) who = `${T.port.bosun} · ${LINES.metAgain[openText.kind as keyof typeof LINES.metAgain]}`;
      }
      else if (doneOut !== null) {
        // 먼 바다의 첫 섬과 마지막 섬에는 따로 할 말이 있다.
        const isle = v.isles.some((d) => d.id === done?.got?.found);
        line = isle && v.isles.length === 1 ? LINES.farFirst : isle && v.isles.length >= RULES.farFound ? LINES.farAll : doneOut.text;
        // 지도 밖의 첫 곳과 마지막 곳도 그렇다.
        const places = v.offmap?.places.filter((p) => p.found) ?? [];
        const here = places.find((p) => p.id === done?.got?.found), named = v.captain.names.filter((x) => x.id !== LAST_ISLE);
        if (here !== undefined) {
          line = here.by !== null && here.by !== v.captain.n ? LINES.offKept : places.length === 1 ? LINES.offFirst : v.offmap?.left === 0 ? LINES.offAll : line;
          if (named.at(-1)?.id === here.id) line = LINES.named[named.length - 1] ?? line; // 방금 이름을 적었다
        }
      }
      else {
        // 바람 말은 항해마다 돌아간다. 안개 해역·먼 바다·지도 밖에서는 그 바다의 말도 섞는다.
        // 보급품이 모자라 느리게 가면 빨리 간다는 말 대신 그에 맞는 말을 한다.
        const region = seaOf(v), winds = !v.blowing ? LINES.calm : s.short ? LINES.lean : region === "near" ? LINES.blow : [...LINES.blow, ...LINES.blowAt[region]];
        line = winds[v.arrivals % winds.length];
      }
      bosun.set("face-bosun", who, line);

      const tip = v.tip === null ? undefined : TIPS[v.tip];
      tipLine.hidden = tip === undefined;
      tipLine.textContent = tip ?? "";

      calmLine.hidden = v.blowing || s.arrived;
      shortLine.hidden = !s.short;
      tailLine.hidden = v.tailwindMs <= 0;
      tailLine.textContent = T.sea.tailwind(Math.ceil(v.tailwindMs / MIN_MS));

      syncResult(v, openEv === null ? done : null); // 새 사건이 열리면 앞 사건의 결과는 비킨다
      // 찾은 곳을 보이는 동안은 그림이 먼저다. 할 일과 짐은 비키고, 갑판장은 작게 말한다.
      const finding = openText === undefined && foundId !== null;
      if (!finding || !v.naming.some((x) => x.at === foundId)) naming = false;
      nameBox.update(v, naming ? foundId : null, online);
      resultHost.hidden = naming;
      bosun.el.classList.toggle("tight", finding);
      syncTodo(v, s.to, openText !== undefined || finding);
      syncChoices(v, openEv, openText, online);

      // 그림: 찾은 곳이 먼저고, 닿으면 항구, 아니면 바다. 하늘은 항해마다 돌아간다.
      const before = art.scene;
      art = {
        share,
        blowing: v.blowing,
        light: lightNow(v, seaOf(v)),
        region: seaOf(v), // 해역에서 돌아오는 길도 그 바다다
        event: openText === undefined ? null : { id: openText.id, kind: openText.kind },
        scene: openText !== undefined ? null : foundId !== null ? `find-${foundId}` : s.arrived ? `port-${s.to}` : null,
        ship: lookOf(v),
        bond: bondOf(v, s.to),
        step: v.invested[s.to] ?? 0,
      };

      if (seen && art.scene !== before && art.scene !== null) wipe(el); // 닿거나 찾으면 장면이 바뀐다
      seen = true;

      // 도착하면 입항하기. 사건이 열려 있으면 선택 단추도 함께.
      enterBtn.hidden = !s.arrived;
      enterBtn.disabled = !online;
      if (openText === undefined) passing.remove();
      else {
        passing.textContent = openLand(v) === undefined ? T.sea.passing : openText.kind === "land" ? T.sea.passLand : T.sea.passBoth;
        if (!passing.isConnected) enterBtn.append(passing);
      }
      enterBtn.classList.toggle("quiet", openText !== undefined);
      // 거저 지나치기는 자료의 어디에 있든 맨 끝에 그린다. 옛 일지 때문에 번호는 바꾸지 않는다.
      const pass = (i: number): number => (openText?.choices[i]?.pass ? 1 : 0);
      const nodes: HTMLElement[] = choiceBtns.map((btn, i) => ({ btn, i })).sort((a, b) => pass(a.i) - pass(b.i)).map((x) => x.btn);
      // 들어가려고 누른 뒤의 결과라면 지나치기로 한 앞의 일로 돌아가지 않고 바로 들어가게 한다.
      const onward = reading !== null && !(trail.leaving && openLand(v) === undefined);
      if (onward) nodes.push(nextBtn);
      else if (s.arrived) nodes.push(enterBtn);
      syncRows(acts, nodes);
      if (onward && held) nextBtn.focus({ preventScroll: true });
    }

    const picture = () => ({ ...art, share: art.scene === null ? approach : 0 });
    return { el, update, progress, picture, destroy: stop };
  };
}

/** 새 해역이 열린 순간. fog: 안개 앞에서 글을 보이고 계속 항해한다, far와 off: 배를 바꾼 뒤 먼 바다와 지도 밖을 처음 바라본다. */
export function fogScene(gate: "fog" | "far" | "off" = "fog"): (env: Env) => Scene {
  return (env: Env): Scene => {
    const el = document.createElement("section");
    el.className = "scene";
    el.dataset.scene = gate;
    const canvas = document.createElement("canvas");
    const panel = document.createElement("div");
    panel.className = "panel";
    const body = document.createElement("div");
    body.className = "body";
    panel.append(body);
    el.append(canvas, panel);
    const wind = newWind();
    let look = NEW_SHIP;
    let back = false; // 안개 해역에 먼저 다녀온 뒤에 발견 넷을 채웠다
    const picture = () => ({ look, back });
    const stop = mountStage(canvas, el, panel, "rest", (g, ms) => {
      blow(wind, true, ms);
      drawSea(g, env.art, { share: 0, blowing: true, light: "day", region: gate === "fog" ? "near" : gate, event: back || gate !== "fog" ? null : { id: "fog-wall", kind: "wall" }, scene: null, ship: look, bond: 1, step: 0 }, ms, wind);
    });

    const title = document.createElement("h2");
    const bosun = sayBox(env);
    const goBtn = actButton(`${gate}Go`, () => { if (gate === "fog") env.act({ type: "fogSeen" }); else if (gate === "far") { if (env.act({ type: "farSeen" })) env.open("chart", "far"); } else if (env.act({ type: "offSeen" })) env.open("chart", "blank"); });
    goBtn.className = "act";
    body.append(title, bosun.el, goBtn);

    function update(v: View, online: boolean): void {
      const { T, LINES } = env.copy;
      look = lookOf(v);
      const heir = v.captain.n > 1; // 둘째 선장부터는 짧은 글
      back = gate === "fog" && v.ports.some((p) => p.region === "fog" && p.memo !== null);
      title.textContent = gate === "off" ? T.sea.offTitle : gate === "far" ? T.sea.farTitle : back ? T.sea.fogTitleBack : T.sea.fogTitle;
      bosun.set("face-bosun", T.port.bosun, gate === "off" ? (!heir ? LINES.off : (v.offmap?.places.length ?? 0) > 0 ? LINES.offAgain : LINES.offAgainBare) : gate === "far" ? (heir ? LINES.farAgain : LINES.far) : back ? LINES.fogBack : heir ? LINES.fogAgain : LINES.fog); // 얼굴 그림은 나중에 올 수 있다
      goBtn.textContent = gate === "fog" ? T.sea.fogGo : gate === "far" ? T.sea.farGo : T.sea.offGo;
      goBtn.disabled = !online;
    }

    return { el, update, picture, destroy: stop };
  };
}
