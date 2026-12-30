import { useCallback, useEffect, useRef, useState } from "react";
import { useHosts, useRpc, useSubscription } from "@getpaseo/plugin/client";
import { actRpc, seenRpc, watchSub } from "../shared/contracts";
import { live } from "../shared/game/view";
import type { Action, View } from "../shared/schema";
import { isOnline, liveAt, stopAt } from "./online";
import { receive, type Received } from "./receive";

const RETRY_MS = 3000;

/** 구독과 요청을 묶은 훅. hostId는 이 플러그인이 있는 호스트. */
export function useVoyage(hostId: string): {
  view: View | null;
  /** 뷰를 받은 횟수. 새로 받은 것을 가른다. */
  seq: number;
  online: boolean;
  /** 화면 시간을 계산한 시각. 재연결 뒤 첫 상태를 기다리는 동안에도 멈춘다. */
  liveAt: number | null;
  act(a: Action, revision: number): Promise<void>;
  seen(agentId: string): Promise<void>;
} {
  const [received, setReceived] = useState<Received | null>(null);
  /** 끊긴 시각. 새 뷰가 올 때까지 흘린 시간에서 여기서 자른다. */
  const stoppedAt = useRef<number | null>(null);
  /** 가장 최근에 받아들인 값. 렌더를 기다리지 않고 바로 바뀌어 순서가 맞다. */
  const latest = useRef<Received | null>(null);

  const accept = useCallback((v: View, source: "watch" | "reply"): void => {
    const next = receive(latest.current, v, source, Date.now());
    // 버린 답은 끊긴 시각도 지우지 않는다.
    if (next === latest.current) return;
    latest.current = next;
    stoppedAt.current = null;
    setReceived(next);
  }, []);

  const watch = useCallback((v: View): void => accept(v, "watch"), [accept]);
  const [again, setAgain] = useState(0);
  const sub = useSubscription(watchSub, { again }, watch);
  const online = isOnline(sub.status, useHosts(), hostId);

  useEffect(() => {
    stoppedAt.current = stopAt(stoppedAt.current, online, Date.now());
  }, [online]);

  // 끝난 구독은 저절로 살아나지 않는다. 입력이 바뀌어야 다시 구독하므로 번호를 올린다.
  const ended = sub.status === "error" || sub.status === "closed";
  useEffect(() => {
    if (!ended) return;
    const id = setTimeout(() => setAgain((n) => n + 1), RETRY_MS);
    return () => clearTimeout(id);
  }, [ended, again]);

  // 끊긴 동안에는 시간이 흐르지 않는다.
  const now = stoppedAt.current ?? Date.now();
  const view = received === null ? null : live(received.view, now - received.at);

  const sendAct = useRpc(actRpc);
  const sendSeen = useRpc(seenRpc);

  const act = useCallback(
    async (a: Action, revision: number): Promise<void> => {
      try {
        const out = await sendAct({ action: a, revision });
        // 실패(ok: false)로 끝나도 답의 뷰를 반영한다. 웹 화면의 막힘이 풀린다.
        accept(out.view, "reply");
      } catch {
        // 던지지 않는다.
      }
    },
    [sendAct, accept],
  );

  const seen = useCallback(
    async (agentId: string): Promise<void> => {
      try {
        await sendSeen({ agentId });
      } catch {
        // 던지지 않는다.
      }
    },
    [sendSeen],
  );

  return { view, seq: received?.seq ?? 0, online, liveAt: liveAt(stoppedAt.current, online, now), act, seen };
}
