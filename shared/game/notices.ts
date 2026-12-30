import type { Notice } from "../schema";

/** 끝난 알림을 맨 앞에 넣고, 같은 에이전트의 옛 것을 빼낸다. */
export function noticeEnded(n: Notice[], agentId: string, now: number): Notice[] {
  return [{ agentId, at: now }, ...n.filter((x) => x.agentId !== agentId)];
}

/** 끝난 알림을 뺀다. 없던 에이전트면 같은 참조. */
export function noticeCleared(n: Notice[], agentId: string): Notice[] {
  const next = n.filter((x) => x.agentId !== agentId);
  return next.length === n.length ? n : next;
}