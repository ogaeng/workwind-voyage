/** 해상 전투 한 수. 상대가 다음 행동을 예고하고, 우리가 하나를 고르면 둘이 함께 벌어진다. */
import type { Fight, FoeId, FoeMove, Game, Move, Side } from "../schema";
import { CREW, FOES, MOVES, PARTS, RULES, SKILLS } from "./rules";
import type { FoeSpec } from "./rules";
import { kitSum, type Kit } from "./ship";

/** 상대의 다음 행동을 정하는 데 필요한 전투의 일부. */
type FightRead = Pick<Fight, "foe" | "range" | "them" | "last" | "turn">;
/** 한 수를 세고 난 상태. hits는 늘 차 있고, next와 shown은 strike가 채운다. */
type Step = Omit<Fight, "hits" | "next" | "shown"> & { hits: { me: Side; them: Side } };

/** 운이 없는 난수. 예상 피해와 부선장의 고르기에만 쓴다. */
const even = (): number => 0.5;

/** 거리를 한 칸 옮긴다. 0 아래, 2 위로는 가지 않는다. */
function stepRange(range: Fight["range"], d: number): Fight["range"] {
  const n = Math.min(2, Math.max(0, range + d));
  if (n === 0) return 0;
  if (n === 1) return 1;
  return 2;
}

/** 상대가 할 수 있는 행동인가. 사슬은 중간·가까움, 산탄과 올라타기는 가까움, 움직이기는 돛이 있어야 한다. */
function foeCan(a: FoeMove, f: FightRead): boolean {
  if (a === "chain") return f.range >= 1;
  if (a === "grape" || a === "board") return f.range === 2;
  if (a === "close") return f.range < 2 && f.them.sail > 0;
  if (a === "open") return f.range > 0 && f.them.sail > 0;
  return true;
}

/** 그때의 버릇. turn: 마친 수. phases가 있는 상대는 세 수마다 다음 버릇으로 바뀌고 마지막 버릇에 머문다. */
export function habitOf(foe: FoeId, turn: number): { w: FoeSpec["w"]; feint: number } {
  const spec: FoeSpec = FOES[foe];
  return spec.phases?.[Math.min(2, Math.floor(turn / 3))] ?? { w: spec.w, feint: spec.feint };
}

/** 상대의 다음 행동: 가중표 순서로 할 수 있는 것만 두고 가중치로 하나 고른다. */
function foeNext(f: FightRead, r: () => number): FoeMove {
  const spec = FOES[f.foe];
  // 가중표의 키는 모두 FoeMove라 순서대로 쓴다.
  const entries = Object.entries(habitOf(f.foe, f.turn).w) as [FoeMove, number][];
  // 고치기는 선체가 처음보다 3 이상 상했을 때만, 큰 포격과 막기는 방금 한 것이면 뺀다.
  const able = entries.filter(
    ([a]) =>
      foeCan(a, f) &&
      !(a === "mend" && f.them.hull > spec.hull - 3) &&
      !(a === "heavy" && f.last === "heavy") &&
      !(a === "brace" && f.last === "brace"),
  );
  let t = able.reduce((sum, [, n]) => sum + n, 0) * r();
  for (const [a, n] of able) {
    t -= n;
    if (t < 0) return a;
  }
  return "iron";
}

/** 상대에게 보이는 행동: 큰 포격이 막기처럼 보일 때만 속임수를 쓰고, 난수를 한 번 꺼낸다. */
function foeShown(next: FoeMove, foe: FoeId, turn: number, r: () => number): FoeMove {
  const { feint } = habitOf(foe, turn);
  return next === "heavy" && feint > 0 && r() < feint ? "brace" : next;
}

