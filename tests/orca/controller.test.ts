import { it, expect, vi } from "vitest";
import { createEngine } from "../../server/engine";
import { testCatalog as cat } from "../helpers/catalog";
import { situation } from "../../shared/game/situation";
import { createController } from "../../orca/controller";
import type { Observation } from "../../shared/game/observed";
it("첫 동기화와 실패 중 출항 차단, 부분 누락 중 두 창은 한 번만 출항", async () => {
  let now = 86400100;
  const engine = createEngine(
    { state: null, problem: null, readOnly: false },
    {
      cat,
      timeMode: "observed",
      now: () => now,
      seed: () => 10,
      setTimer: () => () => {},
      saver: { save() {}, handOver: async () => false, flush: async () => {} },
    },
  );
  const read = vi
    .fn<() => Promise<Observation | null>>()
    .mockResolvedValueOnce({ at: now, continuity: "live", partial: false, rows: [] })
    .mockResolvedValue({ at: 100, continuity: "live", partial: true, rows: [] });
  const publish = vi.fn();
  const c = createController(engine, { read, settle() {}, stop() {} }, publish);
  const view = engine.view(),
    act = () => c.act({ type: "depart", to: view.port!.departs[0].to }, 0, situation(view));
  try {
    expect((await act()).ok).toBe(false);
    await c.start();
    now = 100;
    await c.refresh();
    expect(publish.mock.lastCall?.[1]).toBe(true);
    read.mockResolvedValueOnce(null);
    expect((await act()).ok).toBe(false);
    await c.refresh();
    read.mockResolvedValueOnce({ at: 99, continuity: "live", partial: false, rows: [] });
    expect((await act()).ok).toBe(false);
    expect(engine.view().revision).toBe(0);
    expect(publish.mock.lastCall?.slice(1)).toEqual([false, false]);
    expect((await act()).ok).toBe(false);
    await c.refresh();
    expect((await Promise.all([act(), act()])).map((x) => x.ok)).toEqual([true, false]);
    expect(engine.view().revision).toBe(1);
  } finally {
    await c.stop();
    await engine.dispose();
  }
});
