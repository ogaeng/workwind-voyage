import { DISCOVERIES } from "./discoveries";
import { DREAM_EVENTS, DREAM_FOES, DREAM_JOBS } from "./dreams";
import { EVENTS } from "./events";
import { FAR_DISCOVERIES, FAR_EVENTS, FAR_FOES, FAR_JOBS, FAR_PORTS } from "./far";
import { FOES_TEXT, FOG_DISCOVERIES, FOG_EVENTS, FOG_JOBS, FOG_PORTS } from "./fog";
import { NAMING, OFF_DISCOVERIES, OFF_EVENTS, OFF_JOBS, OFF_PORTS } from "./off";
import { JOBS, TELLERS } from "./people";
import { PORTS } from "./ports";
import type { Catalog } from "./types";

/** 네 해역의 글. 무슨 일이 벌어지고 무엇을 얻는지도 여기서 정한다. */
export const CATALOG: Catalog = {
  ports: [...PORTS, ...FOG_PORTS, ...FAR_PORTS, ...OFF_PORTS], discoveries: [...DISCOVERIES, ...FOG_DISCOVERIES, ...FAR_DISCOVERIES, ...OFF_DISCOVERIES], events: [...EVENTS, ...FOG_EVENTS, ...FAR_EVENTS, ...OFF_EVENTS, ...DREAM_EVENTS],
  tellers: TELLERS, jobs: [...JOBS, ...FOG_JOBS, ...FAR_JOBS, ...OFF_JOBS, ...DREAM_JOBS], foes: [...FOES_TEXT, ...FAR_FOES, ...DREAM_FOES], naming: NAMING,
};
export { LINES, TIPS } from "./lines";
export { DYE_TEXT, GOOD_TEXT, PART_TEXT, SHIP_TEXT } from "./things";
