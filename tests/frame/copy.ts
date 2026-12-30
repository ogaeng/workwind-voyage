import type { Copy } from "../../frame/copy";
import { CATALOG } from "../../shared/content";
import { DREAM_TEXT, NAMES } from "../../shared/content/captain";
import { CREW_TEXT, FACTION_TEXT, ROLE_TEXT, SKILL_TEXT, STANDING_TEXT, TRIP_TEXT } from "../../shared/content/crew";
import { GUIDE, LINES, TIPS } from "../../shared/content/lines";
import { TALES } from "../../shared/content/tales";
import { DYE_TEXT, GOOD_TEXT, PART_TEXT, SHIP_TEXT } from "../../shared/content/things";
import type { Catalog } from "../../shared/content/types";
import { createFormatter } from "../../shared/copy/format";
import { patternFor } from "../../shared/copy/patterns";
import { koreanPlaceCopy } from "../../shared/copy/place";
import { storyTextKo } from "../../shared/copy/story-ko";
import { uiKo } from "../../shared/copy/ui-ko";
import { T } from "../../shared/text";

export function testCopy(cat: Catalog = CATALOG): Copy {
  const fmt = createFormatter();
  return {
    ...koreanPlaceCopy(cat), cat, T, uiKo, story: storyTextKo, short: new Map(),
    LINES, GUIDE, TIPS, NAMES, CREW_TEXT, FACTION_TEXT, ROLE_TEXT, SKILL_TEXT, STANDING_TEXT, TRIP_TEXT,
    DREAM_TEXT, DYE_TEXT, GOOD_TEXT, PART_TEXT, SHIP_TEXT, TALES,
    parts: (value, values = {}) => fmt.parts(patternFor(value, values)),
  };
}
