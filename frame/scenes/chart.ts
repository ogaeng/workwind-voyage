import type { GoodId, Region, View } from "../../shared/schema";
import type { Env, Scene } from "../app";
import { drawChart, fitChart, routeCurve } from "../draw/chart";
import { RULES } from "../../shared/game/rules";
import { bondOf, bondState } from "../../shared/game/bond";
import { jobsAt } from "../../shared/game/jobstate";
import { standing } from "../../shared/game/rep";
import { icon } from "../draw/icons";
import { isleMap } from "./explore";
import { writingIn } from "./naming";
import { offMap, shardPage } from "./offmap";
import { actButton, goodPic, keepFocus, make, miniShip, portName, supplyNote, supplyWarn, syncTitle, titleRow, tripTime } from "./bits";
import { hintLines, jobBrief } from "./jobs";

// 해도는 격자 8×6. 칸 번호는 (x, y)이고, 놓이는 자리는 fitChart가 정한다.
const COLS = 8;
const ROWS = 6;
/** 이 해역의 항구에서 다른 해역의 항구로 나가는 단추의 이름. */
const exitId = (here: { id: string }, there: { id: string }): string => `${here.id}-${there.id}`;
/** 다른 해역으로 가는 단추가 놓이는 아래쪽 띠의 높이(style.css의 .chart.exits와 같다). */
const EXIT_H = 46;

type ChartPort = View["ports"][number];

