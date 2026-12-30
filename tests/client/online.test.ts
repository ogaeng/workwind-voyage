import { expect, it } from "vitest";
import { isOnline, liveAt, stopAt } from "../../client/online";
import { live, sidebarDelay, sidebarLabel } from "../../shared/game/view";
import { summaryFor } from "../../shared/copy/summary";
import { testCatalog } from "../helpers/catalog";
import { portView, seaView } from "../helpers/view";

const hosts = (status: string) => [{ serverId: "other", status: "online" }, { serverId: "me", status }];
const summary = { ...testCatalog, T: summaryFor("ko").T };

it("옆칸은 다음 분 경계와 도착에 맞춰 바뀌고, 시간이 멈추면 다시 깨우지 않는다", () => {
  const v = seaView({ blowing: true }, { sailedMs: 539_999 });
  expect(sidebarDelay(v)).toBe(1);
  const last = live(v, 1);
  expect(sidebarLabel(last, summary)).not.toBe(sidebarLabel(v, summary));
  expect(sidebarDelay(last)).toBe(60_000);
  const end = live(last, 60_000);
  expect(sidebarLabel(end, summary)).not.toBe(sidebarLabel(last, summary));
  for (const still of [end, portView({ blowing: true }), seaView()]) expect(sidebarDelay(still)).toBeNull();
});

it("옆칸의 시계는 연결만 돌아오면 멈춰 있고 첫 상태를 받아야 다시 간다", () => {
  expect(liveAt(null, true, 1000)).toBe(1000);
  expect(liveAt(null, false, 1100)).toBeNull();
  const stopped = stopAt(null, false, 1100);
  expect(liveAt(stopped, false, 1200)).toBeNull();
  expect(liveAt(stopAt(stopped, true, 1300), true, 1400)).toBeNull();
  expect(liveAt(null, true, 1500)).toBe(1500);
});
it("구독이 live로 남아도 호스트가 이어져 있지 않으면 끊긴 것이다. 다시 이어지면 돌아온다", () => {
  for (const status of ["idle", "connecting", "offline", "error"]) expect(isOnline("live", hosts(status), "me"), status).toBe(false);
  expect(isOnline("live", hosts("online"), "me")).toBe(true);
});
it("다른 호스트가 끊긴 것은 보지 않는다", () => {
  expect(isOnline("live", [{ serverId: "other", status: "offline" }, { serverId: "me", status: "online" }], "me")).toBe(true);
});
it("호스트가 이어져 있어도 구독이 살아 있지 않으면 끊긴 것이다", () => {
  for (const sub of ["connecting", "error", "closed"]) expect(isOnline(sub, hosts("online"), "me"), sub).toBe(false);
});
it("호스트가 목록에 없으면 구독만 믿는다", () => {
  expect(isOnline("live", [], "me")).toBe(true); expect(isOnline("closed", [], "me")).toBe(false);
});
it("끊긴 시각은 처음 끊긴 때를 지키고, 이어져도 새 뷰가 올 때까지 남는다", () => {
  expect(stopAt(null, true, 10)).toBeNull(); expect(stopAt(null, false, 10)).toBe(10);
  expect(stopAt(10, false, 99)).toBe(10); expect(stopAt(10, true, 99)).toBe(10);
});
