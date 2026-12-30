import { it, expect, vi } from "vitest";
import { createPanel } from "../../orca/panel";
import { seaView } from "../helpers/view";
import { encodeState } from "../../orca/chunks";
import type { Request } from "../../orca/protocol";
const language = { status: "ready", locale: null, revision: "initial" } as const;
it("상태를 받기 전 번호가 바뀌면 끊김 표시 없이 다시 읽는다", async () => {
  const show = vi.fn(),
    fail = vi.fn(),
    epoch = crypto.randomUUID();
  let seq = 1;
  const panel = createPanel(
    async (q) => {
      const stamp = { epoch, seq };
      if (q.type === "head") return { stamp, language };
      if (seq++ === 1) return { type: "stale" };
      return encodeState({ stamp, view: seaView(), partial: false, online: true, saver: false })[0];
    },
    show,
    fail,
  );
  await panel.refresh();
  panel.stop();
  expect(show.mock.lastCall?.[0].stamp.seq).toBe(2);
  expect(fail).not.toHaveBeenCalled();
});
it.each(["stale", "slow"])("상태를 끝까지 못 받으면 조작을 막고 재연결한다: %s", async (mode) => {
  vi.useFakeTimers();
  let seq = 1;
  const epoch = crypto.randomUUID(),
    show = vi.fn();
  const panel = createPanel(
    async (q) => {
      if (seq === 2 && mode === "slow") await new Promise((resolve) => setTimeout(resolve, 3000));
      const stamp = { epoch, seq };
      if (q.type === "head") return { stamp, language };
      if (seq === 2 && mode === "stale") return { type: "stale" };
      return encodeState({ stamp, view: seaView(), online: true, partial: false, saver: false })[0];
    },
    show,
    vi.fn(),
  );
  try {
    await panel.refresh();
    seq = 2;
    const pending = panel.refresh();
    if (mode === "slow") await vi.advanceTimersByTimeAsync(5000);
    await pending;
    expect(show.mock.lastCall?.[0].online).toBe(false);
    expect(await panel.change({ type: "prefs", saver: true })).toBe(false);
    seq = 3;
    await vi.advanceTimersByTimeAsync(3000);
    expect(show.mock.lastCall?.[0]).toMatchObject({ online: true, stamp: { seq: 3 } });
  } finally {
    panel.stop();
    vi.useRealTimers();
  }
});
it("늦은 설정 재조회 중 표지가 바뀌어도 새 상태 조각에는 5초를 따로 준다", async () => {
  vi.useFakeTimers();
  const epoch = crypto.randomUUID();
  let stamp = { epoch, seq: 1 };
  const show = vi.fn(), failure = vi.fn(), setting = vi.fn();
  const snapshot = (view = seaView()) => encodeState({ stamp, view, online: true, partial: false, saver: false });
  const view = seaView({ notices: [{ agentId: "abcdef", kind: "done", title: "a".repeat(1_100_000) }] });
  const languageError = { status: "error" };
  let next = snapshot();
  const wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));
  const request = vi.fn(async (q: Request) => {
    if (q.type === "head") {
      if (q.reloadLanguage) {
        await wait(4000);
        return { stamp, language: languageError };
      }
      return { stamp, language };
    }
    if (q.type === "state") {
      if (stamp.seq === 2) await wait(1500);
      return next[0];
    }
    if (q.type === "part") {
      await wait(250);
      return next[q.index];
    }
    throw Error("request");
  });
  const panel = createPanel(request, show, failure, setting);
  try {
    await panel.refresh();
    const refresh = panel.refresh(true);
    await vi.advanceTimersByTimeAsync(2000);
    stamp = { epoch, seq: 2 };
    next = snapshot(view);
    expect(next.length).toBeGreaterThan(1);
    await vi.advanceTimersByTimeAsync(5000);
    await refresh;
    expect(show.mock.calls.map(([state]) => [state.stamp.seq, state.online])).toEqual([[1, true], [2, true]]);
    expect(show.mock.lastCall?.[0].view).toEqual(view);
    expect(setting.mock.lastCall?.[0]).toEqual(languageError);
    expect(failure).not.toHaveBeenCalled();
    expect(request.mock.calls.map(([q]) => q).filter(q => q.type === "head"))
      .toEqual([{ type: "head" }, { type: "head", reloadLanguage: true }]);
  } finally {
    panel.stop();
    vi.useRealTimers();
  }
});

it("도착 알림 유실 뒤 정기 확인, 요청 실패 뒤 재연결과 낮은 새 세대", async () => {
  vi.useFakeTimers();
  let stamp = { epoch: crypto.randomUUID(), seq: 3 };
  let down = false;
  const show = vi.fn();
  const request = async (q: Request) => {
    if (down) throw Error();
    if (q.type === "head") return { stamp, language };
    return encodeState({
      stamp,
      view: seaView({}, { sailedMs: stamp.seq === 4 ? 600000 : 0 }),
      partial: false,
      online: true,
      saver: false,
    })[0];
  };
  const panel = createPanel(request, show, vi.fn());
  try {
    await panel.refresh();
    expect(show.mock.lastCall![0].view.sea.arrived).toBe(false);
    stamp.seq = 4;
    await vi.advanceTimersByTimeAsync(5000);
    expect(show.mock.lastCall![0].view.sea.arrived).toBe(true);
    down = true;
    await vi.advanceTimersByTimeAsync(5000);
    expect(show.mock.lastCall![0].online).toBe(false);
    down = false;
    stamp = { epoch: crypto.randomUUID(), seq: 1 };
    await vi.advanceTimersByTimeAsync(3000);
    expect(show.mock.lastCall![0].online).toBe(true);
  } finally {
    panel.stop();
    vi.useRealTimers();
  }
});
