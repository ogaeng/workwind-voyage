import type { EventText, PortText, RuleCatalog } from "../content/types";
import type { CrewId, Fight, Game, GoodId, Job, Named, Pack, Past, Problem, Tales, View } from "../schema";
import { feeOf, guestAt, swapFor, treatCost } from "./crew";
import { clueAt } from "./clue";
import { dreamSteps } from "./captain";
import { canChoose } from "./events";
import { dyePrice } from "./dye";
import { exploreOf } from "./explore";
import { canMove, guess } from "./fight";
import { errandOf, payOf } from "./jobs";
import { spareOf } from "./hints";
import { investAt } from "./invest";
import { lastOf, sceneOf } from "./last";
import { buyTotals, buyPrice, firstPrice, sellPrice, sellTotals } from "./market";
import { candidateOrder, canName, chartedOf, cleanPlaceName, LAST_ISLE, nameAt, takenNames } from "./names";
import { canDrop, litCells, shardsOf, starsOf, unfoundOff } from "./off";
import { pastOf } from "./retire";
import { CREW, RULES, WANTED } from "./rules";
import { ownerAt, standingAt, yardAt } from "./rep";
import { goodsAt, nearFound, reach, regionOf, regionOpen } from "./sea";
import { capacity, type Kit, repairCost, speed, supplyFor, swapCost, usedCells } from "./ship";
import { taleAt } from "./tale";
import { arrived } from "./voyage";
import { isWanted } from "./wanted";

const MIN_MS = 60_000;

export type SummaryCatalog = {
  ports: readonly Pick<PortText, "id" | "name" | "dim">[];
  events: readonly (Pick<EventText, "id" | "pill"> & { shortPill?: string })[];
};

type SummaryCopy = SummaryCatalog & { T: { label: {
  somePort: string;
  fighting: string;
  sailing(port: string, minutes: number): string;
  offPort(port: string): string;
  docked(port: string): string;
  arrived(port: string): string;
} } };

/** 항구 이름. 가본 항구면 name, 아니면 dim. 알약에는 dim 대신 somePort. */
function portName(v: View, copy: SummaryCopy, portId: string | undefined, pill = false): string {
  const text = portId === undefined ? undefined : copy.ports.find((p) => p.id === portId);
  if (!text) return copy.T.label.somePort;
  if (v.ports.some((p) => p.id === portId && p.known)) return text.name;
  return pill ? copy.T.label.somePort : text.dim;
}

/** 내가 사고팔아 값이 눈에 띄게 움직였나. */
const swingOf = (steps: number): "up" | "down" | null => (steps >= RULES.swing ? "up" : steps <= -RULES.swing ? "down" : null);

/** 첫 항해의 길잡이. 할 일이 없으면 null. */
function tipOf(g: Game, sea: View["sea"], port: View["port"]): string | null {
  if (g.captain.n > 1) return null; // 둘째 선장부터는 처음 하는 사람이 아니다
  const hasGoods = Object.values(g.goods).some((n) => n > 0);
  if (g.arrivals === 0) {
    if (port) return !hasGoods && g.jobs.length === 0 && g.errand === null ? "buy" : "depart";
    if (sea) {
      if (sea.events.some((e) => e.state === "open")) return "event";
      return sea.arrived ? "enter" : null;
    }
    return null;
  }
  if (!port) return null;
  if (g.arrivals === 1) return hasGoods ? "sell" : g.jobs.length < RULES.jobsMax ? "pier" : null; // 다 팔았으면 부두의 일을 알린다. 의뢰를 다 맡았으면 알릴 것이 없다
  if (g.arrivals === 2) return "rumor";
  if (g.arrivals === 3) return "yard";
  return null;
}

