import type { Game, LogEntry, PortId } from "../schema";
import { RULES } from "./rules";

/** 항구와 친한 정도. 1 처음, 2 단골, 3 오랜 단골. */
export type Bond = 1 | 2 | 3;

const pointsOf = (e: LogEntry): number => (e.k === "voyage" ? RULES.bond.visit : e.k === "job" ? RULES.bond.job : 0);

/** 단골 셈에 쓰는 기록. */
type History = Pick<Game, "log" | "bonds" | "pastVisits">;

/** 일지에서 빠진 들름. 들름 기록이 없는 옛 자료는 점수가 있으면 두 번 들른 것으로 본다. */
const lostOf = (g: Pick<Game, "bonds" | "pastVisits">, port: PortId): number =>
  g.pastVisits?.[port] ?? ((g.bonds?.[port] ?? 0) > 0 ? 2 : 0);

/**
 * 들른 것과 그 항구에서 마친 의뢰·심부름으로 셈한다. 일지에서 버려진 줄의 점수는 bonds에, 들름은 pastVisits에 쌓여 있다.
 * before를 주면 그 항해 앞의 기록만 본다. bondOf와 bondState가 같은 셈을 쓰게 한다.
 */
function tally(g: History, port: PortId, before: number): { points: number; visits: number } {
  let points = g.bonds?.[port] ?? 0, visits = lostOf(g, port);
  for (const e of g.log) {
    if (e.k === "voyage" && e.n === 1 && e.from === port) visits += 1; // 처음 떠난 항구는 이미 한 번 들른 셈이다
    if (e.n >= before || (e.k !== "voyage" && e.k !== "job") || e.to !== port) continue;
    points += pointsOf(e);
    if (e.k === "voyage") visits += 1;
  }
  return { points, visits };
}

/** 점수와 들른 횟수에서 단계로. 한 번뿐 들른 항구는 의뢰를 몇 개 마쳐도 단골이 아니다. */
const bondFrom = (points: number, visits: number): Bond =>
  visits < 2 ? 1 : points >= RULES.bond.steps[1] ? 3 : points >= RULES.bond.steps[0] ? 2 : 1;

/** 이 항구와 친한 정도. */
export function bondOf(g: History, port: PortId, before = Infinity): Bond {
  const { points, visits } = tally(g, port, before);
  return bondFrom(points, visits);
}

/** 지금 단계, 다음 단계까지 남은 점수, 점수는 찼지만 한 번 더 들러야 하는지. */
export function bondState(g: History, port: PortId, before = Infinity): { bond: Bond; left: number; again: boolean } {
  const { points, visits } = tally(g, port, before);
  const bond = bondFrom(points, visits);
  const left = bond === 3 ? 0 : Math.max(0, RULES.bond.steps[bond - 1] - points);
  const again = bond === 1 && points >= RULES.bond.steps[0] && visits < 2; // 점수는 찼는데 처음이라 단골이 아닌 곳
  return { bond, left, again };
}

/** 일지에 한 줄을 뒤에 붙인다. logMax를 넘으면 오래된 것부터 버리되, 단골 점수와 들름은 남긴다. */
export function addLog(g: Game, entry: LogEntry): Game {
  const log = [...g.log, entry], drop = log.length - RULES.logMax;
  if (drop <= 0) return { ...g, log };
  const bonds = { ...g.bonds };
  const pastVisits = { ...g.pastVisits };
  // 옛 자료인지는 자르기 전의 bonds로 가린다. 새 기록은 의뢰만 빠져도 0을 적어 둔다.
  const visit = (port: PortId, n: number) => {
    pastVisits[port] = Math.min(2, lostOf({ bonds: g.bonds, pastVisits }, port) + n);
  };
  for (const e of log.slice(0, drop)) {
    if (e.k !== "voyage" && e.k !== "job") continue;
    bonds[e.to] = (bonds[e.to] ?? 0) + pointsOf(e);
    visit(e.to, e.k === "voyage" ? 1 : 0);
    if (e.k === "voyage" && e.n === 1) visit(e.from, 1); // 출발은 첫 항해만 들름이다
  }
  return { ...g, log: log.slice(drop), bonds, pastVisits };
}