export function chartScene(): (env: Env) => Scene {
  return (env: Env): Scene => {
    let picked: string | null = null;
    let routeSig = "";
    /** 칸을 해도 위의 자리로. 바다가 정해지면 바뀌지 않는다. */
    let spot = fitChart([]);
    let seaSig = "";
    /** 지금 펼친 해역과, 배가 있던 해역. 배가 해역을 옮기면 따라 넘긴다. */
    let region: Region = "near", shipIn: Region | null = null;
    /** 다른 해역으로 가는 뱃길이 끝나는 자리. 한 항구에서 두 해역으로 나갈 수 있어 열쇠는 두 항구를 이은 것이다. */
    let exitAt = new Map<string, [number, number]>();
    const portsIn = (v: View): ChartPort[] => v.ports.filter((p) => p.region === region);
    /** 두 자리 사이의 뱃길. 이 해역의 다른 항구를 비켜 간다. */
    const curveOf = (v: View, from: [number, number], to: [number, number], ends: string[]): ReturnType<typeof routeCurve> =>
      routeCurve(from, to, portsIn(v).filter((p) => !ends.includes(p.id)).map((p) => spot(p.cell)));
    const byId = (v: View, id: string): ChartPort | undefined => v.ports.find((p) => p.id === id);
    /** 이 해역의 항구와 다른 해역의 항구를 잇는 뱃길. */
    const bridges = (v: View): { here: ChartPort; there: ChartPort }[] => v.routes.flatMap(([a, b]) => {
      const pa = byId(v, a), pb = byId(v, b);
      if (pa === undefined || pb === undefined || pa.region === pb.region || (pa.region !== region && pb.region !== region)) return [];
      return [pa.region === region ? { here: pa, there: pb } : { here: pb, there: pa }];
    });
    /** 배가 있는 해역. 해역을 건너는 중이면 절반을 넘은 쪽이다. */
    function regionOfShip(v: View): Region {
      const s = v.sea, id = s === null ? v.port?.id : s.sailedMs * 2 >= s.lengthMs ? s.to : s.from;
      return (id === undefined ? undefined : byId(v, id)?.region) ?? "near";
    }
    function turnTo(next: Region, pick: string | null): void {
      region = next;
      picked = pick;
      if (lastV !== null) update(lastV, lastOnline);
    }
    /** 먼 바다와 지도 밖의 해도는 두 장이다: 뱃길, 찾기(섬 찾기와 빈칸 채우기). */
    let mode: "ways" | "isles" = "ways";
    let memoSig = "";
    let lastV: View | null = null;
    let lastOnline = true;

    /** 고른 항구를 바로 표시한다. */
    function syncPicked(): void {
      for (const [id, btn] of portBtns) btn.setAttribute("aria-pressed", String(picked === id));
    }

    // ── 고른 항구: 이름, 바로 떠나기, 가면 무엇이 있는지 ──
    const pickHost = make("div", "picked");
    const pickName = make("h3"), pickJobs = make("div", "briefs"), about = make("div", "facts-list"), goBtn = actButton("depart", () => {
      if (picked === null) return;
      if (env.act({ type: "depart", to: picked })) env.open(null);
    });
    goBtn.className = "act";
    const goText = make("span", "mid"), goLabel = make("span"), goHints = make("span", "hints"), goTime = make("small");
    goText.append(goLabel, goHints);
    goBtn.append(goText, goTime);
    const goWarn = make("p", "dim warn");
    pickHost.append(pickName, pickJobs, goWarn, goBtn, about);
    const jobsTo = (v: View, id: string): number => [...v.jobs, ...(v.errand === null ? [] : [v.errand])].filter((j) => j.to === id).length;

    /** 그 항구에 대해 아는 것: 주인, 단골, 투자, 들은 소문. 가 보지 않은 항구는 소문만 있다. */
    let aboutSig = "";
    function factsOf(v: View, id: string): { k: "owner" | "bond" | "invest" | "rumor"; what: string; text: string; note: string }[] {
      const { T, FACTION_TEXT, STANDING_TEXT, GOOD_TEXT } = env.copy;
      const p = byId(v, id), out: ReturnType<typeof factsOf> = [];
      if (p?.known === true) {
        if (p.owner !== null && v.grade >= 2) out.push({ k: "owner", what: T.chart.owner, text: FACTION_TEXT[p.owner].name, note: STANDING_TEXT[standing(v.rep[p.owner])] });
        const { bond, left, again } = bondState(v, id), { visit, job } = RULES.bond;
        const more = bond === 3 ? "" : again ? T.port.bondAgain : T.port.bondLeft(T.port.bond[bond], left, visit, job);
        out.push({ k: "bond", what: T.chart.bond, text: T.port.bond[bond - 1] || T.chart.bondNone, note: more });
        const step = v.invested[id];
        if (step !== undefined && step > 0) out.push({ k: "invest", what: T.chart.invest, text: T.port.invest.step(step), note: "" });
      }
      for (const r of v.rumors) if (r.port === id) out.push({ k: "rumor", what: T.tag.rumor, text: T.chart.rumor(GOOD_TEXT[r.good].name, r.dir === "up"), note: T.port.rumorLeft(r.left) });
      return out;
    }

    /** 바로 이어진 곳을 정박 중에 골랐을 때만 떠날 수 있다. */
    function syncPick(v: View, online: boolean): void {
      const copy = env.copy, { T } = copy, id = picked;
      pickHost.hidden = id === null;
      hint.hidden = id !== null;
      if (id === null) return;
      const d = v.port?.departs.find((x) => x.to === id);
      pickName.textContent = portName(v, copy, id);
      goBtn.hidden = d === undefined;
      // 출항 칸을 거치지 않으므로 떠나기 전에 볼 것을 여기서도 말한다.
      const warn = d === undefined ? [] : [v.supply < d.supply ? supplyWarn(v, copy) : "", v.hull < RULES.hullMax / 2 ? T.port.wornHull : ""].filter((s) => s !== "");
      goWarn.textContent = warn.join(" · ");
      goWarn.hidden = warn.length === 0;
      goBtn.disabled = !online;
      goTime.textContent = d === undefined ? "" : tripTime(d, copy);
      const lines = d === undefined ? [] : [...supplyNote(d, copy), ...hintLines(v, copy, id, ["job", "rumor"])]; // 의뢰와 소문은 이 자리에 따로 적는다
      goHints.textContent = lines.join("\n");
      goHints.hidden = lines.length === 0;
      const rows = jobsAt(v, id), briefs = rows.map((r) => jobBrief(copy, r)), either = rows.some((r) => r.state.k === "hand" && r.state.either);
      const facts = factsOf(v, id), next = JSON.stringify([env.copyRevision, briefs, either, facts]);
      if (next !== aboutSig) {
        aboutSig = next;
        pickJobs.hidden = briefs.length === 0;
        pickJobs.replaceChildren(...briefs.map((text) => { const p = make("p"); p.append(icon("flag"), make("span", "", text)); return p; }), ...(either ? [make("p", "dim", T.jobs.either)] : []));
        about.hidden = facts.length === 0;
        about.replaceChildren(...facts.map((f) => {
          const p = make("p");
          p.dataset.fact = f.k;
          p.append(make("span", "dim", f.what), make("b", "", f.text), ...(f.note === "" ? [] : [make("span", "dim", f.note)]));
          return p;
        }));
      }
      for (const p of pics) p.update(0); // 그림은 나중에 올 수 있다
    }

    /** 고른 항구의 시세 칸을 다시 그린다. */
    let pics: { update(have: number): void }[] = [];
    function syncMemo(v: View): void {
      const memo = picked === null ? null : v.ports.find((p) => p.id === picked)?.memo ?? null;
      const sig = JSON.stringify([env.copyRevision, picked, memo, v.arrivals]);
      if (sig !== memoSig) {
        memoSig = sig;
        const { T, GOOD_TEXT } = env.copy;
        memoHost.replaceChildren();
        pics = [];
        if (picked !== null && memo !== null) {
          const seen = document.createElement("p");
          seen.className = "dim";
          seen.textContent = T.chart.seen(v.arrivals - memo.n);
          memoHost.append(seen);
          const grid = make("div", "prices");
          for (const [good, won] of Object.entries(memo.sell)) {
            const cell = make("div"), pic = goodPic(env, good as GoodId), text = make("span");
            pics.push(pic);
            text.append(make("i", "", `${GOOD_TEXT[good as GoodId].name} `), make("b", "", T.port.won(won)));
            cell.append(pic.el, text);
            grid.append(cell);
          }
          memoHost.append(grid);
        } else if (picked !== null) {
          const known = v.ports.some((p) => p.id === picked && p.known);
          const line = document.createElement("p");
          line.className = "dim";
          line.textContent = known ? T.chart.noMemo : T.chart.unseen;
          memoHost.append(line);
        }
      }
    }

    // ── 뼈대 ──
    const el = document.createElement("section");
    el.className = "scene";
    el.dataset.scene = "chart";
    const panel = document.createElement("div");
    panel.className = "panel";
    const body = document.createElement("div");
    body.className = "body";
    panel.append(body);
    el.append(panel);

    const hint = document.createElement("p");
    hint.className = "dim";

    const chart = document.createElement("div");
    chart.className = "chart";
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 1 1");
    svg.setAttribute("preserveAspectRatio", "none");
    const paper = document.createElement("canvas");
    paper.addEventListener("contextrestored", () => {
      routeSig = "";
      if (lastV !== null) update(lastV, lastOnline);
    });
    paper.width = COLS * 40;
    paper.height = ROWS * 40;
    for (const e of [paper, svg]) e.setAttribute("aria-hidden", "true");
    chart.append(paper, svg);
    const mini = miniShip(env, 38, 32), ship = mini.el;
    ship.hidden = true;
    chart.append(ship);

    const memoHost = document.createElement("div");
    // ── 해역 단추: 갈 수 있는 해역이 둘 이상일 때만 ──
    const regions = make("div", "regions");
    regions.setAttribute("role", "group");
    const regionBtns = (["near", "fog", "far", "off"] as const).map((id) => {
      const btn = make("button"), jobs = make("small");
      btn.dataset.region = id;
      const label = make("span");
      btn.append(label, jobs);
      btn.addEventListener("click", () => { if (region !== id) turnTo(id, null); });
      regions.append(btn);
      return { id, btn, jobs, label };
    });
    const modes = make("div", "regions modes"), hunt = isleMap(env), blank = offMap(env), locked = shardPage(env);
    modes.setAttribute("role", "group");
    const modeBtns = (["ways", "isles"] as const).map((id) => {
      const btn = make("button");
      btn.dataset.mode = id;
      btn.addEventListener("click", () => { mode = id; if (lastV !== null) update(lastV, lastOnline); });
      modes.append(btn);
      return { id, btn };
    });
    const ways = make("div"); // 뱃길의 장
    ways.append(hint, chart, pickHost, memoHost);
    const title = titleRow(env, env.copy.T.chart.title);
    body.append(title, regions, modes, ways, hunt.el, blank.el, locked.el);
    const exitBtns = new Map<string, HTMLButtonElement>();

    const portBtns = new Map<string, HTMLButtonElement>();

    let route: ReturnType<typeof routeCurve> | undefined, reverse = false, cross = false;
    function move(s: NonNullable<View["sea"]>): void {
      if (!route || ship.hidden) return;
      const frac = s.lengthMs <= 0 ? 1 : Math.min(1, s.sailedMs / s.lengthMs);
      const part = !cross ? frac : frac < 0.5 ? frac * 2 : frac * 2 - 1;
      const [x, y] = route.at(reverse ? 1 - part : part);
      ship.style.left = `${x * 100}%`;
      ship.style.top = `${y * 100}%`;
    }

    function progress(v: View): void {
      lastV = v;
      if (regionOfShip(v) !== shipIn && !writingIn(el)) {
        keepFocus(el, () => update(v, lastOnline));
      } else if (!hunt.el.hidden) hunt.progress(v);
      else if (!blank.el.hidden) blank.progress(v);
      else if (!ways.hidden && v.sea) move(v.sea);
    }

    function update(v: View, online: boolean): void {
      lastV = v;
      lastOnline = online;
      const copy = env.copy, { T, short } = copy;
      syncTitle(title, env, T.chart.title);
      regions.setAttribute("aria-label", T.chart.regionsName);
      if (hint.textContent !== T.chart.pick) hint.textContent = T.chart.pick;
      if (goLabel.textContent !== T.chart.depart) goLabel.textContent = T.chart.depart;
      const both = v.ports.some((p) => p.region !== "near"), now = regionOfShip(v);
      let turned = false; // 글쇠로 보던 중에 장이 저절로 넘어갔나. 있던 단추가 숨으므로 초점을 해역 단추로 옮긴다
      const asked = shipIn === null ? env.spot?.() ?? null : null, goal = asked === null ? undefined : byId(v, asked.port); // 의뢰를 보러 왔으면 갈 항구를 고른 채로 연다
      if (now !== shipIn && !writingIn(el)) { // 이름을 쓰는 동안에는 장을 넘기지 않는다. 배가 있는 해역이 먼저 열린다. 처음에는 보여 달라고 한 해역이 앞선다
        const first = shipIn === null, was = region, asked = first ? (env.region?.() ?? null) : null, wanted = asked === "captain" ? null : asked;
        region = wanted === "isles" ? "far" : wanted === "blank" ? "off" : (wanted ?? now);
        if (first && (wanted === "isles" || wanted === "blank" || v.sea?.explore !== undefined)) mode = "isles"; // 섬을 찾으러 나선 길에도 그 장이 먼저다
        if (!first && region !== was) picked = null; // 넘어간 장에 없는 항구를 고른 채로 두지 않는다
        turned = !first && region !== was;
        shipIn = now;
        if (goal !== undefined) { region = goal.region; picked = goal.id; mode = "ways"; }
      }
      if (!both) region = "near";
      regions.hidden = !both;
      regions.toggleAttribute("data-many", v.grade > 2);
      for (const r of regionBtns) {
        const n = v.ports.filter((p) => p.region === r.id).reduce((sum, p) => sum + jobsTo(v, p.id), 0);
        if (r.label.textContent !== T.chart.region[r.id]) r.label.textContent = T.chart.region[r.id];
        r.btn.hidden = r.id === "off" ? v.grade < 3 : !v.ports.some((p) => p.region === r.id); // 지도 밖은 배를 사기 전에도 조각을 모으는 장이 있다
        r.btn.setAttribute("aria-pressed", String(r.id === region));
        r.jobs.textContent = n === 0 ? "" : T.chart.jobs(n);
        r.jobs.hidden = n === 0;
      }
      if (region === "off" && v.grade < 3) region = "near";
      const shut = region === "off" && v.offmap === null, page = shut ? locked : mode === "ways" ? null : region === "far" ? hunt : region === "off" ? blank : null;
      modes.hidden = shut || (region !== "far" && region !== "off");
      if (turned && [ways, hunt.el, blank.el, locked.el, ...(modes.hidden ? [modes] : [])].some((p) => p.contains(document.activeElement))) regionBtns.find((r) => r.id === region)?.btn.focus({ preventScroll: true });
      modes.setAttribute("aria-label", region === "off" ? T.offmap.modesName : T.chart.modesName);
      for (const m of modeBtns) {
        m.btn.setAttribute("aria-pressed", String(m.id === mode));
        const name = m.id === "isles" && region === "off" ? T.offmap.find : T.chart[m.id];
        if (m.btn.textContent !== name) m.btn.textContent = name;
      }
      ways.hidden = page !== null;
      for (const p of [hunt, blank, locked]) p.el.hidden = p !== page;
      if (page !== null) return page.update(v, online);
      const ports = portsIn(v), exits = bridges(v);
      // 좁은 창에서는 해도를 세로로 길게 해 단추가 놓일 자리를 낸다. 창의 크기가 바뀌면 다시 놓는다.
      const cells = ports.map((p) => p.cell), tall = chart.clientWidth > 0 && chart.clientWidth < 300;
      chart.classList.toggle("tall", tall);
      chart.classList.toggle("exits", exits.length > 0);
      chart.dataset.sea = region;
      const w = chart.clientWidth || undefined, h = chart.clientHeight || undefined, sig = [region, cells, w, h, exits.map((e) => exitId(e.here, e.there))].join();
      if (sig !== seaSig) {
        seaSig = sig;
        routeSig = "";
        const strip = exits.length > 0 ? EXIT_H : 0, all = h ?? 237 + strip, sea = (all - strip) / all;
        paper.height = Math.round((paper.width * all) / (w ?? 318));
        const fit = fitChart(cells, w, all - strip);
        spot = (cell) => { const [x, y] = fit(cell); return [x, y * sea]; };
        // 나가는 자리는 그 항구의 가로 자리 차례로 늘어놓아 뱃길이 엇갈리지 않는다.
        const order = [...exits].sort((a, b) => spot(a.here.cell)[0] - spot(b.here.cell)[0]);
        exitAt = new Map(order.map((e, i) => [exitId(e.here, e.there), [(i + 0.5) / order.length, (all - EXIT_H) / all]]));
      }
      // ── 항구 단추 ──
      for (const [id, btn] of portBtns) btn.hidden = !ports.some((p) => p.id === id);
      for (const p of ports) {
        let btn = portBtns.get(p.id);
        if (btn === undefined) {
          const id = p.id;
          btn = document.createElement("button");
          btn.dataset.port = id;
          btn.addEventListener("click", () => {
            picked = id;
            syncPicked();
            if (lastV !== null) { syncMemo(lastV); syncPick(lastV, lastOnline); }
            // 고른 항구의 설명과 떠나기 단추는 해도 아래에 있다. 작은 화면에서도 보이게 필요한 만큼만 내린다.
            (goBtn.hidden ? pickName : goBtn).scrollIntoView({ block: "nearest" });
          });
          portBtns.set(id, btn);
          chart.append(btn);
        }
        const [x, y] = spot(p.cell);
        btn.style.left = `${x * 100}%`;
        btn.style.top = `${y * 100}%`;
        btn.setAttribute("aria-pressed", String(picked === p.id));
        const full = portName(v, copy, p.id), name = short.get(`ports/${p.id}/${p.known ? "name" : "dim"}`) ?? full;
        const status = v.port?.id === p.id ? T.chart.here : v.sea?.to === p.id ? T.chart.going : "";
        const n = jobsTo(v, p.id), job = n === 0 ? "" : T.chart.jobs(n);
        const label = [full, status, job].filter(Boolean).join(" · "), sig = JSON.stringify([name, label, n]);
        if (btn.dataset.sig !== sig) {
          btn.dataset.sig = sig;
          btn.setAttribute("aria-label", label);
          btn.replaceChildren(make("span", "chart-name", name));
          if (status !== "") btn.append(make("span", "chart-status", status));
          if (n > 0) {
            const mark = make("span", "jobs");
            mark.setAttribute("aria-hidden", "true");
            mark.append(icon("flag"), make("span", "", `${n}`));
            btn.append(mark);
          }
        }
      }

      // ── 다른 해역으로 ──
      for (const [id, btn] of exitBtns) btn.hidden = !exits.some((e) => exitId(e.here, e.there) === id);
      for (const { here, there } of exits) {
        const id = exitId(here, there);
        let btn = exitBtns.get(id);
        if (btn === undefined) {
          btn = make("button", "exit");
          btn.dataset.exit = id;
          // 건너편 항구를 고른 채 연다. 그 해역에서 섬 찾기 장을 보다 왔어도 항구가 보이는 뱃길 장으로 연다
          btn.addEventListener("click", () => { mode = "ways"; turnTo(there.region, there.id); portBtns.get(there.id)?.focus({ preventScroll: true }); });
          exitBtns.set(id, btn);
          chart.append(btn);
        }
        const [x] = exitAt.get(id) ?? [0.5];
        btn.style.left = `${x * 100}%`;
        btn.style.width = `${100 / Math.max(1, exits.length)}%`;
        const going = v.sea !== null && [v.sea.from, v.sea.to].includes(here.id) && [v.sea.from, v.sea.to].includes(there.id);
        // 두 길이 같은 해역으로 나가면 어느 항구에서 나가는지 눈에도 보인다. 넷이면 자리가 좁아 이름이 잘리니 뱃길로 알아본다.
        const twin = exits.length === 2 && exits[0].there.region === exits[1].there.region;
        const port = portName(v, copy, here.id), destination = T.chart.exit[there.region];
        const shownPort = short.get(`ports/${here.id}/${here.known ? "name" : "dim"}`) ?? port;
        const shownDestination = short.get(`ui/chart/exit/${there.region}`) ?? destination;
        const sig = JSON.stringify([env.copyRevision, port, shownPort, twin, going, destination, shownDestination]);
        if (btn.dataset.sig !== sig) {
          btn.dataset.sig = sig;
          const status = going ? ` · ${T.chart.going}` : "", from = T.chart.exitFrom(twin ? shownPort : port);
          btn.setAttribute("aria-label", T.chart.exitLabel(port, destination) + status);
          btn.replaceChildren(...copy.parts(copy.uiKo.chart.exitLabel).map((part) => typeof part === "string" ? part : part.slot === "from"
            ? make(twin ? "small" : "i", twin ? "from" : "sr", from) : shownDestination));
          if (going) btn.append(make("small", "", status));
        }
      }

      // ── 뱃길 ──
      const spots = ports.map((p) => ({ cell: p.cell, known: p.known, bond: bondOf(v, p.id) }));
      const lines = v.routes.flatMap(([a, b]) => {
        const pa = byId(v, a), pb = byId(v, b);
        if (pa === undefined || pb === undefined || (pa.region !== region && pb.region !== region)) return [];
        const end = (p: ChartPort, other: ChartPort): [number, number] => (p.region === region ? spot(p.cell) : exitAt.get(exitId(other, p)) ?? [0.5, 1]);
        return [{ id: `${a}-${b}`, a, b, curve: curveOf(v, end(pa, pb), end(pb, pa), [a, b]) }];
      });
      const routeSigNow = JSON.stringify([lines.map((l) => l.id), spots]);
      if (routeSigNow !== routeSig) {
        routeSig = routeSigNow;
        drawChart(paper, spots, spot, region);
        svg.replaceChildren();
        for (const l of lines) {
          const line = document.createElementNS("http://www.w3.org/2000/svg", "path");
          line.dataset.route = l.id;
          line.setAttribute("d", l.curve.d);
          svg.append(line);
        }
      }
      // 지금 항구에서 바로 나갈 수 있는 길을 밝힌다.
      const here = v.port?.id;
      for (const line of svg.querySelectorAll<SVGPathElement>("path")) {
        const l = lines.find((r) => r.id === line.dataset.route);
        line.toggleAttribute("data-near", here !== undefined && l !== undefined && (l.a === here || l.b === here));
      }

      // ── 바다에 있으면 뱃길 위 간 만큼의 배. 해역을 건너는 뱃길은 앞의 절반과 뒤의 절반을 두 장에 나눠 그린다 ──
      const s = v.sea, l = s === null ? undefined : lines.find((r) => (r.a === s.from && r.b === s.to) || (r.b === s.from && r.a === s.to));
      route = l?.curve;
      ship.hidden = s === null || l === undefined || shipIn !== region;
      if (s !== null && l !== undefined) {
        reverse = l.a !== s.from;
        cross = byId(v, s.from)?.region !== byId(v, s.to)?.region;
        mini.update(v);
        move(s);
      }

      // ── 고른 항구의 시세 ──
      syncMemo(v);
      syncPick(v, online);
    }

    return { el, update, progress, destroy: () => {} };
  };
}