/** 첫 정박에서 권하는 장사. 실은 물건이 있으면 그것을 산 값보다 비싸게 팔 이웃, 없으면 지금 살 수 있는 이 항구의 특산과 이웃 가운데 가장 많이 남는 짝. 값이 같으면 먼저 나온 짝. */
function leadOf(g: Game): View["lead"] {
  if (g.arrivals !== 0 || g.place.at !== "port") return null;
  const port = g.place.port;
  const held = (Object.keys(g.goods) as GoodId[]).filter((good) => spareOf(g, good) > 0); // 구해 오기 의뢰에 쓸 것은 팔 짐이 아니다
  if (held.length === 0 && capacity(g) - usedCells(g) < 1) return null;
  const here = g.sea.ports.find((p) => p.id === port);
  if (!here) return null;
  const specials = here.specials;
  // 짐·손님 의뢰나 심부름을 맡았으면 어차피 갈 그 항구에서 남는 장사를 먼저 짚는다. 거기서 남는 것이 없으면 이웃 모두에서 고른다.
  const bound = new Set([...g.jobs, ...(g.errand === null ? [] : [g.errand])].filter((j) => (j.kind === "carry" || j.kind === "ride" || j.kind === "errand") && j.to !== port).map((j) => j.to));
  const near = reach(g, port);
  const pick = (tos: readonly string[]): View["lead"] => {
    let best: View["lead"] = null;
    let bestGain = 0;
    for (const good of held.length > 0 ? held : specials) {
      const cost = firstPrice(g, port, good); // 산 것이 없으면 지금 사는 값
      if (held.length === 0 && cost > g.money) continue;
      for (const to of tos) {
        const gain = (sellPrice(g, to, good) - cost) * (held.length > 0 ? spareOf(g, good) : 1);
        if (gain > bestGain) {
          best = { good, to };
          bestGain = gain;
        }
      }
    }
    return best;
  };
  return pick(near.filter((to) => bound.has(to))) ?? pick(near);
}

/** 화면에 보낼 의뢰의 삯. 실제로 받을 삯으로 바꾸고, 바뀌는 것이 없으면 원래 객체를 그대로 둔다. */
function paidJob(g: Game, job: Job): Job {
  const pay = payOf(g, job);
  return pay === job.pay ? job : { ...job, pay };
}

/** 화면에 보낼 전투. 상대의 진짜 다음 행동(next)은 빼고, 할 수 있는 행동과 예상 피해만 넣는다. */
type FightView = NonNullable<NonNullable<View["sea"]>["fight"]>;
function fightView(f: Fight, kit: Kit): FightView {
  const can = canMove(f);
  const guesses: FightView["guess"] = {};
  for (const m of can) guesses[m] = guess(f, m, kit);
  return { foe: f.foe, event: f.event, me: f.me, them: f.them, range: f.range, wind: f.wind, turn: f.turn, mends: f.mends, aids: f.aids, ...(f.haul === true ? { haul: true as const } : {}), mine: f.mine, last: f.last, shown: f.shown, hits: f.hits, end: f.end, can, guess: guesses };
}

/** 먼 바다의 해도. 등급 3 전에는 비어 있다. 못 찾은 섬은 들은 이야기만 보내고 칸은 보내지 않는다. */
function farView(g: Game): Pick<View, "marks" | "clues" | "tried" | "isles" | "invested"> {
  if (!regionOpen(g, "far")) return { marks: [], clues: [], tried: [], isles: [], invested: {} };
  const isles = g.sea.discoveries.filter((d) => d.region === "far");
  return {
    marks: g.sea.marks,
    clues: isles.flatMap((d) => {
      const n: number = g.clues[d.id] ?? 0;
      if (d.hint === undefined || n === 0 || g.found.includes(d.id)) return [];
      return [{ id: d.id, hint: { dir: d.hint.dir, ...(n > 1 ? { dist: d.hint.dist } : {}), ...(n > 2 ? { mark: d.hint.mark } : {}) } }];
    }),
    tried: g.tried,
    isles: isles.filter((d) => g.found.includes(d.id)).map((d) => ({ id: d.id, cell: d.cell })),
    invested: g.invested,
  };
}

/** 지도 밖의 형편. 못 찾은 곳의 id와 자리는 앞 선장이 이름을 적은 곳만 보낸다. */
function offView(g: Game, past: Past[], cat: RuleCatalog, codex: readonly string[]): Pick<View, "off" | "shards" | "offmap" | "naming"> {
  const { places: kept, ends } = chartedOf(past);
  const off = g.sea.discoveries.filter((d) => d.region === "off");
  const mine = { n: g.captain.n, names: g.captain.names };
  const last = mine.names.find((x) => x.id === LAST_ISLE);
  const offmap: View["offmap"] = !regionOpen(g, "off") ? null : {
    lit: litCells(g),
    stars: starsOf(g, kept),
    glow: g.glow,
    left: unfoundOff(g).length,
    fresh: unfoundOff(g).filter((d) => !codex.includes(d.id)).length,
    places: off.flatMap((d) => {
      const found = g.found.includes(d.id);
      if (!found && !kept.some((k) => k.id === d.id)) return [];
      const said = nameAt([...past, mine], d.id, mine.n);
      return [{ id: d.id, cell: d.cell, found, name: said?.name ?? null, by: said?.by ?? null }];
    }),
    ends: last === undefined ? ends : [...ends, { n: mine.n, name: last.name }],
  };
  // 마지막 섬은 물려받지 않으므로 kept에 없다.
  const naming = [...off.map((d) => d.id), LAST_ISLE].filter((at) => canName(g, at)).map((at) => {
    const old = kept.find((k) => k.id === at)?.name;
    return { at, ...candidateOrder(g, at, cat.naming), kept: old === undefined || takenNames(g, past, at).has(cleanPlaceName(old)) ? null : old };
  });
  return { off: g.off, shards: regionOpen(g, "far") || g.captain.dream === "chart" ? shardsOf(g) : null, offmap, naming };
}

