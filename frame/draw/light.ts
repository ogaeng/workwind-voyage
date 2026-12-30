import type { Region, View } from "../../shared/schema";

/** 하늘의 때. */
export type Light = "day" | "dusk" | "night";
const TURN: Record<Region, readonly Light[]> = { near: ["day", "dusk", "night"], fog: ["day", "night"], far: ["day", "night"], off: ["day", "night"] };
/** 하늘은 실제 시각이 아니라 항해마다 돌아간다. 늘 같은 시간에 일하는 사람도 모든 하늘을 본다. */
export const lightOf = (region: Region, arrivals: number): Light => TURN[region][arrivals % TURN[region].length];
/** 글이나 그림에 때가 정해진 사건. 새 사건의 글에 해나 별이 나오면 여기에 적는다. */
export const EVENT_LIGHT: Partial<Record<string, Light>> = {
  "h-glint": "day", "h-light": "day", "w-squall": "day", "w-heat": "day", "w-swell": "day", "w-rainbow": "day", "w-star": "night",
  "f-glow": "day", "x-twosun": "day", "x-starfall": "day", "o-twosuns": "day",
};
/** 이번 항해의 지금 하늘. 때가 정해진 사건을 만나면 그 뒤로는 그 하늘이다. 결과를 읽는 동안 하늘이 되돌아가지 않는다. */
export function lightNow(v: View, region: Region): Light {
  const fixed = (v.sea?.events ?? []).map((e) => EVENT_LIGHT[e.id]).filter((x) => x !== undefined);
  return fixed.at(-1) ?? lightOf(region, v.arrivals);
}
