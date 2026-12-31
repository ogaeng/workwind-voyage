import { live } from "../shared/game/view";
import type { Snapshot } from "../shared/messages";
import { liveAt, stopAt } from "./online";

type Status = "connecting" | "live" | "error" | "closed";
type Received = Snapshot & { at: number; seq: number; again: number };
export type Session = {
  host: boolean; status: Status; again: number;
  opening: boolean; stoppedAt: number | null; received: Received | null;
};
export const initial: Session = { host: true, status: "connecting", again: 0, opening: false, stoppedAt: null, received: null };

export const retryDelay = (status: Status): number | null => status === "error" || status === "closed" ? 3000 : null;

/** SDK가 새 구독을 여는 동안에는 직전 구독의 상태가 마지막 렌더에 남아 있다. */
function reopen(s: Session): Session {
  return { ...s, again: s.again + 1, opening: true };
}

export function retry(s: Session, again: number): Session {
  return s.again === again && retryDelay(s.status) !== null ? reopen(s) : s;
}

/** 호스트만 끊겼다가 돌아오면 살아 있는 구독도 새로 연다. 끝난 구독은 재시도 타이머가 맡는다. */
export function connection(s: Session, host: boolean, status: Status, now: number): Session {
  if (s.host === host && s.status === status) return s;
  const stoppedAt = stopAt(s.stoppedAt, host && status === "live", now);
  // 호스트 복귀와 재시도가 한꺼번에 처리돼도, 직전 구독의 종료 표시로 새 구독을 닫지 않는다.
  const next = { ...s, host, status, stoppedAt, opening: s.opening && status === s.status };
  // 호스트가 꺼져 있을 때 새 구독의 첫 상태가 이미 버려졌을 수도 있다.
  if (!s.host && host && (s.opening || retryDelay(status) === null)) return reopen(next);
  // SDK가 입력 변경 없이 구독을 다시 열어도 이전 실행과 구분한다.
  if (host && !s.opening && s.status === "live" && status === "connecting") return reopen(next);
  return next;
}

const ready = (s: Session) => s.host && s.status === "live" && s.stoppedAt === null && s.received !== null;

/** 구독만 실행을 바꾸거나 멈춘 시계를 다시 켤 수 있다. 같은 실행에서는 두 경로의 순번을 함께 본다. */
export function receive(s: Session, snapshot: Snapshot, source: "watch" | "reply", again: number, now: number): Session {
  if (!s.host || again !== s.again || (!s.opening && retryDelay(s.status) !== null)) return s;
  const prev = s.received;
  if (source === "reply" && (!ready(s) || prev?.epoch !== snapshot.epoch || snapshot.view.revision < prev.view.revision)) return s;
  // 다른 실행은 새 세대의 첫 watch에서만 수용한다. 같은 세대가 받던 실행의 늦은 구독은 거른다.
  if (prev !== null && prev.epoch !== snapshot.epoch && prev.again === again) return s;
  if (prev?.epoch === snapshot.epoch && snapshot.order <= prev.order) return s;
  const { view, epoch, order } = snapshot;
  // 첫 이벤트가 SDK의 connecting 갱신과 한 렌더에 묶여도, 지난 구독의 종료나 live 신호를 물려받지 않는다.
  const status = s.opening ? "connecting" : s.status;
  return { ...s, status, opening: false, stoppedAt: null, received: { view, epoch, order, at: now, seq: (prev?.seq ?? 0) + 1, again } };
}

/** 구독의 첫 상태가 live 신호보다 먼저 올 수도 있다. 두 조건이 갖춰져야 본창과 옆칸을 함께 켠다. */
export function display(s: Session, now: number) {
  const current = s.received;
  const at = liveAt(s.stoppedAt, s.host && s.status === "live" && current !== null, now);
  const view = current && live(current.view, (at ?? s.stoppedAt ?? current.at) - current.at);
  return { view, seq: current?.seq ?? 0, online: at !== null, liveAt: at, epoch: current?.epoch ?? null };
}