/** 선원마다 함께한 항해. 태운 적이 있거나 가 본 항구에서 기다리는 선원만. 내린 선원의 항구는 가 본 곳일 때만 적는다. */
function sailedOf(g: Game, ports: View["ports"]): View["captain"]["sailed"] {
  return (Object.keys(CREW) as CrewId[]).flatMap((crew) => {
    const mate = g.crew.find((m) => m.id === crew);
    const home = g.sea.ports.find((p) => p.crew === crew && ports.some((x) => x.id === p.id && x.known))?.id ?? null;
    if (mate === undefined && home === null) return [];
    const aboard = mate?.aboard ?? false;
    return [{ crew, n: mate?.sailed ?? 0, aboard, port: aboard ? null : home }];
  });
}

/** 선장 칸. 걸음과 선원, 수배의 형편은 고른 꿈에 따라 채운다. */
function captainView(g: Game, ports: View["ports"], past: Past[], now: number): View["captain"] {
  const { n, name, dream, ask, changed, done } = g.captain;
  const hunting = dream === "fleet" && done === null && g.beaten.includes("red");
  // 지도 밖에 갈 수 있기 전에는 이름을 적은 곳의 자리를 보내지 않는다.
  const veil = (names: Named[]): Named[] => (regionOpen(g, "off") ? names : names.map((x) => ({ ...x, cell: null })));
  const veiled = (p: Past): Past => ({ ...p, names: veil(p.names) });
  return {
    n, name, dream, ask, changed,
    steps: dream === null ? [] : dreamSteps(g, dream),
    sailed: dream === "promise" ? sailedOf(g, ports) : [],
    wanted: hunting
      ? {
          left: (["fog", "far"] as const).filter((r) => WANTED[r].some((f) => !g.beaten.includes(f))),
          blocked: g.jobs.some((j) => j.kind === "hunt" && !isWanted(j.foe)),
        }
      : null,
    names: veil(g.captain.names),
    me: done === null ? null : veiled(pastOf(g, null, now)),
    past: past.map(veiled),
  };
}

