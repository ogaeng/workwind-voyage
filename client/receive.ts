import type { View } from "../shared/schema";

/** 받아들인 뷰와 받은 시각, 받은 순번. */
export type Received = { view: View; at: number; seq: number };

/** 번호가 더 낮은 행동 답만 버리고(이전 객체 그대로), 나머지는 새 수신으로 센다. */
export function receive(previous: Received | null, view: View, source: "watch" | "reply", now: number): Received {
  // 구독은 순서대로 오므로 늘 받는다. 서버가 새 게임으로 다시 뜨면 번호가 되돌아간다.
  if (source === "reply" && previous !== null && view.revision < previous.view.revision) return previous;
  return { view, at: now, seq: (previous?.seq ?? 0) + 1 };
}
