import { describe, expect, it } from "vitest";
import { savedStateSchema, type DreamId } from "../shared/schema";
import { okName } from "../shared/game/name";
import { nameAt } from "../shared/game/names";
import { RULES } from "../shared/game/rules";
import { saga } from "./helpers/dreamer";

const SLOW = 600; // 아주 천천히 버는 선장도 끝까지 본다
describe("넷째 꿈이 든 여러 선장", () => {
  it.each([[["chart", "chart", "chart"]], [["trade", "promise", "fleet", "chart"]], [["chart", "trade", "promise", "fleet"]]] as [DreamId[]][])("%s: 모두 이루고, 막히거나 거절되지 않는다", (dreams) => {
    for (let s = 1; s <= 12; s++) {
      const { runs, saved, asked, made } = saga(s, dreams, SLOW), caps = saved.captains;
      for (const x of runs) expect([x.stuckAt, x.refusals, x.unseen], `씨앗 ${s}`).toEqual([null, [], false]);
      expect(made, `씨앗 ${s}`).toBe(asked); expect(savedStateSchema.parse(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
      for (const c of caps) {
        expect(c.names).toHaveLength(c.dream === "chart" ? RULES.named + 1 : 0);
        for (const n of c.names) { expect(okName(n.name), n.name).toBe(true); expect(nameAt(caps, n.id, c.n)?.name).toBe(n.name); }
      }
      // 이름이 적힌 곳은 다음 바다에서도 그 자리다
      for (const n of caps.flatMap((c) => c.names)) if (n.cell !== null) expect(saved.game.sea.discoveries).toContainEqual({ id: n.id, region: "off", cell: n.cell });
    }
  }, 120_000);
});