/** 한 수를 센다. 상대의 행동 it을 받아 피해·고치기·거리·바람을 모형의 순서로 셈한다. 다음 행동은 정하지 않는다. */
function play(f: Fight, move: Move, it: FoeMove, kit: Kit, r: () => number): Step {
  const F = RULES.fight;
  const S = F.skill;
  const again = f.mine === move;
  const moved = move === "close" || move === "open";
  const skill = SKILLS.find((s) => s === move);
  const g = (it === "brace" ? F.brace : 1) * (again ? F.again : 1);
  const cut = move === "dodge" ? (again ? F.dodgeAgain : F.dodge) : moved ? F.move : skill === "tack" ? S.tack : 1;
  const wi = f.wind > 0 ? 1 : 0;
  const fw = f.wind < 0 ? 1 : 0;
  const luck = () => {
    const x = r();
    return x < F.luck ? 1 : x > 1 - F.luck ? -1 : 0;
  };
  const me: Side = { ...f.me };
  const them: Side = { ...f.them };
  let range = f.range;
  let wind = f.wind;
  let mends = f.mends;
  const hits = { me: { hull: 0, sail: 0, crew: 0 }, them: { hull: 0, sail: 0, crew: 0 } };
  // 피해를 준다. 0 아래로 내려가지 않고, 실제로 줄어든 양은 hits에 적는다.
  const hurt = (who: "me" | "them", k: keyof Side, n: number) => {
    const u = who === "me" ? me : them;
    const d = Math.max(0, Math.round(n));
    hits[who][k] += Math.min(d, u[k]);
    u[k] = Math.max(0, u[k] - d);
  };

  // 우리 쇠공: 멀면 약하고, 부품의 iron과 멀 때의 far를 더한다.
  if (move === "iron") {
    const base = (f.range === 0 ? F.ironFar : F.iron) + kitSum(kit, "iron") + (f.range === 0 ? kitSum(kit, "far") : 0);
    hurt("them", "hull", (base + wi + luck()) * g);
  }
  // 우리 사슬: 돛을 친다.
  if (move === "chain") hurt("them", "sail", (F.chain + kitSum(kit, "chain") + wi) * g);
  // 우리 산탄: 선원을 친다. 상대가 올라타는 중이면 세다.
  if (move === "grape") hurt("them", "crew", ((it === "board" ? F.grapeBoard : F.grape) + kitSum(kit, "grape") + wi) * g);
  // 우리가 움직이는데 바람이 우리 편이면 선체를 들이받는다.
  if (moved && wi) hurt("them", "hull", F.ram * g);
  // 선원의 재주: aim은 거리·바람·막기와 상관없이 선체만, salvo는 선체·돛·선원에 저마다(막으면 절반), bribe는 상대 선원만(막기의 배수는 곱하지 않는다).
  if (skill === "aim") hurt("them", "hull", S.aim + kitSum(kit, "iron"));
  if (skill === "salvo") {
    const sg = it === "brace" ? F.brace : 1;
    hurt("them", "hull", S.salvo * sg);
    hurt("them", "sail", S.salvo * sg);
    hurt("them", "crew", S.salvo * sg);
  }
  if (skill === "bribe") hurt("them", "crew", S.bribe);
  // slip과 bribe는 상대의 공격을 무력화한다: slip은 우리가 아무것도 맞지 않고, bribe는 상대가 아무것도 하지 않는다.
  if (skill !== "slip" && skill !== "bribe") {
    const { hit = 0 } = FOES[f.foe];
    // 상대의 큰 포격: 단 부품의 guard 합만큼 덜어 준다. 덜고도 하나는 남긴다.
    if (it === "heavy") {
      const n = Math.max(1, F.heavy + hit + fw - kitSum(kit, "guard"));
      hurt("me", "hull", n * cut);
    }
    // 상대의 쇠공·사슬·산탄: 우리와 같고, 피하기·움직이기의 배수를 곱한다.
    // 두꺼운 판(guard 2)은 쇠공도 하나 덜어 준다. 덜고도 하나는 남긴다.
    if (it === "iron") {
      const n = (f.range === 0 ? F.ironFar : F.iron) + hit + fw + luck();
      const thick = Math.max(0, PARTS[kit.parts.plate].guard - 1);
      hurt("me", "hull", (thick > 0 ? Math.max(Math.min(1, n), n - thick) : n) * cut);
    }
    if (it === "chain") hurt("me", "sail", (F.chain + fw) * cut);
    if (it === "grape") hurt("me", "crew", (F.grape + fw) * cut);
    // 상대의 올라타기: 피하면 선원은 절반, 선체는 없다. 벌리거나 산탄이면 올라타지 못한다.
    if (it === "board" && move !== "open" && move !== "grape") {
      hurt("me", "crew", F.foeBoard.crew * (move === "dodge" ? 0.5 : 1));
      hurt("me", "hull", move === "dodge" ? 0 : F.foeBoard.hull);
    }
  }
  // 우리가 올라타기: 상대가 막거나 함께 올라타거나 이어서 하면 지는 쪽이 된다.
  if (move === "board") {
    if (it === "board" || it === "brace" || again) {
      hurt("me", "crew", F.boardLose.me);
      hurt("them", "crew", F.boardLose.them);
    } else if (me.crew >= them.crew) {
      hurt("them", "crew", F.boardWin.them);
      hurt("me", "crew", F.boardWin.me);
    } else {
      hurt("them", "crew", F.boardLose.them);
      hurt("me", "crew", F.boardLose.me);
    }
  }
  // 선체가 0이 된 쪽은 고치지 못한다. 가라앉은 배가 같은 수에 되살아나지 않게 한다.
  // 우리가 고치기: 선체가 돛의 두 배 이하면 선체를, 아니면 돛을 고친다.
  if (move === "mend") mends -= 1;
  if (move === "mend" && me.hull > 0) {
    const k: "hull" | "sail" = me.hull <= me.sail * 2 ? "hull" : "sail";
    const cap = k === "hull" ? RULES.hullMax : F.sail;
    const mended = k === "hull" ? F.mendHull : F.mendSail;
    me[k] = Math.min(cap, me[k] + mended);
  }
  // 상대의 고치기: 선체만, 두 점. bribe는 상대가 고치지 않는다.
  if (it === "mend" && skill !== "bribe" && them.hull > 0) them.hull += F.foeMend;
  // 선원의 재주: 상대의 수를 다 맞은 뒤에는 soup이 선원을, stitch이 선체와 돛을 고친다. 0인 것은 못 올리고, 고치기 횟수는 그대로다.
  if (skill === "soup" && me.crew > 0) me.crew = Math.min(F.crew, me.crew + S.soup);
  if (skill === "stitch" && me.hull > 0) {
    me.hull = Math.min(RULES.hullMax, me.hull + S.stitch.hull);
    me.sail = Math.min(F.sail, me.sail + S.stitch.sail);
  }
  // 거리: 우리가 먼저, 그다음 상대가 한 칸씩. bribe는 상대가 움직이지 않는다.
  if (move === "close") range = stepRange(range, 1);
  if (move === "open") range = stepRange(range, -1);
  if (skill !== "bribe" && it === "close") range = stepRange(range, 1);
  if (skill !== "bribe" && it === "open") range = stepRange(range, -1);
  // 바람: tack은 상대의 움직임과 상관없이 우리 편이 된다. 큰 포격이나 올라타기를 피하거나(dodge와 slip), 상대 편 바람에서 공격을 피하면 우리 편이 된다.
  // bribe는 상대의 바람 변화가 없다. 그렇지 않고 상대가 거리를 바꾸면 우리 편은 없음으로, 나머지는 상대 편으로. 그 밖에 우리 편 바람에서 쏘거나 움직이면 없음이 된다.
  if (skill === "tack" || ((move === "dodge" || skill === "slip") && (it === "heavy" || it === "board" || (f.wind < 0 && (it === "iron" || it === "chain" || it === "grape"))))) {
    wind = 1;
  } else if (skill !== "bribe" && (it === "open" || it === "close")) {
    wind = wind > 0 ? 0 : -1;
  } else if (wind > 0 && (move === "iron" || move === "chain" || move === "grape" || moved)) {
    wind = 0;
  }

  // 돛이 0인 배는 바람을 잡지 못한다. 한쪽만 돛을 잃었으면 바람은 돛이 남은 쪽의 것이다.
  if (them.sail <= 0 && me.sail > 0) wind = 1;
  if (me.sail <= 0 && them.sail > 0) wind = -1;

  const turn = f.turn + 1;
  let end: Fight["end"] = null;
  if (me.hull <= 0 || me.crew <= 0) end = "lose";
  else if (them.hull <= 0 || them.crew <= 0) end = "win";
  else if (turn >= F.turns) end = "part";
  return {
    foe: f.foe,
    event: f.event,
    me,
    them,
    range,
    wind,
    turn,
    mends,
    // 재주를 쓰면 그 재주 하나만 사라진다. 받은 f.aids는 고치지 않는다.
    aids: f.aids.filter((s) => s !== skill),
    // haul 재주를 쓰면 그 수가 끝나고도 흥정 플래그가 남는다. 이미 쓴 것은 그대로 이어진다.
    ...(f.haul === true || skill === "haul" ? { haul: true as const } : {}),
    mine: move,
    last: it,
    hits,
    end,
  };
}

