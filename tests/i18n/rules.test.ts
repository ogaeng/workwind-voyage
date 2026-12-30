import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { rulesOf } from "../../scripts/i18n/rules";
import { CATALOG } from "../../shared/content";
import { applyAction, freshGame } from "../../shared/game/act";
import { migrate } from "../../shared/game/migrate";
import { LAST_ISLE } from "../../shared/game/names";
import { canRetire, succeed, type RetireAsk } from "../../shared/game/retire";
import { regionOf, reach } from "../../shared/game/sea";
import { makeView } from "../../shared/game/view";
import { addWork } from "../../shared/game/voyage";
import { savedStateSchema, type Action, type Game, type SavedState } from "../../shared/schema";
import { farSea } from "../helpers/far";
import { captain, MIN } from "../helpers/game";
import { offSea } from "../helpers/off";

const rules = rulesOf(CATALOG);
const now = 1_000;
const both = (g: Game, a: Action): Game => {
  const before = applyAction(g, a, g.revision, { cat: CATALOG, now });
  const after = applyAction(g, a, g.revision, { cat: rules, now });
  expect(after).toStrictEqual(before);
  expect(after.revision).toBe(g.revision + 1);
  return after;
};

describe("게임 규칙 투영", () => {
  it("표시 문장을 빼도 사건, 원래 선택, 결과 번호가 남는다", () => {
    expect(rules).not.toHaveProperty("foes");
    expect(rules.naming.heads).toEqual({ length: CATALOG.naming.heads.length });
    expect(rules.ports.every((p) => !("name" in p) && !("dim" in p))).toBe(true);
    expect(rules.discoveries.every((d) => !("name" in d) && !("tail" in d))).toBe(true);
    expect(rules.jobs.every((j) => !("ask" in j) && !("thanks" in j))).toBe(true);
    expect(rules.events.map((e) => e.id)).toEqual(CATALOG.events.map((e) => e.id));
    for (const [i, e] of rules.events.entries()) {
      const old = CATALOG.events[i];
      expect(e).not.toHaveProperty("pill");
      expect(e).not.toHaveProperty("text");
      expect(e.choices.map((c) => ({ fight: c.fight, pass: c.pass, odds: c.outcomes.map((o) => o.chance) })))
        .toEqual(old.choices.map((c) => ({ fight: c.fight, pass: c.pass, odds: c.outcomes.map((o) => o.chance) })));
      for (const c of e.choices) {
        expect(c).not.toHaveProperty("label");
        for (const o of c.outcomes) expect(o).not.toHaveProperty("text");
      }
    }
  });

  it("같은 씨앗으로 시작해 사건을 고르고 입항해도 전체 상태가 같다", () => {
    const seed = 11;
    const start = freshGame(seed, [], { cat: rules, now });
    expect(start).toStrictEqual(freshGame(seed, [], { cat: CATALOG, now }));
    if (start.place.at !== "port") throw new Error("정박 필요");
    const from = start.place.port;
    const to = reach(start, from).find((p) => regionOf(start.sea, from, p) === "near")!;
    let g = addWork(both(start, { type: "depart", to }), [{ ms: 30 * MIN, agents: ["test"] }]);
    if (g.place.at !== "sea") throw new Error("출항 필요");
    const id = g.place.voyage.events[0].id;
    const choice = CATALOG.events.find((e) => e.id === id)!.choices.findIndex((c) => c.fight === undefined && c.cost.supply === undefined && c.cost.money === undefined && c.role === undefined);
    g = both(g, { type: "choose", event: 0, choice });
    const home = both(g, { type: "enter" });
    expect(home.place).toMatchObject({ at: "port", port: to });
    expect(home.log).toEqual(expect.arrayContaining([expect.objectContaining({ k: "voyage", events: [expect.objectContaining({ id, choice, outcome: expect.any(Number) })] })]));
  });

  it.each([
    { id: "x-land", g: farSea("x-land", { explore: [3, 0] }), choice: 0, outcome: 0 },
    { id: "x-land", g: farSea("x-land", { explore: [3, 1] }), choice: 2, outcome: 3 },
    { id: "o-land", g: offSea("o-land", { explore: [4, 0] }), choice: 2, outcome: 0 },
  ])("$id: 확률 0 탐사 결과에서 선택 $choice, 결과 $outcome을 보존한다", ({ id, g, choice, outcome }) => {
    expect(both(g, { type: "choose", event: 0, choice }).place).toMatchObject({ at: "sea", voyage: { events: [{ id, choice, outcome }] } });
  });

  it("결과 목록이 빈 선택은 결과 번호 없이 같은 전투를 연다", () => {
    const g = both(farSea("x-twin"), { type: "choose", event: 0, choice: 0 });
    expect(g.place).toMatchObject({ at: "sea", voyage: {
      fight: { foe: "twin", turn: 0 },
      events: [{ id: "x-twin", state: "done", choice: 0, outcome: null }],
    } });
  });

  it.each([0, 1, 2])("마지막 섬 %d번 선택에서 구형 입항과 다음 입항이 같다", (choice) => {
    const g = offSea("last-chart", {
      to: "starnet", last: { dream: "chart", won: false, seen: false }, sailedMs: 40 * MIN,
    }, { captain: captain({ dream: "chart" }) });
    const won = both(g, { type: "choose", event: 0, choice });
    const o = { blowing: false, codex: [], notices: [], problem: null };
    const v = makeView(won, { ...o, cat: rules });
    expect(v).toStrictEqual(makeView(won, { ...o, cat: CATALOG }));
    expect(v.naming).toEqual([{ at: LAST_ISLE, choice, kept: null, order: expect.any(Array) }]);
    const named = both(won, { type: "enter" });
    const name = named.captain.names.find((n) => n.id === LAST_ISLE)?.name;
    expect(name).toBeDefined();
    expect([named.revision - won.revision, named.rolls - won.rolls]).toEqual([1, 1]);
    const home = both(both(named, { type: "enter" }), { type: "enter" });
    expect(home.captain.done).toEqual({ choice });
    expect(home.captain.names).toEqual(named.captain.names);
  });

  it("이름을 남긴 선장이 은퇴해도 다음 항해와 지난 기록이 같다", () => {
    const g = offSea("last-chart", {
      to: "starnet", last: { dream: "chart", won: false, seen: false }, sailedMs: 40 * MIN,
    }, { captain: captain({ dream: "chart" }) });
    let home = both(g, { type: "choose", event: 0, choice: 1 });
    for (let i = 0; i < 3; i++) home = both(home, { type: "enter" });
    const save: SavedState = {
      version: 5, game: home, codex: [], tales: {}, captains: [], clock: { at: now, agents: {}, titles: {} }, notices: [],
    };
    const ask: RetireAsk = { type: "retire", captain: home.captain.n, name: "포구", heir: null };
    expect(canRetire(home, ask, home.revision)).toBe(true);
    const next = succeed(save, ask, { cat: rules, seed: 19, now });
    expect(next).toStrictEqual(succeed(save, ask, { cat: CATALOG, seed: 19, now }));
    expect(next.captains[0].names).toEqual(home.captain.names);
    expect(next.game.captain).toMatchObject({ n: 2, name: ask.name, names: [] });
  });

  it("옛 항해와 선장 계승 저장을 옮겨도 같은 형식 5다", () => {
    const fixture = (name: string): unknown => JSON.parse(readFileSync(`tests/fixtures/${name}.json`, "utf8"));
    const v2 = Object.values(fixture("saved-v2") as Record<string, unknown>);
    for (const raw of [...v2, fixture("saved-v3-far"), fixture("saved-v4-heirs"), fixture("saved-v4-trip-land")]) {
      const next = migrate(raw, rules);
      expect(next).toStrictEqual(migrate(raw, CATALOG));
      expect(savedStateSchema.parse(next).version).toBe(5);
    }
  });
});
