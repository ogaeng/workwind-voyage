import type { DreamId } from "../../shared/schema";
import { chase, dreamer, steady, type Chase } from "./dreamer";

/** 넷째 꿈의 목표를 재는 자: 씨앗 120개, 140항해. 오래 걸려 선장마다 시험 파일을 나눴다. */
export const SEEDS = 120, MAX_TRIPS = 140;
export const measure = (dream: DreamId, who: "good" | "calm" | "steady"): Chase[] => {
  const p = dreamer(dream, { brave: who !== "calm" });
  return Array.from({ length: SEEDS }, (_, i) => chase(i + 1, who === "steady" ? steady(p) : p, MAX_TRIPS));
};
/** 가운데값. 못 이룬 판은 맨 뒤에 놓는다. */
export const mid = (xs: (number | null)[]): number => xs.map((x) => x ?? Infinity).sort((a, b) => a - b)[Math.floor((xs.length - 1) / 2)];
export const doneAt = (xs: Chase[]): number => mid(xs.map((x) => x.done));
/** 이룰 때까지 일한 시간. */
export const hours = (xs: Chase[]): number => mid(xs.map((x) => (x.done === null ? null : x.ms[x.done] / 3_600_000)));
export const share = (xs: Chase[]): number => xs.filter((x) => x.done !== null).length / xs.length;
/** 세 곳을 찾는 데 떠난 수. */
export const trips = (xs: Chase[]): number => mid(xs.filter((x) => x.namedAt !== null).map((x) => x.offTrips));
/** 막히거나 거절된 판. unseen은 아직 모르는 판이라 따로 센다. */
export const bad = (xs: Chase[]): unknown[] => xs.flatMap((x, i) => (x.stuckAt === null && x.refused === 0 ? [] : [{ i, stuck: x.stuckAt, refusals: x.refusals }]));
export const unseen = (xs: Chase[]): number => xs.filter((x) => x.unseen).length;
