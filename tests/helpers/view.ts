import { makeView } from "../../shared/game/view";
import type { Game, View } from "../../shared/schema";
import { testCatalog } from "./catalog";
import { atSea, game } from "./game";

const others = { cat: testCatalog, blowing: false, codex: [], notices: [], problem: null };
/** p1에 정박한 화면. */
export const portView = (over: Partial<View> = {}, g: Partial<Game> = {}): View => ({ ...makeView(game(g), others), ...over });
/** p1에서 p2로 가는 화면. */
export const seaView = (over: Partial<View> = {}, v: Parameters<typeof atSea>[0] = {}): View => ({ ...makeView(atSea(v), others), ...over });