/** 전투를 연다. 우리는 배의 선체와 정해진 돛·선원, 상대는 FOES 그대로. 중간 거리, 바람 없이 시작하고 상대의 다음 행동을 정한다. */
export function startFight(g: Game, foe: FoeId, event: number, r: () => number): Fight {
  const spec = FOES[foe];
  const them: Side = { hull: spec.hull, sail: spec.sail, crew: spec.crew };
  const read: FightRead = { foe, range: 1, them, last: null, turn: 0 };
  const next = foeNext(read, r);
  return {
    foe,
    event,
    me: { hull: g.hull, sail: RULES.fight.sail, crew: RULES.fight.crew },
    them,
    range: 1,
    wind: 0,
    turn: 0,
    mends: RULES.fight.mends,
    // 탄 선원 가운데 사기가 있는 사람의 재주만, 탄 순서대로.
    aids: g.crew.filter((c) => c.aboard && c.mood > 0).map((c) => CREW[c.id].skill),
    mine: null,
    last: null,
    shown: foeShown(next, foe, 0, r),
    hits: null,
    end: null,
    next,
  };
}

/** 지금 할 수 있는 행동. MOVES의 순서로, 그다음 남은 재주(거리와 돛을 가리지 않는다). 전투가 끝났으면 빈 목록. */
export function canMove(f: Fight): Move[] {
  if (f.end !== null) return [];
  return [
    ...MOVES.filter((m) => {
      if (m === "chain") return f.range >= 1;
      if (m === "grape" || m === "board") return f.range === 2;
      if (m === "close") return f.range < 2 && f.me.sail > 0;
      if (m === "open") return f.range > 0 && f.me.sail > 0;
      if (m === "mend") return f.mends > 0;
      return true; // 쇠공과 피하기는 늘.
    }),
    ...f.aids,
  ];
}

