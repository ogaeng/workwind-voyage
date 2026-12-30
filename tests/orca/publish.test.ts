import { it, expect, vi } from "vitest";
import { createPublisher } from "../../orca/publish";
import { seaView } from "../helpers/view";
import { situation } from "../../shared/game/situation";
import { assembleState } from "../../orca/chunks";
it("조각을 읽던 창은 새 화면이 발행되어도 같은 표지로 5초 동안 완주한다", () => {
  vi.useFakeTimers();
  const p = createPublisher(() => {});
  try {
    const view = seaView({ notices: [{ kind: "done", agentId: "a", title: "x".repeat(1100000) }] });
    p.update(view, true, false);
    const stamp = p.begin("one")!;
    p.update(seaView(), true, false);
    const parts = [p.part(stamp, 0, "one")!];
    expect(parts[0].total).toBeGreaterThan(1);
    for (let i = 1; i < parts[0].total; i++) {
      p.update(seaView(), true, false);
      parts.push(p.part(stamp, i, "one")!);
    }
    expect(assembleState(parts).view).toEqual(view);
    expect(p.part(stamp, 0, "two")).toBeNull();
    vi.advanceTimersByTime(5000);
    expect(p.part(stamp, 0, "one")).toBeNull();
  } finally {
    p.stop();
    vi.useRealTimers();
  }
});
it("도착 때 번호를 바꾸고 오래된 표지와 중복 요청을 거절한다", () => {
  vi.useFakeTimers();
  const post = vi.fn();
  const p = createPublisher(post);
  try {
    const start = seaView();
    p.update(start, true, false);
    const stamp = p.head()!;
    const req = { stamp, clientId: stamp.epoch, requestId: 1 };
    expect(p.accept(req)?.situation).toBe(situation(start));
    expect(p.accept(req)).toBeNull();
    p.update(seaView({}, { sailedMs: 600000 }), true, false);
    expect(p.head()!.seq).toBeGreaterThan(stamp.seq);
    expect(p.part(stamp, 0)).toBeNull();
    expect(p.accept({ ...req, requestId: 2, stamp: { ...stamp, epoch: "other" } })).toBeNull();
    for (let i = 0; i < 300; i++) p.update(start, true, false);
    vi.advanceTimersByTime(101);
    expect(post).toHaveBeenCalledTimes(1);
    expect(post).toHaveBeenCalledWith(p.head());
    expect(p.accept({ ...req, requestId: 3 })).toBeNull();
  } finally {
    p.stop();
    vi.useRealTimers();
  }
});
it("언어만 알릴 때는 상태 표지와 진행 중인 전송을 그대로 둔다", () => {
  vi.useFakeTimers();
  const post = vi.fn();
  const p = createPublisher(post);
  try {
    p.update(seaView(), true, false);
    const stamp = p.begin("one")!;
    vi.advanceTimersByTime(100);
    post.mockClear();
    const part = p.part(stamp, 0, "one");
    p.notify();
    p.notify();
    vi.advanceTimersByTime(100);
    expect(post.mock.calls).toEqual([[stamp]]);
    expect(p.head()).toEqual(stamp);
    expect(p.part(stamp, 0, "one")).toBe(part);
  } finally {
    p.stop();
    vi.useRealTimers();
  }
});
it("손상 파일의 원래 경로를 보내지 않는다", () => {
  const p = createPublisher(() => {});
  p.update(seaView({ problem: { kind: "broken", path: "/private/log" } }), true, false);
  expect(JSON.stringify(p.part(p.head()!, 0))).not.toContain("/private/log");
  p.stop();
});
