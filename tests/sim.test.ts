import { describe, expect, it } from "vitest";
import type { Action, View } from "../shared/schema";
import { CATALOG } from "../shared/content";
import { applyAction, freshGame } from "../shared/game/act";
import { rng } from "../shared/game/rng";
import { makeView } from "../shared/game/view";
import { peaceful, randomPlayer, routePlayer, thinker, play, type Player } from "./helpers/players";
import { testCatalog } from "./helpers/catalog";
import { atSea, event, game } from "./helpers/game";

const seeds = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
const players: [string, Player][] = [["아무나", randomPlayer], ["한 길", routePlayer], ["생각하는 선장", thinker]];
const viewOf = (g: ReturnType<typeof game>): View =>
  makeView(g, { cat: CATALOG, blowing: true, codex: [], notices: [], problem: null });

describe("모의 항해", () => {
  it.each(players)("%s: 같은 씨앗이면 같은 결과다", (_, p) => {
    expect(play(3, p, 12)).toEqual(play(3, p, 12));
  });

  it.each(players)("%s: 씨앗 스무 개를 막히지 않고 마친다", (_, p) => {
    for (const s of seeds(20)) {
      const out = play(s, p, 30);
      expect(out.stuckAt, `씨앗 ${s}`).toBeNull();
      expect(out.arrivals, `씨앗 ${s}`).toBe(30);
      expect(Number.isFinite(out.earned)).toBe(true);
    }
  });

  it.each(players)("%s: 고른 행동은 늘 받아들여진다", (_, p) => {
    for (const s of seeds(5)) expect(play(s, p, 20).refused, `씨앗 ${s}`).toBe(0);
  });

  it("아무것도 고르지 않는 사람은 항구에서 막힌 것으로 센다", () => {
    expect(play(1, () => null, 5).stuckAt).toBe(0);
  });

  it("행동만 끝없이 되풀이하는 사람도 멈춘다", () => {
    let on = false;
    const loop: Player = (v) => {
      if (!v.port) return null;
      on = !on;
      return on ? { type: "buy", good: "salt", count: 1 } : { type: "sell", good: "salt", count: 1 };
    };
    expect(play(1, loop, 5).stuckAt).toBe(0);
  });

  it("바다에서 할 일이 없으면 시간을 흘린다", () => {
    const v = viewOf(atSea());
    for (const [, p] of players) expect(p(v, rng(1))).toBeNull();
  });

  it("도착하면 들어간다. 열린 사건이 있으면 먼저 고른다", () => {
    const id = CATALOG.events.find((e) => e.kind === "horizon")!.id;
    const done = viewOf(atSea({ sailedMs: 600_000, events: [event({ id, state: "done", choice: 0, outcome: 0 })] }));
    const open = viewOf(atSea({ sailedMs: 600_000, events: [event({ id, state: "open" })] }));
    for (const [, p] of players) expect(p(done, rng(1))).toEqual({ type: "enter" });
    for (const p of [routePlayer, thinker]) expect(p(open, rng(1))?.type).toBe("choose");
  });

  it("생각하는 선장은 발견물을 찾거나 섬 이야기를 들을 수 있는 선택을 고른다", () => {
    for (const e of CATALOG.events.filter((x) => x.kind === "horizon" && x.region !== "off")) { // 지도 밖의 수평선에는 발견도 이야기도 없다
      const a = thinker(viewOf(atSea({ sailedMs: 400_000, events: [event({ id: e.id, state: "open" })] }, { money: 500 })), rng(1)) as Action;
      if (a.type !== "choose") throw new Error("고르지 않았다");
      expect(e.choices[a.choice].outcomes.some((o) => o.find || o.clue), e.id).toBe(true);
    }
  });

  it("생각하는 선장은 들은 값이 가장 많이 남는 물건을 싣는다", () => {
    const g = game({ memo: { p2: { n: 1, sell: { salt: 10, fish: 90, rope: 20, glass: 20, tea: 40, oil: 60 } } }, supply: 3 });
    let cur = g;
    const bought: string[] = [];
    for (let i = 0; i < 30; i++) {
      const a = thinker(viewOf(cur), rng(1));
      if (a === null) break;
      if (a.type === "buy") bought.push(a.good);
      if (a.type === "depart") { expect(a.to).toBe("p2"); break; }
      cur = applyAction(cur, a, cur.revision, { cat: CATALOG, now: 0 });
    }
    expect(bought).toContain("fish");
    expect(bought).not.toContain("salt");
  });

  it("생각하는 선장은 돈이 넉넉하면 등급을 올린다", () => {
    const a: string[] = [];
    let cur = game({ money: 9_000, arrivals: 20 });
    for (let i = 0; i < 40; i++) {
      const x = thinker(viewOf(cur), rng(1));
      if (x === null || x.type === "depart") break;
      a.push(x.type);
      cur = applyAction(cur, x, cur.revision, { cat: CATALOG, now: 0 });
    }
    expect(a).toContain("upgrade");
  });

  it("새 게임의 화면만 보고 고른다", () => {
    const v = viewOf(freshGame(5, [], { cat: CATALOG, now: 0 }));
    const before = JSON.stringify(v);
    for (const [, p] of players) p(v, rng(1));
    expect(JSON.stringify(v)).toBe(before);
  });
});

describe("안개 해역의 모의 항해 (시험용 글)", () => {
  const run = (p: Player) => seeds(20).map((s) => play(s, p, 60, testCatalog));
  it.each([...players, ["싸우지 않는 선장", peaceful] as [string, Player]])("%s: 막히지 않고, 고른 행동은 늘 받아들여진다", (_, p) => {
    for (const x of run(p)) expect([x.stuckAt, x.refused, x.arrivals]).toEqual([null, 0, 60]);
  });
  it("생각하는 선장은 싸워서 이기고, 싸우지 않는 선장은 한 번도 싸우지 않는다", () => {
    const battles = run(thinker);
    const sum = (k: "win" | "lose") => battles.reduce((n, x) => n + x.fights[k], 0);
    expect(sum("win")).toBeGreaterThan(sum("lose") * 3);
    expect(battles.some((x) => x.redAt !== null)).toBe(true);
    for (const { fights } of run(peaceful)) expect([fights.win, fights.lose, fights.part]).toEqual([0, 0, 0]);
  });
});
