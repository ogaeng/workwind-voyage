import type { CrewId, Game, Gift, Got } from "../schema";
import { addLog } from "./bond";
import { clueGot, giveClue } from "./clue";
import { giftGot, giveGift } from "./events";
import { CREW, RULES } from "./rules";

/** 지금 정박한 주점에서 사연을 털어놓을 선원과 몇째 토막(0부터). 없으면 null. */
export function taleAt(g: Game): { crew: CrewId; part: number } | null {
  const place = g.place;
  // 사연은 등급 2부터 듣는다.
  if (g.grade < 2 || place.at !== "port" || place.told === true) return null;
  const port = g.sea.ports.find((x) => x.id === place.port);
  for (const m of g.crew) {
    if (!m.aboard || m.tale >= RULES.tale.at.length) continue;
    if (m.sailed < RULES.tale.at[m.tale]) continue;
    // 토막마다 장소가 정해져 있다: 첫째는 아무 데나, 둘째는 안개 해역, 셋째는 그 선원 세력의 항구, 넷째는 먼 바다.
    if (m.tale === 1 && port?.region !== "fog") continue;
    if (m.tale === 2 && port?.owner !== CREW[m.id].home) continue;
    if (m.tale === 3 && port?.region !== "far") continue;
    return { crew: m.id, part: m.tale };
  }
  return null;
}

/** 사연을 듣는다. taleAt이 말하는 그 선원일 때만. 못 하면 받은 g. */
export function hearTale(g: Game, crew: CrewId, now: number, r: () => number): Game {
  const waiting = taleAt(g);
  // 셋째 조건은 taleAt이 이미 걸러 주지만 타입을 좁히려고 함께 본다.
  if (waiting === null || waiting.crew !== crew || g.place.at !== "port") return g;
  const part = waiting.part;
  let next: Game = {
    ...g,
    crew: g.crew.map((m) => (m.id === crew ? { ...m, mood: RULES.crew.mood, tale: m.tale + 1 } : m)),
    place: { ...g.place, told: true },
  };
  const got: Got = {};
  if (part === 0) {
    // 첫째 토막: 돈 조금.
    next = { ...next, money: next.money + RULES.tale.money };
    got.money = RULES.tale.money;
  } else if (part === 1) {
    // 둘째 토막: 간직하던 물건을 크기 m으로 나눠 준다. 칸이 모자라면 들어가는 만큼.
    const gift: Gift = { kind: "goods", good: CREW[crew].keep, size: "m" };
    const before = next;
    next = giveGift(next, gift);
    Object.assign(got, giftGot(before, next, gift));
  } else if (part === 2) {
    // 셋째 토막: 등급 3이고 들을 이야기가 있으면 섬 이야기, 아니면 돈.
    const before = next;
    const told = g.grade >= 3 ? giveClue(before, r) : before;
    if (told === before) {
      next = { ...next, money: next.money + RULES.tale.late };
      got.money = RULES.tale.late;
    } else {
      next = told;
      Object.assign(got, clueGot(before, told));
    }
  }
  // 넷째 토막은 받는 것이 없다.
  return addLog(next, { k: "tale", crew, part, n: g.arrivals, at: now, ...(Object.keys(got).length === 0 ? {} : { got }) });
}