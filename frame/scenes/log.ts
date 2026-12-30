import { alertsOf } from "../../shared/game/jobstate";
import { FACTIONS, RULES } from "../../shared/game/rules";
import { LAST_ISLE } from "../../shared/game/names";
import type { LogEntry, View } from "../../shared/schema";
import type { Env, Scene } from "../app";
import type { Copy } from "../copy";
import { icon } from "../draw/icons";
import { standing } from "../../shared/game/rep";
import { actButton, focusOn, giftLine, goalLines, gotLines, make, placeName, portName, repBar, syncTitle, tabRow, titleRow } from "./bits";
import { jobList } from "./jobs";
import { captainPart } from "./captain";

// 한 번에 보여주는 기록 줄 수. 더 보기마다 이만큼 늘어난다.
const PAGE = 40;
// 의뢰 칸에 한 번에 보이는 끝낸 의뢰의 수.
const DONE = 10;

type EntryRow = { text: string; dim: string[] };
/** 일지의 voyage 기록에 든 사건. */
type VoyageEntry = Extract<LogEntry, { k: "voyage" }>;
type LoggedEvent = VoyageEntry["events"][number];
type Tab = keyof Copy["T"]["log"]["tabs"];

export function logScene(): (env: Env) => Scene {
  return (env: Env): Scene => {
    let shownCount = PAGE;
    let lastV: View | null = null, lastOnline = false;
    let entrySig = "";
    let codexSig = "";
    let knownSig = "", copyRevision = -1;
    /** 도감은 해역마다 따로 센다. */
    const chapters = (copy: Copy) => ([["near", "codex", RULES.goalFound], ["fog", "codexFog", RULES.fogFound], ["far", "codexFar", RULES.farFound], ["off", "codexOff", 0]] as const)
      .map(([region, key, hidden]) => ({ region, title: copy.T.log[key], hidden, places: copy.cat.discoveries.filter((d) => (d.region ?? "near") === region) }));
    let chapterList = chapters(env.copy);
    /** 도감에서 크게 보는 곳. */
    let picked: string | null = null;
    /** 보고 있는 칸. 새로 열 때 한 번 정하고, 보는 동안 의뢰가 끝나도 그대로 둔다. */
    let tab: Tab | null = null;

    // ── 뼈대 ──
    const el = document.createElement("section");
    el.className = "scene";
    el.dataset.scene = "log";
    const panel = document.createElement("div");
    panel.className = "panel";
    const body = document.createElement("div");
    body.className = "body";
    panel.append(body);
    el.append(panel);
    const parts: Record<Tab, HTMLElement> = { jobs: make("div"), found: make("div"), past: make("div"), captain: make("div") };
    const captain = captainPart(env);
    parts.captain.append(captain.el);
    const tabs = tabRow<Tab>(env.copy.T.log.tabs, env.copy.T.log.tabsName, (name) => { jobs.leave(); body.scrollTop = 0; turn(name); });
    function turn(name: Tab): void {
      tab = name;
      tabs.sync(name);
      for (const key of Object.keys(parts) as Tab[]) parts[key].hidden = key !== name;
      seeDream();
    }

    /** 이룬 꿈을 선장 칸에서 보면 느낌표를 뗀다. */
    function seeDream(): void {
      if (tab === "captain" && lastV !== null && lastOnline && alertsOf(lastV).dream) env.act({ type: "dreamSeen" });
    }

    /** 더 볼 것이 없어 단추가 숨었다. 초점은 새로 나온 첫 줄로 잇는다. */
    function focusNew(host: HTMLElement, from: number): void {
      const first = host.children[from];
      if (first instanceof HTMLElement) focusOn(first);
    }

    // ── 의뢰: 맡은 것과 최근 끝낸 것 ──
    const jobsHead = make("h3"), jobs = jobList(env, { head: () => jobsHead, map: (job) => env.open("chart", { port: job.to, job: job.id }) });
    const noJobs = make("p", "dim"), recent = make("h3"), doneHost = make("div"), noDone = make("p", "dim");
    let doneCount = DONE, doneSig = "";
    const doneMore = actButton("moreDone", () => {
      const from = doneHost.children.length;
      doneCount += DONE;
      if (lastV !== null) drawDone(lastV);
      if (doneMore.hidden) focusNew(doneHost, from);
    });
    doneMore.className = "act quiet";
    parts.jobs.append(jobsHead, jobs.el, noJobs, recent, doneHost, noDone, doneMore);

    /** 끝낸 의뢰: 의뢰인의 인사말(심부름은 갑판장의 말), 어디서 몇 번째 항해에, 받은 것. 옛 줄에 없는 것은 빼고 적는다. */
    function drawDone(v: View): void {
      const done = v.log.flatMap((e) => (e.k === "job" ? [e] : [])).reverse(), slice = done.slice(0, doneCount);
      const copy = env.copy, { T, cat, LINES } = copy;
      const next = JSON.stringify([copyRevision, slice, slice.map((e) => portName(v, copy, e.to))]);
      noDone.hidden = done.length > 0;
      doneMore.hidden = done.length <= doneCount;
      if (next === doneSig) return;
      doneSig = next;
      const held = [...doneHost.children].findIndex((e) => e === document.activeElement);
      doneHost.replaceChildren(...slice.map((e) => {
        const item = make("div", "item done"), errand = e.text === "errand", facts = make("p", "facts"), gift = giftLine(copy, e.got);
        const text = cat.jobs.find((j) => j.id === e.text), said = errand ? LINES.errandThanks : (text?.thanks ?? "");
        const trip = text?.kind === "hunt" ? e.n + 1 : e.n; // 현상금은 바다에서 끝나 번호가 오르기 전에 적힌다. 같은 항해의 다른 의뢰와 맞춘다
        item.dataset.done = "";
        facts.append(make("span", "", [...(errand ? [T.hold.errand] : []), portName(v, copy, e.to), T.log.nth(trip)].join(" · ")));
        facts.append(make("b", "", [...(e.pay === undefined ? [] : [T.port.got(e.pay)]), ...(gift === null ? [] : [gift])].join(" · ")));
        item.append(...(said === "" ? [] : [make("p", "", said)]), facts);
        return item;
      }));
      if (held >= 0) focusNew(doneHost, held);
    }

    // ── 갑판장의 귀띔: 접어 두고, 눌러 다시 본다 ──
    const guide = make("div"), guideHost = make("div"), guideMark = make("small"), guideTitle = make("span");
    const guideBtn = actButton("guide", () => {
      const open = guideHost.hidden;
      guideHost.hidden = !open;
      const { port } = env.copy.T;
      guideMark.textContent = open ? port.fold : port.unfold;
      guideBtn.setAttribute("aria-expanded", String(open));
      if (open) guides.find(({ item }) => !item.hidden)?.item.scrollIntoView?.({ block: "nearest" }); // 화면 아래 끝에서 펴도 편 것이 보이게
    });
    guideBtn.className = "act quiet";
    guideBtn.setAttribute("aria-expanded", "false");
    guideBtn.append(guideTitle, guideMark);
    guideHost.hidden = true;
    const guides = env.copy.GUIDE.map(({ id, grade }) => {
      const item = make("div", "item"), title = make("b"), line = make("p");
      item.dataset.guide = id;
      item.append(title, line);
      guideHost.append(item);
      return { id, grade, item, title, line };
    });
    guide.append(guideBtn, guideHost);
    const FIGHTS = ["omen", "again", "mate"];
    function syncGuide(v: View): void {
      const fought = v.log.some((e) => e.k === "fight");
      for (const { id, grade, item } of guides) item.hidden = v.grade < (grade ?? 1) && !(fought && FIGHTS.includes(id));
    }

    const goals = goalLines(env);
    goals.el.classList.add("item");
    goals.el.dataset.goal = "";
    // ── 세 세력이 우리를 보는 눈. 큰 배부터 보인다 ──
    const sides = make("div"), sideRows = FACTIONS.map((id) => {
      const row = make("div", "item owner"), flag = make("i", "flag"), mid = make("div", "mid"), head = make("p", "who"), state = make("span", "tag"), bar = repBar();
      row.dataset.faction = id;
      flag.append(icon(id, 30));
      const name = make("b"), line = make("p", "dim");
      head.append(name, state);
      mid.append(head, bar.el);
      row.append(flag, mid, line);
      sides.append(row);
      return { id, state, bar, name, line };
    });
    const sidesTitle = make("h3");
    sides.prepend(sidesTitle);
    const codexHost = document.createElement("div");
    const entriesHost = document.createElement("div");
    const emptyLine = document.createElement("p");
    emptyLine.className = "dim";
    const moreBtn = actButton("more", () => {
      const from = entriesHost.children.length;
      shownCount += PAGE;
      if (lastV !== null) draw(lastV);
      if (moreBtn.hidden) focusNew(entriesHost, from);
    });
    moreBtn.className = "act quiet";
    parts.found.append(codexHost);
    parts.past.append(goals.el, guide, sides, entriesHost, emptyLine, moreBtn);
    const title = titleRow(env, env.copy.T.log.title);
    body.append(title, tabs.el, parts.jobs, parts.found, parts.past, parts.captain);

    /** 사건의 결과 글과 얻은 것. 소문은 뺀다. 글 찾을 수 없으면 null. */
    function eventDim(v: View, ev: LoggedEvent): string | null {
      const copy = env.copy;
      const outcome = copy.cat.events.find((t) => t.id === ev.id)?.choices[ev.choice]?.outcomes[ev.outcome];
      if (outcome === undefined) return null;
      return [outcome.text, ...(ev.got === undefined ? [] : gotLines(v, copy, { ...ev.got, rumor: undefined }))].join(" · ");
    }

    /** 기록 한 줄의 글. 글 찾을 수 없으면 null(건너뛴다). */
    function entryText(v: View, e: LogEntry): EntryRow | null {
      const copy = env.copy, { T, cat, DREAM_TEXT, PART_TEXT, SHIP_TEXT, DYE_TEXT, CREW_TEXT, FACTION_TEXT, STANDING_TEXT, TALES } = copy;
      switch (e.k) {
        case "voyage": {
          // 사건마다 한 줄씩 나눠 적는다.
          const dim = e.events.map((x) => eventDim(v, x)).filter((x) => x !== null);
          if (e.last !== undefined) return { text: T.log.voyageTitle(T.last.log(DREAM_TEXT[e.last.dream].last), e.n), dim: e.last.won ? dim : [...dim, T.last.logLost] };
          const line = e.from === e.to ? (cat.ports.find((p) => p.id === e.from)?.region === "off" ? T.log.exploreOff : T.log.explore)(portName(v, copy, e.from)) : T.log.voyage(portName(v, copy, e.from), portName(v, copy, e.to));
          return { text: T.log.voyageTitle(line, e.n), dim };
        }
        case "found": {
          const disc = cat.discoveries.find((d) => d.id === e.id);
          return disc === undefined ? null : { text: T.log.found(placeName(v, copy, e.id)), dim: [] };
        }
        case "job": {
          const port = portName(v, copy, e.to);
          const got = [...(e.pay === undefined ? [] : [T.port.paid(e.pay)]), giftLine(copy, e.got)].filter((x) => x !== null);
          return { text: e.text === "errand" ? T.log.errand(port) : T.log.job(port), dim: got.length === 0 ? [] : [got.join(" · ")] };
        }
        case "part":
          return { text: T.log.part(PART_TEXT[e.part].name), dim: [] };
        case "grade":
          return { text: e.grade > 3 ? T.log.grade4 : e.grade > 2 ? T.log.grade3 : T.log.grade, dim: [] };
        case "ship":
          return { text: T.log.ship(SHIP_TEXT[e.ship].name), dim: [] };
        case "dye":
          return { text: T.log.dye(DYE_TEXT[e.dye]?.name ?? ""), dim: [] };
        case "crew":
          return { text: T.log.crew(CREW_TEXT[e.crew].name), dim: [] };
        case "rep":
          return { text: T.log.rep(FACTION_TEXT[e.faction].name, STANDING_TEXT[e.to]), dim: [] };
        case "fog":
          return { text: T.log.fog, dim: [] };
        case "step":
          return { text: T.last.step(DREAM_TEXT[e.dream].name, e.step), dim: [] };
        case "dream":
          return { text: T.log.dreamDone(DREAM_TEXT[e.dream].name), dim: [] };
        case "far":
          return { text: T.log.far, dim: [] };
        case "off":
          return { text: T.log.off, dim: [] };
        case "shard":
          return { text: T.log.shard(e.got), dim: [] };
        case "name": {
          const name = v.captain.names.find((x) => x.id === e.id)?.name; // 고친 이름은 옛 줄에도 고쳐진다
          return name === undefined ? null : { text: T.log.named(name), dim: e.id === LAST_ISLE ? [T.log.lastIsle] : [] };
        }
        case "invest":
          return { text: T.log.invest(portName(v, copy, e.port), e.step), dim: [] };
        case "tale": {
          const tale = TALES[e.crew][e.part];
          return tale === undefined ? null : { text: T.log.tale(CREW_TEXT[e.crew].name, tale.title), dim: e.got === undefined ? [] : [gotLines(v, copy, e.got).join(" · ")] };
        }
        case "fight": {
          const foe = cat.foes.find((f) => f.id === e.foe);
          if (foe === undefined) return null;
          const dim: string[] = [];
          if (e.got !== undefined) {
            const lines = [...gotLines(v, copy, e.got), ...(e.got.part === undefined ? [] : [T.sea.part(PART_TEXT[e.got.part].name)])];
            if (lines.length > 0) dim.push(lines.join(" · "));
          }
          return { text: T.log.fight(foe.name, T.log.fightEnd[e.end]), dim };
        }
      }
    }

    /** 발견한 곳의 그림. 아직 오지 않았으면 null. */
    function picture(id: string): HTMLImageElement | null {
      const art = env.art(`find-${id}`);
      if (art === null) return null;
      const im = document.createElement("img");
      im.alt = "";
      im.src = art.src;
      return im;
    }

    function draw(v: View): void {
      const copy = env.copy, { T, STANDING_TEXT } = copy;
      goals.update(v);
      sides.hidden = v.grade === 1;
      for (const { id, state, bar } of sideRows) {
        const s = standing(v.rep[id]);
        state.textContent = STANDING_TEXT[s];
        state.className = `tag ${s}`;
        bar.update(v.rep[id]);
      }
      // ── 도감: 찾은 곳은 그림이 걸리고, 아직 못 찾은 곳은 물음표다. 고른 곳의 그림과 글을 그 도감 칸 아래에 크게 보인다 ──
      // 한 바다에는 자료의 일부만 숨어 있다. 이 바다에서 찾을 수 없는 곳까지 물음표로 두면 영영 채울 수 없으므로 세지 않는다.
      // 해역마다 한 장이다. 안개 해역과 먼 바다, 지도 밖의 장은 그 항구가 보이거나 거기서 찾은 것이 있을 때만 있다.
      const pages = chapterList.map((c) => {
        const found = v.codex.filter((id) => c.places.some((d) => d.id === id)), here = c.places.filter((d) => v.found.includes(d.id)).length;
        return { ...c, found, unfound: c.region === "off" ? v.offmap?.fresh ?? 0 : Math.max(0, Math.min(c.places.length - found.length, c.hidden - here)) };
      }).filter((c) => c.region === "near" || c.found.length > 0 || v.ports.some((p) => p.region === c.region));
      const known = pages.flatMap((c) => c.found);
      // 새 발견물이 들어오면 크게 보는 것도 가장 최근 것으로 옮긴다. 고른 곳은 새것이 오기 전까지 남는다.
      const kSig = JSON.stringify(known);
      if (kSig !== knownSig || picked === null || !known.includes(picked)) {
        knownSig = kSig;
        picked = v.codex.filter((id) => known.includes(id)).at(-1) ?? null; // codex는 찾은 차례다
      }
      const cSig = JSON.stringify([copyRevision, pages.map((c) => [c.region, c.found, c.unfound, c.found.map((id) => placeName(v, copy, id))]), picked, known.map((id) => env.art(`find-${id}`) !== null)]);
      if (cSig !== codexSig) {
        codexSig = cSig;
        const held = codexHost.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset.found : undefined;
        codexHost.replaceChildren();
        for (const { region, title, places, found, unfound } of pages) {
          const box = document.createElement("div");
          box.dataset.codex = region;
          const head = document.createElement("h3");
          head.textContent = T.log.count(title, found.length, found.length + unfound);
          const grid = document.createElement("div");
          grid.className = "codex";
          const tiles = places.filter((d) => found.includes(d.id)).map(({ id }) => {
            const tile = document.createElement("button");
            tile.className = "tile";
            tile.dataset.found = id;
            tile.setAttribute("aria-label", placeName(v, copy, id));
            tile.setAttribute("aria-pressed", String(id === picked));
            const im = picture(id);
            if (im === null) tile.textContent = placeName(v, copy, id);
            else tile.append(im);
            tile.addEventListener("click", () => {
              picked = id;
              if (lastV !== null) draw(lastV);
              codexHost.querySelector<HTMLElement>(`[data-found="${id}"]`)?.focus({ preventScroll: true });
            });
            return tile;
          });
          for (let i = 0; i < unfound; i += 1) {
            const tile = document.createElement("button");
            tile.className = "tile";
            tile.disabled = true;
            tile.dataset.unfound = "";
            tile.textContent = "?";
            tile.setAttribute("aria-label", T.log.unfound);
            tiles.push(tile);
          }
          grid.append(...tiles);
          box.append(head, grid);
          const d = places.find((x) => x.id === picked);
          if (d !== undefined) {
            const item = document.createElement("div");
            item.className = "seen";
            item.dataset.seen = d.id;
            const im = picture(d.id);
            if (im !== null) item.append(im);
            const name = document.createElement("b");
            name.textContent = placeName(v, copy, d.id);
            const text = document.createElement("p");
            text.textContent = d.text;
            item.append(name, ...(name.textContent === d.name ? [] : [make("p", "dim", T.offmap.looks(d.name))]), text);
            box.append(item);
          }
          codexHost.append(box);
        }
        const hint = document.createElement("p");
        hint.className = "dim";
        hint.textContent = T.log.codexHint;
        codexHost.append(hint);
        if (held !== undefined) codexHost.querySelector<HTMLElement>(`[data-found="${held}"]`)?.focus({ preventScroll: true }); // 그림이 늦게 와도 초점이 남는다
      }

      // ── 항해 기록: 최근이 위, 40줄씩 ──
      const rows: { e: LogEntry; row: EntryRow }[] = [];
      for (const e of v.log) {
        const row = entryText(v, e);
        if (row === null) continue;
        rows.push({ e, row });
      }
      rows.reverse();
      const slice = rows.slice(0, shownCount);
      const sig = JSON.stringify([shownCount, slice.map((x) => [x.e, x.row.text, x.row.dim])]);
      if (sig !== entrySig) {
        entrySig = sig;
        const held = [...entriesHost.children].findIndex((e) => e === document.activeElement);
        entriesHost.replaceChildren();
        for (const { e, row } of slice) {
          const item = document.createElement("div");
          item.className = "item";
          item.dataset.entry = e.k;
          const text = document.createElement("span");
          text.textContent = row.text;
          item.append(text);
          for (const dim of row.dim) {
            const el = document.createElement("span");
            el.className = "dim";
            el.textContent = dim;
            item.append(el);
          }
          entriesHost.append(item);
        }
        if (held >= 0) focusNew(entriesHost, held);
      }
      emptyLine.hidden = slice.length > 0;
      moreBtn.hidden = rows.length <= shownCount;
    }

    function update(v: View, online: boolean): void {
      const { T, GUIDE, FACTION_TEXT } = env.copy;
      const translated = copyRevision !== env.copyRevision, scroll = translated ? body.scrollTop : 0;
      if (translated) {
        copyRevision = env.copyRevision;
        chapterList = chapters(env.copy);
        syncTitle(title, env, T.log.title);
        tabs.labels(T.log.tabs, T.log.tabsName);
        noJobs.textContent = T.jobs.none; recent.textContent = T.jobs.recent; noDone.textContent = T.jobs.recentNone;
        doneMore.textContent = moreBtn.textContent = T.log.more;
        guideTitle.textContent = T.log.guide; guideMark.textContent = guideHost.hidden ? T.port.unfold : T.port.fold;
        for (const [i, g] of guides.entries()) { g.title.textContent = GUIDE[i].title; g.line.textContent = GUIDE[i].text; }
        sidesTitle.textContent = T.log.factions; emptyLine.textContent = T.log.empty;
        for (const row of sideRows) { row.name.textContent = FACTION_TEXT[row.id].name; row.line.textContent = FACTION_TEXT[row.id].line; }
      }
      lastV = v;
      lastOnline = online;
      captain.update(v, online);
      const back = tab === null ? env.spot?.() ?? null : null; // 해도를 보고 돌아왔으면 그 의뢰를 편다
      const alerts = alertsOf(v);
      // 처음 열 때: 꿈을 이룬 것을 아직 못 봤으면 선장 칸이 먼저다. 건넬 의뢰가 있으면 그것이 더 급하다.
      if (tab === null) turn(env.region?.() === "captain" || (alerts.dream && !alerts.jobs && back === null) ? "captain" : back !== null || v.jobs.length > 0 || v.errand !== null ? "jobs" : "past");
      const n = jobs.update(v, online);
      jobsHead.textContent = [T.log.count(T.port.mine, v.jobs.length, RULES.jobsMax), ...(v.errand === null ? [] : [T.jobs.errands(1)])].join(" · ");
      noJobs.hidden = n > 0;
      tabs.mark("jobs", alerts.jobs ? T.jobs.alert : null);
      tabs.mark("captain", alerts.dream ? T.captain.done : null);
      if (back !== null) jobs.show(back.job);
      drawDone(v);
      syncGuide(v);
      draw(v);
      if (translated) body.scrollTop = scroll;
    }

    return { el, update, destroy: () => {} };
  };
}
