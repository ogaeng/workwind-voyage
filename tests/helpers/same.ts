// 지도 밖을 넣기 전(e7ce217)과 견줄 발자취. 옛 코드에서도 그대로 돌아간다.
import { createHash } from "node:crypto";
import { CATALOG } from "../../shared/content";
import type { DreamId, Game } from "../../shared/schema";
import { dreamer } from "./dreamer";
import { play, thinker } from "./players";

const NEW: readonly string[] = ["scale", "dew"]; // 지도 밖의 물건
/** 열쇠의 차례와 상관없이 같은 글이 되게 한다. */
const flat = (x: unknown): string => JSON.stringify(x, (_, v: unknown) => (v !== null && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));

/** 옛 항구와 옛 물건의 형편만 남긴다. 지도 밖의 항구와 새 물건의 항목은 옛 판에 없다. */
function seen(g: Game): string {
  const old = new Set(g.sea.ports.filter((p) => ["near", "fog", "far"].includes(p.region)).map((p) => p.id));
  const market = Object.entries(g.market).filter(([p]) => old.has(p)).map(([p, m]) => [p, Object.fromEntries(Object.entries(m).filter(([good]) => !NEW.includes(good)))]);
  const offers = Object.entries(g.offers).filter(([p]) => old.has(p));
  // 옛 판에는 수배 번호에 상대 이름이 없다. 항구·도착 차례·순번과 의뢰 내용은 그대로 비교한다.
  const original = (j: Game["jobs"][number]) => j.kind === "hunt" && j.foe
    ? { ...j, id: j.id.replace(`${j.from}-${j.foe}-`, `${j.from}-`) } : j;
  return flat([g.arrivals, g.money, g.hull, g.supply, g.grade, g.tailwindMs, g.goods, g.place, g.jobs.map(original), g.errand, g.rumors, g.found, g.crew, g.rep, g.invested, Object.fromEntries(market), Object.fromEntries(offers.map(([p, jobs]) => [p, jobs.map(original)]))]);
}

/** 한 판의 발자취: 항해마다(정박해서 떠나고, 고르고, 들어올 때까지) 여섯 글자. 4등급 배를 사면 거기서 끊는다. */
export function trail(seed: number, dream: DreamId | null, max: number): string {
  let out = "", now = 0, hash = createHash("md5"), key = "";
  play(seed, dream === null ? thinker : dreamer(dream), max, CATALOG, (g) => {
    if (g.arrivals !== now) { out += hash.digest("hex").slice(0, 6); hash = createHash("md5"); now = g.arrivals; }
    // 떠난 때, 고른 때, 들어온 때만 본다
    const next = g.place.at === "port" ? g.place.port : JSON.stringify(g.place.voyage.events.map((e) => [e.state, e.choice]));
    if (next !== key) { key = next; hash.update(seen(g)); }
  }, { stop: (g) => g.grade >= 4 || g.captain.done !== null });
  return out;
}

export const RUNS: { dream: DreamId | null; seed: number }[] = (["trade", "promise", "fleet", null] as const).flatMap((dream) => Array.from({ length: 15 }, (_, i) => ({ dream, seed: i + 1 })));
export const MAX = 110;