/** 한 수를 겨룬다. 못 하는 행동이거나 끝났으면 받은 f를 그대로 돌려준다. */
export function strike(f: Fight, move: Move, kit: Kit, r: () => number): Fight {
  if (!canMove(f).includes(move)) return f;
  const n = play(f, move, f.next, kit, r);
  if (n.end !== null) return { ...n, next: f.next, shown: f.shown };
  const next = foeNext(n, r);
  return { ...n, next, shown: foeShown(next, f.foe, n.turn, r) };
}

/** 예상 피해. 상대가 보인 행동대로 하고, 운 없이 셈한 피해다. 고치기에는 나아질 양도 넣는다. 숨은 next는 읽지 않는다. */
export function guess(f: Fight, move: Move, kit: Kit): { them: Side; me: Side; mend?: { hull: number; sail: number; crew?: number } } {
  if (!canMove(f).includes(move)) return { them: { hull: 0, sail: 0, crew: 0 }, me: { hull: 0, sail: 0, crew: 0 } };
  const n = play(f, move, f.shown, kit, even);
  const { them, me } = n.hits;
  const skill = SKILLS.find((s) => s === move);
  // 맞은 뒤에 고치므로, 맞고 남은 것에서 얼마나 올랐는지를 센다. mend와 stitch은 선체·돛을, soup은 선원만 올린다.
  if (move === "mend" || skill === "stitch") return { them, me, mend: { hull: n.me.hull - (f.me.hull - me.hull), sail: n.me.sail - (f.me.sail - me.sail) } };
  if (skill === "soup") return { them, me, mend: { hull: 0, sail: 0, crew: n.me.crew - (f.me.crew - me.crew) } };
  return { them, me };
}

/** 한 수 뒤의 형편을 점수로: 이기거나 지면 끝값, 아니면 선체·돛·선원·바람을 더해 점수를 매긴다. */
function score(n: Step): number {
  const w = RULES.fight.worth;
  if (n.end === "win") return w.end;
  if (n.end === "lose") return -w.end;
  return (
    w.me.hull * n.me.hull + w.me.crew * n.me.crew + w.me.sail * n.me.sail -
    w.them.hull * n.them.hull - w.them.crew * n.them.crew - w.them.sail * n.them.sail +
    n.wind * w.wind
  );
}

/** 보인 행동을 보고 고르는 가장 나은 수. 같으면 MOVES에서 앞선 것. 숨은 next는 읽지 않는다. */
export function readMove(f: Fight, kit: Kit): Move {
  let best: Move = "iron"; // 끝난 전투에는 고를 행동이 없어 쇠공으로 둔다.
  let top = -Infinity;
  for (const m of canMove(f)) {
    const s = score(play(f, m, f.shown, kit, even));
    if (s > top) {
      top = s;
      best = m;
    }
  }
  return best;
}

/** 부선장의 수: mateReads만큼은 보인 행동을 읽고, 나머지는 단순하게(선체 5 미만이면 고치기, 아니면 쇠공). 선원의 재주는 선장이 시켜야 쓴다. */
export function mateMove(f: Fight, kit: Kit, r: () => number): Move {
  if (r() < RULES.fight.mateReads) return readMove({ ...f, aids: [] }, kit);
  if (f.me.hull < RULES.fight.mateMendAt && f.mends > 0) return "mend";
  return "iron";
}