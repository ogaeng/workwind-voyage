import type { Game, Named, Past, View } from "../schema";
import { addLog } from "./bond";
import { okName } from "./name";
import { rng } from "./rng";
import { RULES } from "./rules";
import type { Charted } from "./sea";

/** 마지막 섬의 id. 선장마다 다른 곳이다. */
export const LAST_ISLE = "last";

type Namer = { n: number; names: readonly Named[] };

/** 그곳에 이름을 적은 선장 가운데, 가장 나중 것과 같은 이름이 끊기지 않고 이어진 맨 처음 선장. 적지 않은 선장은 건너뛴다. caps는 앞 선장부터다. */
function firstWith(caps: readonly Namer[], id: string): { name: string; by: number } | null {
  const said = caps.flatMap((c) => c.names.filter((x) => x.id === id).map((x) => ({ name: x.name, by: c.n })));
  const now = said.at(-1);
  return now === undefined ? null : said[said.findLastIndex((x) => x.name !== now.name) + 1];
}

/** 지난 선장들이 이름을 적은 곳과 저마다의 마지막 섬. 곳마다 가장 나중의 이름이고, by는 그 이름을 처음 지은 선장이다. 꿈의 종류는 보지 않는다. */
export function chartedOf(past: readonly Past[]): { places: Charted[]; ends: { n: number; name: string }[] } {
  const places: Charted[] = [];
  for (const p of past) {
    for (const { id, cell } of p.names) {
      if (id === LAST_ISLE || cell === null || places.some((x) => x.id === id)) continue;
      places.push({ id, cell, ...firstWith(past, id)! });
    }
  }
  const ends = past.flatMap((p) => p.names.filter((x) => x.id === LAST_ISLE).map((x) => ({ n: p.n, name: x.name })));
  return { places, ends };
}

/** n대 선장의 눈으로 부르는 이름: 그 선장이 지은 것, 없으면 앞선 선장 가운데 가장 나중의 것, 없으면 null(생김새로 부른다). 마지막 섬은 그 선장의 것만 본다. caps는 앞 선장부터다. */
export function nameAt(caps: readonly Namer[], id: string, n: number): { name: string; by: number } | null {
  return firstWith(caps.filter((c) => (id === LAST_ISLE ? c.n === n : c.n <= n)), id);
}

/** at이 아닌 곳이 지금 쓰는 이름: 이 선장이 적은 것, 이 선장이 새로 적지 않은 물려받은 곳의 것, 지난 선장들의 마지막 섬. */
export function takenNames(g: { captain: Pick<Game["captain"], "names"> }, past: readonly Past[], at: string): Set<string> {
  const mine = g.captain.names, said = new Set(mine.map((x) => x.id));
  const { places, ends } = chartedOf(past);
  const used = new Set<string>();
  for (const x of mine) if (x.id !== at) used.add(cleanPlaceName(x.name));
  for (const x of places) if (x.id !== at && !said.has(x.id)) used.add(cleanPlaceName(x.name));
  for (const x of ends) used.add(cleanPlaceName(x.name));
  return used;
}

export const cleanPlaceName = (name: string): string => name.trim().normalize("NFC");

/** 정규화한 이름을 검사한다. */
export function placeNameIssue(name: string, used: ReadonlySet<string>): "invalid" | "duplicate" | null {
  return !okName(name) ? "invalid" : used.has(name) ? "duplicate" : null;
}

function shuffleOrder(length: number, rand: () => number): number[] {
  const out = Array.from({ length }, (_, i) => i);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** 곳의 id를 씨앗에 섞을 정수로 바꾼다. */
const numberOf = (id: string): number => [...id].reduce((h, ch) => Math.imul(h, 31) + ch.codePointAt(0)!, 7) | 0;

type Choice = NonNullable<View["naming"][number]["choice"]>;
const isChoice = (choice: number | null | undefined): choice is Choice => choice === 0 || choice === 1 || choice === 2;

type Counts = { heads: { length: number }; last: readonly [{ length: number }, { length: number }, { length: number }] };

/** 이름을 확인하기 전에 장소별 후보 번호를 섞는다. */
export function candidateOrder(g: Game, at: string, naming: Counts): Pick<View["naming"][number], "order" | "choice"> {
  let choice: Choice | null = null;
  if (at === LAST_ISLE) {
    const picked = g.captain.done?.choice ?? (g.place.at === "sea" && g.place.voyage.last?.dream === "chart" ? g.place.voyage.events[0]?.choice : null);
    choice = isChoice(picked) ? picked : 0;
  }
  const length = choice === null ? naming.heads.length : naming.last[choice].length;
  return { choice, order: shuffleOrder(length, rng(g.seed ^ numberOf(at))) };
}

/** 이름을 적거나 고칠 수 있나. 넷째 꿈의 선장만 되고, 마지막 섬은 마지막 장면에서 고른 뒤부터다. */
export function canName(g: Game, at: string): boolean {
  if (g.captain.dream !== "chart") return false;
  const mine = g.captain.names;
  const said = mine.some((x) => x.id === at);
  if (at === LAST_ISLE) {
    if (said) return true;
    if (g.place.at !== "sea" || g.place.voyage.last?.dream !== "chart") return false;
    const scene = g.place.voyage.events[0];
    return scene?.state === "done" && isChoice(scene.choice);
  }
  if (!g.found.includes(at) || !g.sea.discoveries.some((d) => d.id === at && d.region === "off")) return false;
  return said || mine.filter((x) => x.id !== LAST_ISLE).length < RULES.named;
}

/** 이름을 적는다. 이미 적은 곳은 글만 바꾸고, 처음 적는 곳은 칸과 함께 붙이고 일지에 남긴다. 못 하면 받은 g. */
export function putName(g: Game, past: readonly Past[], at: string, raw: string, now: number): Game {
  if (!canName(g, at)) return g;
  const name = cleanPlaceName(raw);
  if (placeNameIssue(name, takenNames(g, past, at)) !== null) return g;
  const mine = g.captain.names;
  const old = mine.find((x) => x.id === at);
  if (old !== undefined) {
    if (old.name === name) return g;
    return { ...g, captain: { ...g.captain, names: mine.map((x) => (x.id === at ? { ...x, name } : x)) } };
  }
  const cell = at === LAST_ISLE ? null : g.sea.discoveries.find((d) => d.id === at)!.cell;
  const next = { ...g, captain: { ...g.captain, names: [...mine, { id: at, cell, name }] } };
  return addLog(next, { k: "name", id: at, n: g.arrivals, at: now });
}
