import type { RuleCatalog } from "../content/types";
import type { Cell, Game, PortId, Voyage, VoyageEvent } from "../schema";
import { inChart } from "./clue";
import { tripOf } from "./crew";
import { drawEvent } from "./events";
import { offOpen, unfoundOff } from "./off";
import { RULES } from "./rules";
import { type Charted, regionOpen } from "./sea";
import { departShared, leave } from "./voyage";

/** 못 찾은 먼 바다의 섬이 있나. */
export function hidden(g: Game): boolean {
  return g.sea.discoveries.some((d) => d.region === "far" && !g.found.includes(d.id));
}

/** 정박한 항구에서 떠나는 찾기. 떠나는 항구의 해역으로 가른다. 등급이 모자라거나 못 찾은 곳이 없으면 null. */
function searchFrom(g: Game): { region: "far" | "off"; from: PortId; ms: number; supply: number } | null {
  if (g.place.at !== "port") return null;
  const from = g.place.port;
  const region = g.sea.ports.find((p) => p.id === from)?.region;
  if ((region !== "far" && region !== "off") || !regionOpen(g, region)) return null;
  if (region === "far" ? !hidden(g) : unfoundOff(g).length === 0) return null;
  const rule = region === "far" ? RULES.explore : RULES.offExplore;
  return { region, from, ms: rule.ms, supply: Math.max(1, rule.supply - tripOf(g, "supply")) };
}

/** 여기서 이 칸을 뒤지러 떠날 수 있나. 먼 바다에서는 항구가 있는 칸과 이미 뒤진 칸과 찾은 섬의 칸은 빼고, 지도 밖에서는 offOpen을 따른다. */
export function canExplore(g: Game, cell: Cell, kept: readonly Charted[]): boolean {
  const search = searchFrom(g);
  if (search === null) return false;
  if (search.region === "off") return offOpen(g, cell, kept);
  if (!inChart(cell)) return false;
  const [x, y] = cell;
  // 다른 해역의 항구와 섬의 칸은 따지지 않는다(해역마다 해도가 따로다).
  if (g.sea.ports.some((p) => p.region === "far" && p.cell[0] === x && p.cell[1] === y)) return false;
  if (g.tried.some((c) => c[0] === x && c[1] === y)) return false;
  if (g.sea.discoveries.some((d) => d.region === "far" && g.found.includes(d.id) && d.cell[0] === x && d.cell[1] === y)) return false;
  return true;
}

/** 여기서 탐사를 떠날 때의 길이와 쓰일 순풍과 보급. 떠날 수 없는 곳이면 null. */
export function exploreOf(g: Game): { ms: number; tailwindMs: number; supply: number } | null {
  const search = searchFrom(g);
  if (search === null) return null;
  const { lengthMs, use } = departShared(g, search.ms, search.supply);
  return { ms: lengthMs, tailwindMs: use, supply: search.supply };
}

/** 해도의 칸 하나를 뒤지러 떠난다. 갔다가 떠난 항구로 돌아온다. 못 떠나면 받은 g. */
export function startExplore(g: Game, cell: Cell, cat: RuleCatalog, r: () => number, kept: readonly Charted[]): Game {
  const search = searchFrom(g);
  if (search === null || !canExplore(g, cell, kept)) return g;
  const { region, from, supply } = search;
  const land = cat.events.find((e) => e.kind === "land" && e.region === region);
  if (land === undefined) return g;
  const { lengthMs, used, short, use } = departShared(g, search.ms, supply);
  // 첫 사건은 그 해역의 보통 사건 하나, 자리는 explore.at 범위에서 새로 정한다. 가운데는 land 사건.
  const [lo, hi] = RULES.explore.at;
  const first = drawEvent(g, cat, r, { region, slot: 0, taken: [] });
  const events: VoyageEvent[] = [
    { id: first.id, atMs: Math.round(lengthMs * (lo + r() * (hi - lo))), state: "ahead", choice: null, outcome: null },
    { id: land.id, atMs: Math.round(lengthMs * RULES.explore.landAt), state: "ahead", choice: null, outcome: null },
  ];
  const voyage: Voyage = { from, to: from, lengthMs, sailedMs: use, short, events, fight: null, explore: cell };
  const next = leave(g, voyage, { used, use }, supply);
  return { ...next, met: [...next.met, first.id].slice(-RULES.repeatGap) };
}
