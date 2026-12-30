import { expect, it } from "vitest";
import { receive } from "../../client/receive";
import { stopAt } from "../../client/online";
import { live } from "../../shared/game/view";
import { portView, seaView } from "../helpers/view";

it("늦은 답은 버리고 같은 번호의 답과 새 게임의 첫 구독은 받는다", () => {
  const first = receive(null, portView({ revision: 7 }), "watch", 100);
  const late = receive(first, portView({ revision: 6 }), "reply", 200);
  expect(late).toBe(first);
  const same = receive(late, portView({ revision: 7, money: 80 }), "reply", 300);
  expect(same).toMatchObject({ at: 300, seq: 2, view: { money: 80 } });
  const reset = receive(same, portView({ revision: 0 }), "watch", 400);
  expect(reset).toMatchObject({ at: 400, seq: 3, view: { revision: 0 } });
});

it("끊긴 시각 이후 늦은 답이 와도 항해 보정 기준이 바뀌지 않는다", () => {
  const first = receive(null, seaView({ blowing: true, revision: 2 }), "watch", 1000);
  const stopped = stopAt(null, false, 3000);
  const late = receive(first, seaView({ revision: 1 }), "reply", 8000);
  const end = stopAt(stopped, true, 9000);
  expect(live(late.view, (end ?? 9000) - late.at).sea?.sailedMs).toBe(2000);
});
