import type { View } from "../schema";

/** 행동 번호가 그대로여도 항해 중 선택지와 도착 여부는 바뀔 수 있다. */
export function situation(v: View): string {
  const s = v.sea;
  return JSON.stringify([v.revision, v.captain.n, v.port?.id, s && [
    s.from, s.to, s.explore, s.arrived, s.fight, s.last,
    s.events.filter(e => e.state === "open").map(e => [e.index, e.id, e.can]),
  ]]);
}
