/** 데몬이 끊겨도 구독은 live로 남을 수 있다. 목록에 없는 호스트는 구독만 믿는다. */
export function hostOnline(hosts: readonly { serverId: string; status: string }[], hostId: string): boolean {
  const host = hosts.find((h) => h.serverId === hostId);
  return host === undefined || host.status === "online";
}
/** 끊긴 시각. 끊긴 동안에는 처음 끊긴 때를 지키고, 다시 이어져도 새 뷰가 올 때까지는 그대로 둔다. */
export const stopAt = (at: number | null, online: boolean, now: number): number | null => (online ? at : at ?? now);

/** 옆칸의 다음 표시를 예약할 기준 시각. 연결이 돌아와도 아직 멈춘 상태면 예약하지 않는다. */
export const liveAt = (stopped: number | null, online: boolean, now: number): number | null => online && stopped === null ? now : null;
