import type { Catalog } from "../content/types";
import type { CrewId, ShipId } from "../schema";
import { groupNumber, type ReadText, type Values } from "./format";
import type { Locale } from "./locale";

export type StoryLineStyle = {
  format?: "elapsed" | "gold";
  particles?: Readonly<Record<string, readonly [closed: string, open: string]>>;
};

type Unknown = { port: string; found: string; crew: string; ship: string };
type StoryText = { unknown: Unknown; line(slot: number, index: number, values?: Values): string };
export type StoryCopy = {
  cat: Pick<Catalog, "ports" | "discoveries">;
  CREW_TEXT: Readonly<Record<CrewId, { name: string }>>;
  SHIP_TEXT: Readonly<Record<ShipId, { name: string }>>;
  story: StoryText;
};

/** 한글로 끝나지 않으면 받침이 없는 것으로 친다. */
function josa(word: string, closed: string, open: string): string {
  const code = (word.charCodeAt(word.length - 1) || 0) - 0xac00;
  const tail = code >= 0 && code < 11_172 ? code % 28 : 0;
  return word + (tail === 0 || (open === "로" && tail === 8) ? open : closed);
}

export function storyValues(locale: Locale, read: ReadText, { format, particles }: StoryLineStyle, values: Values): Values {
  const endings = locale === "ko" ? particles : undefined;
  if (format === undefined && endings === undefined) return values;
  const display = { ...values };
  if (format !== undefined) {
    const n = values[format];
    if (typeof n !== "number") throw new Error(`Missing number for {${format}}`);
    display[format] = format === "gold" ? groupNumber(n)
      : n > 1 ? read("story/days/many", { days: n }) : read("story/days/one");
  }
  if (endings !== undefined) {
    for (const [slot, pair] of Object.entries(endings)) {
      const word = display[slot];
      if (typeof word !== "string") throw new Error(`Missing text for {${slot}}`);
      display[slot] = josa(word, ...pair);
    }
  }
  return display;
}

export function createStoryText(locale: Locale, read: ReadText, styles: readonly (readonly StoryLineStyle[])[]): StoryText {
  return {
    unknown: {
      port: read("story/unknown/port"), found: read("story/unknown/found"),
      crew: read("story/unknown/crew"), ship: read("story/unknown/ship"),
    },
    line(slot, index, values) {
      const key = `story/${slot}/${index}`;
      return values === undefined ? read(key) : read(key, storyValues(locale, read, styles[slot][index], values), values);
    },
  };
}
