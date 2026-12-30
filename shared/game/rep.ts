import type { Faction, Game, PartId, PortId, Rep, Standing } from "../schema";
import { addLog } from "./bond";
import { FACTIONS, RULES, SPECIAL } from "./rules";

/** 평판의 단계. RULES.rep.at의 hostile 이하면 적대, cold 이하면 냉랭, kin 이상이면 한식구, warm 이상이면 우호, 나머지는 보통. */
export function standing(n: number): Standing {
  const { hostile, cold, warm, kin } = RULES.rep.at;
  return n <= hostile ? "hostile" : n <= cold ? "cold" : n >= kin ? "kin" : n >= warm ? "warm" : "plain";
}

/** 이 항구를 맡은 세력. 등급 1이거나 모르는 항구면 null. */
export function ownerAt(g: Game, port: PortId): Faction | null {
  if (g.grade < 2) return null;
  return g.sea.ports.find((p) => p.id === port)?.owner ?? null;
}

/** 이 항구를 맡은 세력과의 단계. ownerAt이 null이면 plain. */
export function standingAt(g: Game, port: PortId): Standing {
  const owner = ownerAt(g, port);
  return owner === null ? "plain" : standing(g.rep[owner]);
}

/** 평판을 움직인다. -RULES.rep.max에서 RULES.rep.max까지. 등급 1이면 받은 g. 단계가 바뀐 세력마다 일지에 rep 한 줄을 blue, lamp, red 순서로 적는다. 바뀐 것이 없으면 받은 g. */
export function addRep(g: Game, by: Partial<Rep>, now: number): Game {
  if (g.grade < 2) return g;
  const next: Rep = { ...g.rep };
  let moved = false;
  for (const f of FACTIONS) {
    const d = by[f];
    if (d === undefined) continue;
    const v = Math.max(-RULES.rep.max, Math.min(RULES.rep.max, g.rep[f] + d));
    if (v === g.rep[f]) continue;
    next[f] = v;
    moved = true;
  }
  if (!moved) return g;
  // 단계가 바뀐 세력만 일지에 남긴다. blue, lamp, red 순서다.
  let out: Game = { ...g, rep: next };
  for (const f of FACTIONS) {
    const before = standing(g.rep[f]), after = standing(next[f]);
    if (before === after) continue;
    out = addLog(out, { k: "rep", faction: f, to: after, up: next[f] > g.rep[f], n: g.arrivals, at: now });
  }
  return out;
}

/** 입항할 때 앙금이 풀린다: 냉랭이나 적대인 세력의 평판이 RULES.rep.calm만큼 0 쪽으로 오른다. */
export function calmDown(g: Game, now: number): Game {
  const by: Partial<Rep> = {};
  for (const f of FACTIONS) {
    const s = standing(g.rep[f]);
    if (s === "hostile" || s === "cold") by[f] = RULES.rep.calm;
  }
  return addRep(g, by, now);
}

/** 이 항구의 조선소에서 살 수 있는 부품: yard에, 우호나 한식구면 그 세력의 부품(SPECIAL)을 뒤에 붙인 것. 모르는 항구면 빈 배열. */
export function yardAt(g: Game, port: PortId): PartId[] {
  const p = g.sea.ports.find((x) => x.id === port);
  if (!p) return [];
  const owner = ownerAt(g, port);
  if (owner === null) return p.yard;
  const s = standing(g.rep[owner]);
  if (s !== "warm" && s !== "kin") return p.yard;
  const part = SPECIAL[owner];
  return p.yard.includes(part) ? p.yard : [...p.yard, part];
}
