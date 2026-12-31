import { expect, it } from "vitest";
import { connection, display, initial, receive, retry, retryDelay } from "../../client/receive";
import { watchSub } from "../../shared/contracts";
import { actOutput } from "../../shared/messages";
import { portView, seaView } from "../helpers/view";

const epoch = "f0c2cec0-8a4e-4359-83ab-8b5909fa734a";
const connected = connection(initial, true, "live", 0);
const sailing = { epoch, order: 1, view: seaView({ blowing: true, revision: 7 }) };

it("정상적인 같은 번호의 실패 답은 받고 새 실행 뒤 지난 실행의 높은 번호는 버린다", () => {
  const first = receive(connected, sailing, "watch", 0, 100);
  const late = receive(first, { epoch, order: 2, view: portView({ revision: 6 }) }, "reply", 0, 200);
  expect(late).toBe(first);
  const failed = actOutput.parse({ epoch, order: 3, ok: false, view: portView({ revision: 7, money: 80 }) });
  const same = receive(late, failed, "reply", 0, 300);
  expect(display(same, 300)).toMatchObject({ seq: 2, view: { money: 80 } });
  const reset = watchSub.event.parse({ epoch: "b0b1be8c-e910-4e43-9b0f-555d0598595f", order: 1, again: 1, view: portView() });
  expect(receive(same, reset, "watch", 0, 350)).toBe(same);
  const back = connection(connection(same, false, "live", 360), true, "live", 370);
  const next = receive(back, reset, "watch", reset.again, 400);
  expect(display(next, 400)).toMatchObject({ epoch: reset.epoch, seq: 3, view: { revision: 0 } });
  const live = connection(next, true, "live", 410);
  expect(receive(live, { ...failed, order: 99 }, "reply", 1, 500)).toBe(live);
  expect(receive(live, { ...sailing, order: 100 }, "watch", 1, 550)).toBe(live);
});

it.each(["connecting", "live"] as const)("재시작 뒤 새 구독이 %s까지 진행한 뒤에도 첫 실행 전환을 받는다", status => {
  const first = receive(connected, sailing, "watch", 0, 100);
  const lost = connection(first, true, "closed", 200);
  const opening = connection(retry(lost, 0), true, "connecting", 3200);
  const pending = connection(opening, true, status, 3300);
  expect(display(pending, 3350).online).toBe(false);
  const reset = { epoch: "b0b1be8c-e910-4e43-9b0f-555d0598595f", order: 1, view: portView() };
  const next = receive(pending, reset, "watch", 1, 3400);
  expect(display(next, 3400)).toMatchObject({ epoch: reset.epoch, online: status === "live", seq: 2 });
  expect(receive(next, sailing, "watch", 1, 3500)).toBe(next);
  expect(display(connection(next, true, "live", 3600), 3600).online).toBe(true);
});
it("같은 번호라도 승인 대기보다 늦게 도착한 옛 답과 구독은 바람을 다시 켜지 않는다", () => {
  const first = receive(connected, sailing, "watch", 0, 100);
  const wait = seaView({ revision: 7, blowing: false, notices: [{ agentId: "A", kind: "asking", title: "작업" }] });
  const paused = receive(first, { epoch, order: 3, view: wait }, "watch", 0, 200);
  for (const source of ["reply", "watch"] as const) {
    const late = receive(paused, { ...sailing, order: 2 }, source, 0, 400);
    expect(display(late, 9000)).toMatchObject({ seq: 2, view: { notices: wait.notices, blowing: false, sea: { sailedMs: 0 } } });
  }
});

it("호스트만 돌아오면 본창과 옆칸 모두 멈춘 채로 새 구독의 첫 상태를 기다린다", () => {
  const first = receive(connected, sailing, "watch", 0, 1000);
  const lost = connection(first, false, "live", 3000);
  const stale = { ...sailing, order: 2 };
  expect(receive(lost, stale, "reply", 0, 3100)).toBe(lost);
  expect(receive(lost, stale, "watch", 0, 3200)).toBe(lost);
  const back = connection(lost, true, "live", 7000);
  expect(back.again).toBe(1);
  expect(receive(back, stale, "watch", 0, 8000)).toBe(back);
  expect(receive(back, stale, "reply", 0, 8100)).toBe(back);
  expect(display(back, 9000)).toMatchObject({ online: false, liveAt: null, view: { sea: { sailedMs: 2000 } } });
  const fresh = receive(back, { ...sailing, order: 3 }, "watch", back.again, 10000);
  expect(display(connection(fresh, true, "live", 10500), 10500)).toMatchObject({ online: true, liveAt: 10500, view: { sea: { sailedMs: 500 } } });
  expect(receive(fresh, { ...stale, order: 4 }, "reply", 0, 11000)).toBe(fresh);
});

