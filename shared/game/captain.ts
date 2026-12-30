import type { Captain, DreamId, Faction, Game, LogEntry } from "../schema";
import { addLog } from "./bond";
import { LAST_ISLE } from "./names";
import { shardsOf } from "./off";
import { standing } from "./rep";
import { CREW, FACTIONS, ROLES, RULES, WANTED } from "./rules";
import { regionOf } from "./sea";

/** 꿈의 한 걸음. n이 max면 채웠다. */
export type Step = { n: number; max: number };

/** 새 선장. 아직 꿈이 없고 한 일도 없다. */
export function newCaptain(n: number, name: string | null): Captain {
  return { n, name, dream: null, ask: "no", changed: false, done: null, best: RULES.start.money, since: null, fought: false, kin: [], names: [] };
}

/** max에서 멈추는 걸음. */
const step = (n: number, max: number): Step => ({ n: Math.min(n, max), max });

/** 투자를 받는 해역의 수: 가까운 바다, 안개 해역, 먼 바다. 지도 밖은 받지 않는다. */
const BUILT = 3;
/** 끝까지 키운 항구가 있는 해역의 수. */
const builtRegions = (g: Game): number =>
  new Set(Object.entries(g.invested).filter(([, s]) => s === 3).map(([port]) => regionOf(g.sea, port))).size;

/** 그 꿈의 첫째와 둘째 걸음. 이 선장의 기록으로 센다. */
export function dreamSteps(g: Game, dream: DreamId): [Step, Step] {
  switch (dream) {
    case "trade":
      return [step(g.captain.best, RULES.dream.money), step(builtRegions(g), BUILT)];
    case "promise": {
      const roles = new Set(g.crew.filter((m) => m.aboard).map((m) => CREW[m.id].role));
      const sailed = g.crew.filter((m) => m.sailed >= RULES.dream.sailed).length;
      return [step(roles.size, ROLES.length), step(sailed, Object.keys(CREW).length)];
    }
    case "fleet": {
      const wanted: readonly string[] = [...WANTED.fog, ...WANTED.far];
      return [step(g.beaten.includes("red") ? 1 : 0, 1), step(g.beaten.filter((f) => wanted.includes(f)).length, wanted.length)];
    }
    case "chart":
      return [step(shardsOf(g).n, RULES.shards), step(g.captain.names.filter((x) => x.id !== LAST_ISLE).length, RULES.named)];
  }
}

/** 안개 해역의 항구에 들어가 봤으면 꿈을 묻는다. 입항한 뒤에 부른다. */
export function askDream(g: Game): Game {
  if (g.captain.ask !== "no" || g.place.at !== "port") return g;
  const seen = [g.place.port, ...Object.keys(g.memo)].some((port) => regionOf(g.sea, port) === "fog");
  return seen ? { ...g, captain: { ...g.captain, ask: "new" } } : g;
}

/** 꿈을 고르거나 한 번 바꾼다. */
export function chooseDream(g: Game, dream: DreamId, name?: string): Game {
  const c = g.captain;
  if (g.place.at !== "port" || c.ask === "no" || c.done !== null) return g;
  if (c.dream !== null && (c.dream === dream || c.changed)) return g;
  return { ...g, captain: { ...c, dream, ask: "seen", changed: c.dream !== null, name: c.name ?? name ?? null } };
}

/** 꿈 고르기를 미룬다. */
export function laterDream(g: Game): Game {
  const c = g.captain;
  if (g.place.at !== "port" || c.ask !== "new" || c.dream !== null) return g;
  return { ...g, captain: { ...c, ask: "seen" } };
}

/** 이룬 것을 선장 칸에서 봤다고 적는다. */
export function dreamSeen(g: Game): Game {
  const done = g.captain.done;
  if (done === null || done.seen) return g;
  return { ...g, captain: { ...g.captain, done: { ...done, seen: true } } };
}

/** 앞에서는 덜 찼고 뒤에서는 찬 걸음을 일지에 적는다. 바다에서 찼으면 다음 입항의 번호다. */
function logSteps(before: Game, after: Game, now: number): Game {
  const dream = after.captain.dream;
  if (dream === null || before.captain.dream !== dream) return after;
  const was = dreamSteps(before, dream);
  const is = dreamSteps(after, dream);
  const n = after.place.at === "port" ? after.arrivals : after.arrivals + 1;
  let g = after;
  for (const i of [0, 1] as const) {
    if (was[i].n >= was[i].max || is[i].n < is[i].max) continue;
    const entry: LogEntry = { k: "step", dream, step: i === 0 ? 1 : 2, n, at: now };
    g = addLog(g, entry);
  }
  return g;
}

/** 행동 앞뒤를 견주어 선장의 기록을 적는다. applyAction의 끝에서 부른다. */
export function keepRecord(before: Game, after: Game, now: number): Game {
  const c = after.captain;
  const best = Math.max(c.best, after.money);
  const left = before.place.at === "port" && after.place.at === "sea";
  const since = c.since === null && left && before.arrivals === 0 ? now : c.since;
  const fought = after.place.at === "sea" && after.place.voyage.fight !== null ? true : c.fought;
  const joined: Faction[] = FACTIONS.filter((f) => !c.kin.includes(f) && standing(after.rep[f]) === "kin");
  const same = best === c.best && since === c.since && fought === c.fought && joined.length === 0;
  const next = same ? after : { ...after, captain: { ...c, best, since, fought, kin: [...c.kin, ...joined] } };
  return logSteps(before, next, now);
}