/** 게임 상태에서 화면에 보낼 것을 만든다. 씨앗·속사정·앞의 사건처럼 숨은 것은 넣지 않는다. */
export function makeView(
  g: Game,
  o: { cat: RuleCatalog; blowing: boolean; codex: string[]; notices: View["notices"]; problem: Problem | null; readOnly?: boolean; captains?: Past[]; tales?: Tales; now?: number },
): View {
  const docked = g.place.at === "port" ? g.place.port : null;
  // 등급 1이면 가까운 바다의 항구와 뱃길만 보인다.
  const ports = g.sea.ports.filter((p) => regionOpen(g, p.region)).map((p) => {
    const memo = g.memo[p.id] ?? null;
    return { id: p.id, region: p.region, cell: p.cell, owner: p.owner, known: memo !== null || docked === p.id, memo };
  });
  const rumors = g.rumors
    .filter((x) => x.heard)
    .map((x) => ({ from: x.from, port: x.port, good: x.good, dir: x.dir, left: x.left, teller: x.teller }));

  let sea: View["sea"] = null;
  if (g.place.at === "sea") {
    const v = g.place.voyage;
    // 이 항해의 해역. 선택마다 치를 수 있는지는 그 해역으로 셈한다.
    const region = regionOf(g.sea, v.from, v.to);
    // 앞의 사건과 글이 없는 사건은 숨긴다. index는 원래 배열에서의 번호다.
    const events = v.events.flatMap((e, index) => {
      if (e.state === "ahead") return [];
      const text = o.cat.events.find((t) => t.id === e.id);
      if (!text) return [];
      return [{ index, id: e.id, atMs: e.atMs, state: e.state, choice: e.choice, outcome: e.outcome, ...(e.got === undefined ? {} : { got: e.got }), can: text.choices.map((c) => canChoose(g, c, region)) }];
    });
    sea = { from: v.from, to: v.to, lengthMs: v.lengthMs, sailedMs: v.sailedMs, arrived: arrived(g), short: v.short, events, ...(v.explore === undefined ? {} : { explore: v.explore }), ...(v.last === undefined ? {} : { last: { dream: v.last.dream, scene: sceneOf(v, g.captain.names)! } }), fight: v.fight === null ? null : fightView(v.fight, g) };
  }

  let port: View["port"] = null;
  if (docked !== null) {
    const id = docked;
    const sp = g.sea.ports.find((p) => p.id === id);
    const free = Math.max(0, capacity(g) - usedCells(g));
    const goods = goodsAt(g, id).map((good) => {
      // 타입 주석이 없으면 리터럴이 string으로 벌어진다.
      const mark: "special" | "want" | "plain" = sp?.specials.includes(good) ? "special" : sp?.wants.includes(good) ? "want" : "plain";
      // 사는 누적 값은 남은 칸까지 셈한 뒤 돈이 되는 것만 남긴다.
      const totals: number[] = [];
      for (const t of buyTotals(g, good, free)) {
        if (t > g.money) break;
        totals.push(t);
      }
      return {
        good,
        mark,
        swing: swingOf(g.market[id]?.[good]?.steps ?? 0),
        buy: buyPrice(g, id, good),
        sell: sellPrice(g, id, good),
        buyTotals: totals,
        sellTotals: sellTotals(g, good, g.goods[good] ?? 0),
      };
    });
    // 길마다 그 길의 해역으로 셈한다. 보급은 항해 재주 supply만큼 줄어 든다.
    const departs = reach(g, id).map((to) => {
      const region = regionOf(g.sea, id, to);
      const supply = supplyFor(g, region);
      const ms = Math.round(RULES.region[region].ms / speed(g, g.supply < supply));
      return { to, ms, tailwindMs: Math.min(g.tailwindMs, Math.floor(ms * RULES.tailwindShare)), supply };
    });
    const guest = guestAt(g, id), owner = ownerAt(g, id);
    port = {
      id,
      goods,
      yard: yardAt(g, id),
      ships: g.grade >= 2 ? (sp?.ships ?? []).filter((s) => s !== g.ship).map((s) => ({ id: s, cost: swapCost(g, s) })) : [],
      dye: dyePrice(g, id),
      guest: guest === null ? null : { id: guest, tale: g.crew.find((m) => m.id === guest)?.tale ?? o.tales?.[guest] ?? 0, fee: feeOf(g, id, guest), swap: swapFor(g, guest) },
      treat: treatCost(g),
      owner: owner === null ? null : { id: owner, standing: standingAt(g, id) },
      repairCost: repairCost(g),
      // 적대인 세력의 항구에서는 부탁을 보여주지 않는다.
      offers: standingAt(g, id) === "hostile" ? [] : (g.offers[id] ?? []).map((j) => paidJob(g, j)),
      errand: errandOf(g),
      canHear: g.rumors.some((x) => x.from === id && !x.heard),
      departs,
      explore: exploreOf(g),
      last: lastOf(g),
      clue: clueAt(g),
      invest: investAt(g, id),
      tale: taleAt(g),
      share: g.place.at === "port" ? (g.place.share ?? null) : null,
      drops: (Object.keys(g.goods) as GoodId[]).filter((good) => canDrop(g, good)),
    };
  }

  return {
    revision: g.revision,
    blowing: o.blowing,
    money: g.money,
    supply: g.supply,
    hull: g.hull,
    grade: g.grade,
    arrivals: g.arrivals,
    cells: { used: usedCells(g), max: capacity(g) },
    goods: g.goods,
    ship: g.ship,
    parts: g.parts,
    dyes: g.dyes,
    crew: g.crew,
    rep: g.rep,
    hasTailwind: g.tailwindMs > 0,
    tailwindMs: g.tailwindMs,
    ports,
    routes: g.sea.routes.filter(([a, b]) => regionOpen(g, regionOf(g.sea, a)) && regionOpen(g, regionOf(g.sea, b))),
    sea,
    port,
    jobs: g.jobs.map((j) => paidJob(g, j)),
    errand: g.errand,
    rumors,
    found: g.found,
    nearFound: nearFound(g),
    codex: o.codex,
    log: g.log,
    ...(g.bonds === undefined ? {} : { bonds: g.bonds }),
    ...(g.pastVisits === undefined ? {} : { pastVisits: g.pastVisits }),
    fog: g.fog,
    far: g.far,
    ...farView(g),
    ...offView(g, o.captains ?? [], o.cat, o.codex),
    captain: captainView(g, ports, o.captains ?? [], o.now ?? 0),
    tip: tipOf(g, sea, port),
    lead: leadOf(g),
    notices: o.notices,
    problem: o.problem,
    ...(o.readOnly === true ? { readOnly: true as const } : {}),
  };
}

