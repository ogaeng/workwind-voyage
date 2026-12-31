import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { useHosts, useRpc, useSubscription } from "@getpaseo/plugin/client";
import { actRpc, seenRpc, watchSub } from "../shared/contracts";
import type { Action, View } from "../shared/schema";
import { hostOnline } from "./online";
import { connection, display, initial, receive, retry, retryDelay } from "./receive";

/** 구독과 요청을 묶은 훅. hostId는 이 플러그인이 있는 호스트. */
export function useVoyage(hostId: string): {
  view: View | null;
  /** 뷰를 받은 횟수. 새로 받은 것을 가른다. */
  seq: number;
  online: boolean;
  subscriptionFailed: boolean;
  /** 화면 시간을 계산한 시각. 재연결 뒤 첫 상태를 기다리는 동안에도 멈춘다. */
  liveAt: number | null;
  /** 표시한 상태의 실행 번호. 행동에 그대로 실린다. */
  epoch: string | null;
  act(a: Action, revision: number, epoch: string): Promise<void>;
  seen(agentId: string): Promise<void>;
} {
  const [session, setSession] = useState(initial);
  const { again } = session;
  const host = hostOnline(useHosts(), hostId);
  const sub = useSubscription(watchSub, { again }, (event) => {
    const at = Date.now();
    setSession(s => receive(s, event, "watch", event.again, at));
  });
  // 화면은 즉시 멈추되 연결 변경은 커밋 때 수신과 같은 큐에 남긴다.
  // 렌더 중에만 기록하면 React가 미뤄 둔 수신을 재생할 때 끊김과 새 구독 번호가 사라진다.
  const now = Date.now();
  const current = connection(session, host, sub.status, now);
  useLayoutEffect(() => {
    if (current !== session) setSession(s => connection(s, host, sub.status, now));
  });
  const screen = display(current, now);

  const delay = retryDelay(sub.status);
  useEffect(() => {
    if (delay === null) return;
    const id = setTimeout(() => setSession(s => retry(s, again)), delay);
    return () => clearTimeout(id);
  }, [delay, again]);

  const sendAct = useRpc(actRpc);
  const sendSeen = useRpc(seenRpc);

  const act = useCallback(
    async (a: Action, revision: number, epoch: string): Promise<void> => {
      if (!screen.online) return;
      try {
        const out = await sendAct({ action: a, revision, epoch });
        // 실패(ok: false)로 끝나도 최신 상태라면 반영해 웹 화면의 막힘을 푼다.
        const at = Date.now();
        setSession(s => receive(s, out, "reply", again, at));
      } catch {
        // 던지지 않는다.
      }
    },
    [sendAct, again, screen.online],
  );

  const seen = useCallback(
    async (agentId: string): Promise<void> => {
      if (!screen.online) return;
      try {
        await sendSeen({ agentId });
      } catch {
        // 던지지 않는다.
      }
    },
    [sendSeen, screen.online],
  );

  return { ...screen, subscriptionFailed: host && sub.status === "error", act, seen };
}
