import { expect, it } from "vitest";
import { createEngine } from "../../server/engine";
import { testCatalog as cat } from "../helpers/catalog";
import { savedStateSchema, type SavedState } from "../../shared/schema";
it.each([1, 120000, 120001, 86400000])("시계 정정 %i ms: 오래된 응답은 거절하고 큰 역행만 재설정한다", gap => {
  let now = 90000000;
  const saves: SavedState[] = [];
  const deps = {
    timeMode: "observed" as const, cat, seed: () => 11, now: () => now, setTimer: () => () => {},
    saver: { save: (s: SavedState) => saves.push(s), flush: async () => {}, handOver: async () => true },
  };
  const engine = createEngine({ state: null, readOnly: false, problem: null }, deps);
  const batch = { continuity: "live" as const, partial: false, rows: [
    { id: "a", scope: "w", label: "a", marker: "m", since: 1, state: "work" as const, notifyEnd: false },
  ] };
  engine.observe({ ...batch, at: now });
  engine.act({ type: "depart", to: engine.view().port!.departs[0].to }, 0);
  expect(engine.observe({ ...batch, at: now - gap })).toBe(false);
  now -= gap;
  expect(engine.observe({ ...batch, at: now })).toBe(gap > 120000);
  expect(engine.view().sea?.sailedMs).toBe(0);
  if (gap <= 120000) return;
  expect(saves.at(-1)?.clock.at).toBe(now);
  engine.saveResult(false);
  expect(engine.view().problem?.kind).toBe("unsaved");
  const restored = createEngine({ state: saves.at(-1)!, readOnly: false, problem: null }, deps);
  now += 5000;
  restored.observe({ ...batch, at: now, continuity: "recover" });
  expect(restored.view().sea?.sailedMs).toBe(5000);
});
it("화면과 종료는 자동 가산하지 않고 항해를 민 일만 알린다", async () => {
  let now = 1000;
  const saves: SavedState[] = [];
  const engine = createEngine(
    { state: null, readOnly: false, problem: null },
    {
      timeMode: "observed",
      cat,
      seed: () => 11,
      now: () => now,
      setTimer: () => {
        throw Error("timer");
      },
      saver: {
        save: (s) => {
          saves.push(s);
        },
        flush: async () => {},
        handOver: async () => true,
      },
    },
  );
  const a = {
    id: "abcdef123",
    label: "one",
    scope: "w",
    marker: "work:1000",
    since: 1000,
    state: "work" as const,
    notifyEnd: false,
  };
  expect(engine.observe({ at: now, rows: [a], continuity: "initial", partial: false })).toBe(true);
  engine.act({ type: "depart", to: engine.view().port!.departs[0].to }, 0);
  now += 9000;
  engine.subscribe(() => {});
  expect(engine.view().sea?.sailedMs).toBe(0);
  const saved = saves.length;
  expect(engine.observe({ at: 999, rows: [], continuity: "live", partial: false })).toBe(false);
  expect(saves).toHaveLength(saved);
  expect(
    engine.observe({
      at: now,
      rows: [{ ...a, state: "end", notifyEnd: true, since: 6000 }],
      continuity: "live",
      partial: false,
    }),
  ).toBe(true);
  expect(engine.view().notices[0]).toEqual({ kind: "done", agentId: a.id, title: "abcdef" });
  expect(engine.nextObservationMs()).toBe(300000);
  now += 5000;
  await engine.dispose();
  expect(savedStateSchema.parse(saves.at(-1)).clock.at).toBe(10000);
  expect(engine.view().sea?.sailedMs).toBe(5000);
  expect(saves.at(-1)?.clock.titles[a.id]).toBe("one");
  const past = savedStateSchema.parse(saves.at(-1));
  const restored = createEngine({ state: past, readOnly: false, problem: null }, {
    timeMode: "observed", cat, seed: () => 11, now: () => now, setTimer: () => () => {},
    saver: { save: s => saves.push(s), flush: async () => {}, handOver: async () => true },
  });
  expect(restored.view().notices).toEqual([{ kind: "done", agentId: a.id, title: "abcdef" }]);
  restored.observe({ at: now, rows: [], continuity: "recover", partial: false });
  expect(saves.at(-1)?.clock.titles[a.id]).toBe("one");
  expect(saves.at(-1)?.notices).toEqual(past.notices);
  await restored.dispose();
});