/** 서버에서 새 상태가 오기 전까지 화면이 스스로 흘리는 시간. 도착 여부는 서버가 정하므로 바꾸지 않는다. */
export function live(v: View, sinceMs: number): View {
  const s = v.sea;
  if (!v.blowing || !s || s.sailedMs >= s.lengthMs || sinceMs <= 0) return v;
  return { ...v, sea: { ...s, sailedMs: Math.min(s.lengthMs, s.sailedMs + sinceMs) } };
}

/** 지금 필요한 그림 묶음. 안개 그림은 큰 배이거나 안개 해역에 있거나 갈 때, 선원 그림(고른 배의 그림도 들었다)은 큰 배이거나 탄 선원이나 지난 선장이 있을 때, 먼 바다와 지도 밖의 그림은 저마다 그곳에 갈 배일 때, 마지막 장면의 그림은 꿈을 골랐을 때. 지난 선장이 있으면 물려받은 도감과 지난 배를 그려야 해서 모든 해역의 그림이 다 든다. */
export function packsFor(v: View): Pack[] {
  const inFog = [v.port?.id, v.sea?.to].some((id) => id !== undefined && v.ports.some((p) => p.id === id && p.region === "fog"));
  const past = v.captain.past.length > 0;
  return ["near", ...(v.grade >= 2 || inFog || past ? (["fog"] as const) : []), ...(v.grade >= 2 || v.crew.some((m) => m.aboard) || past ? (["crew"] as const) : []), ...(v.grade >= 3 || past ? (["far"] as const) : []), ...(v.grade >= 4 || past ? (["off"] as const) : []), ...(v.captain.dream !== null ? (["dream"] as const) : [])];
}

/** 일바람만으로 사이드바의 분 표시가 바뀌기까지. 정각이면 다음 분까지 기다린다. */
export function sidebarDelay(v: View): number | null {
  const s = v.sea;
  if (!v.blowing || !s || s.fight !== null || s.sailedMs >= s.lengthMs) return null;
  return (s.lengthMs - s.sailedMs) % MIN_MS || MIN_MS;
}

/** 사이드바 글. 싸우는 중이면 전투 중, 정박 중이면 항구 이름, 바다면 방향과 남은 시간. */
export function sidebarLabel(v: View, copy: SummaryCopy): string {
  const { label } = copy.T;
  const s = v.sea;
  if (s) {
    if (s.fight !== null) return label.fighting;
    const name = portName(v, copy, s.to);
    if (s.sailedMs >= s.lengthMs) return label.offPort(name);
    return label.sailing(name, Math.max(1, Math.ceil((s.lengthMs - s.sailedMs) / MIN_MS)));
  }
  return label.docked(portName(v, copy, v.port?.id));
}

/** 전투, 열린 사건, 도착 순이다. 약칭을 쓰면 읽기와 도움말에는 원문을 남긴다. */
export function pillLabel(v: View, copy: SummaryCopy): { label: string; title?: string } | null {
  const s = v.sea;
  if (!s) return null;
  const { label } = copy.T;
  if (s.fight !== null) return { label: label.fighting };
  const open = s.events.find((e) => e.state === "open");
  if (open) {
    const text = copy.events.find((e) => e.id === open.id);
    if (text) return text.shortPill === undefined ? { label: text.pill } : { label: text.shortPill, title: text.pill };
  }
  if (s.sailedMs >= s.lengthMs) return { label: label.arrived(portName(v, copy, s.to, true)) };
  return null;
}

type NoticeCopy = {
  untitled: string;
  notice: Record<View["notices"][number]["kind"], (title: string, n: number) => string>;
};

/** 알림 한 줄. 승인을 묻는 것을 먼저 알린다. */
export function noticeLine(v: View, T: NoticeCopy): { text: string; agentId: string } | null {
  const first = v.notices.find((n) => n.kind === "asking") ?? v.notices.find((n) => n.kind === "done");
  if (first === undefined) return null;
  let count = 0;
  for (const n of v.notices) if (n.kind === first.kind) count++;
  return { text: T.notice[first.kind](first.title ?? T.untitled, count - 1), agentId: first.agentId };
}