it.each(["closed", "error", "live"] as const)("%s 상태에서 새 구독의 첫 소식이 연결 중 표시와 한꺼번에 오면 보관한다", status => {
  const first = receive(connected, sailing, "watch", 0, 1000);
  const lost = connection(first, status !== "live", status, 2000);
  const next = status === "live" ? connection(lost, true, "live", 5000) : retry(lost, 0);
  expect(retry(next, 0)).toBe(next);
  expect(receive(next, { ...sailing, order: 9 }, "watch", 0, 5100)).toBe(next);
  const port = { epoch, order: 2, view: portView({ revision: 8 }) };
  const early = receive(next, port, "watch", 1, 5200);
  const pending = connection(early, true, "connecting", 5300);
  expect(display(pending, 5400).online).toBe(false);
  for (const state of [early, pending]) {
    expect(display(connection(state, true, "live", 5500), 5600)).toMatchObject({
      online: true, seq: 2, view: { revision: 8, port: { id: "p1" } },
    });
  }
});

it.each(["closed", "error"] as const)("%s 재시도와 호스트 복귀가 겹쳐도 첫 상태만으로 항해를 재개한다", status => {
  const first = receive(connected, sailing, "watch", 0, 1000);
  const lost = connection(first, false, status, 2000);
  const back = connection(retry(lost, 0), true, status, 5000);
  expect(display(back, 5100)).toMatchObject({ online: false, liveAt: null, view: { sea: { sailedMs: 1000 } } });
  const firstEvent = receive(back, { ...sailing, order: 2 }, "watch", back.again, 5200);
  const waiting = connection(firstEvent, true, "connecting", 5200);
  expect(display(waiting, 5300)).toMatchObject({ online: false, liveAt: null });
  const live = connection(waiting, true, "live", 5500);
  expect(display(live, 5600)).toMatchObject({ online: true, liveAt: 5600, seq: 2, view: { sea: { sailedMs: 400 } } });
});

it.each(["error", "closed"] as const)("%s 중 새 상태가 호스트 복귀보다 먼저 오면 구독을 다시 열어 정박 상태를 받는다", status => {
  const first = receive(connected, sailing, "watch", 0, 100);
  const pending = retry(connection(first, false, status, 200), 0);
  const port = { epoch: "next", order: 1, view: portView() };
  const early = receive(pending, port, "watch", pending.again, 300);
  const back = connection(early, true, status, 400);
  expect(back.again).toBeGreaterThan(pending.again);
  const live = connection(connection(back, true, "connecting", 500), true, "live", 600);
  expect(display(live, 700).online).toBe(false);
  expect(display(receive(live, port, "watch", back.again, 800), 900)).toMatchObject({ online: true, epoch: "next" });
});
it.each(["closed", "error", "connecting"] as const)("%s 뒤에는 첫 상태와 연결 신호 중 어느 쪽이 먼저 와도 둘 다 기다린다", (status) => {
  const first = receive(connected, sailing, "watch", 0, 1000);
  const lost = connection(first, true, status, 2000);
  expect(retryDelay(status)).toBe(status === "connecting" ? null : 3000);
  expect(retryDelay("live")).toBeNull();
  const pending = connection(lost, true, "connecting", 3000);
  const back = connection(pending, true, "live", 5000);
  expect(display(back, 6000)).toMatchObject({ online: false, liveAt: null, view: { sea: { sailedMs: 1000 } } });
  const fresh = { ...sailing, order: 2 };
  expect(receive(back, fresh, "reply", 0, 6000)).toBe(back);
  if (status === "connecting") {
    expect(receive(back, fresh, "watch", 0, 6000)).toBe(back);
    const restarted = receive(back, { ...fresh, epoch: "next" }, "watch", back.again, 6000);
    expect(display(restarted, 6100)).toMatchObject({ online: true, epoch: "next" });
  }
  expect(display(receive(back, fresh, "watch", back.again, 6000), 6100).online).toBe(true);
  const early = receive(pending, fresh, "watch", pending.again, 4100);
  expect(display(early, 4200).online).toBe(false);
  expect(display(connection(early, true, "live", 5000), 5100)).toMatchObject({ online: true, liveAt: 5100, view: { sea: { sailedMs: 1000 } } });
});
