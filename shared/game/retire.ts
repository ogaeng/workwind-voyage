import type { RuleCatalog } from "../content/types";
import type { Action, CrewId, Game, Past, SavedState } from "../schema";
import { freshGame } from "./act";
import { newCaptain } from "./captain";
import { rng } from "./rng";
import { RULES } from "./rules";

export type RetireAsk = Extract<Action, { type: "retire" }>;

/** 은퇴할 수 있나. 보낼 때 본 선장과 번호가 지금과 같고, 정박 중이고, 꿈을 이뤘고, 데려갈 사람이 타 있어야 한다. */
export function canRetire(g: Game, a: RetireAsk, revision: number): boolean {
  return (
    revision === g.revision &&
    a.captain === g.captain.n &&
    g.place.at === "port" &&
    g.captain.dream !== null &&
    g.captain.done !== null &&
    (a.heir === null || g.crew.some((m) => m.id === a.heir && m.aboard))
  );
}

/** 지금 은퇴하면 남을 기록. 꿈을 이룬 선장에게만 부른다. */
export function pastOf(g: Game, heir: CrewId | null, now: number): Past {
  const c = g.captain;
  return {
    n: c.n,
    name: c.name,
    dream: c.dream!,
    done: c.done!,
    since: c.since,
    until: now,
    arrivals: g.arrivals,
    start: g.sea.ports[0].id,
    tone: Math.floor(rng(g.seed ^ 0x5e11)() * 1000),
    look: { ship: g.ship, sail: g.parts.sail, dye: g.dyes.on, grade: g.grade },
    crew: g.crew.map((m) => ({ id: m.id, sailed: m.sailed, tale: m.tale })),
    heir,
    found: [...g.found],
    best: c.best,
    grown: Object.entries(g.invested).filter(([, step]) => step === 3).map(([port]) => port),
    beaten: [...g.beaten],
    fought: c.fought,
    names: c.names,
  };
}

/** 다음 선장의 저장. 자격은 canRetire로 먼저 확인하고 부른다. */
export function succeed(s: SavedState, a: RetireAsk, o: { seed: number; cat: RuleCatalog; now: number }): SavedState {
  // 이번 기록까지 넘겨야 방금 적은 이름의 곳이 새 바다에 놓인다.
  const captains = [...s.captains, pastOf(s.game, a.heir, o.now)];
  const first = freshGame(o.seed, s.codex, { cat: o.cat, now: o.now, past: captains });
  const crew = a.heir === null ? [] : [{ id: a.heir, aboard: true, mood: RULES.crew.mood, sailed: 0, tale: s.tales[a.heir] ?? 0 }];
  return {
    ...s,
    game: { ...first, revision: s.game.revision + 1, captain: newCaptain(s.game.captain.n + 1, a.name), crew },
    captains,
  };
}
