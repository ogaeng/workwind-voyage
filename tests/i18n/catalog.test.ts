import { describe, expect, it } from "vitest";
import { catalogRows, catalogShapeOf, withCatalogText } from "../../scripts/i18n/catalog";
import { rulesOf } from "../../scripts/i18n/rules";
import { catalogKeys } from "../../shared/copy/shape";
import { CATALOG } from "../../shared/content";
import type { Catalog } from "../../shared/content/types";
import { applyAction, freshGame } from "../../shared/game/act";
import { FOE_MOVES, RULES } from "../../shared/game/rules";
import { newGame } from "../../shared/game/sea";
import { addWork } from "../../shared/game/voyage";
import type { Action, Cell, Game } from "../../shared/schema";
import { atSea, event } from "../helpers/game";
import { offSea } from "../helpers/off";
import outcomes from "../helpers/outcomes.json";

// 명세의 허용 목록에서만 키를 만들고, 일지 원문은 별도 기준판에서 읽는다.
function expectedRows(cat: Catalog): Map<string, string> {
  const rows = new Map<string, string>();
  function add(prefix: string, fields: Record<string, string | undefined>) {
    for (const [field, text] of Object.entries(fields)) if (text !== undefined) rows.set(`${prefix}/${field}`, text);
  }
  for (const { id, name, dim, text, again, person } of cat.ports) {
    add(`ports/${id}`, { name, dim, text, "person/name": person.name, "person/hello": person.hello });
    again.forEach((ko, i) => rows.set(`ports/${id}/again/${i}`, ko));
  }
  for (const { id, name, tale, tail, text, again } of cat.discoveries) add(`discoveries/${id}`, { name, tale, tail, text, again });
  for (const { id, pill, text, choices } of cat.events) {
    add(`events/${id}`, { pill, text });
    choices.forEach(({ label }, c) => add(`events/${id}/choices/${c}`, { label }));
  }
  for (const [at, text] of Object.entries(outcomes)) {
    const [id, c, o] = at.split("/");
    add(`events/${id}/choices/${c}/outcomes/${o}`, { text });
  }
  for (const { id, name, line } of cat.tellers) add(`tellers/${id}`, { name, line });
  for (const { id, ask, thanks } of cat.jobs) add(`jobs/${id}`, { ask, thanks });
  for (const { id, name, meet, tell, hint, win, lose, bare, part } of cat.foes) {
    add(`foes/${id}`, { name, meet, hint, win, lose, bare, part });
    for (const move of FOE_MOVES) add(`foes/${id}/tell`, { [move]: tell[move] });
  }
  add("naming", { lastTail: cat.naming.lastTail });
  cat.naming.heads.forEach((ko, i) => rows.set(`naming/heads/${i}`, ko));
  cat.naming.last.forEach((heads, c) => heads.forEach((ko, i) => rows.set(`naming/last/${c}/${i}`, ko)));
  return rows;
}

const asMap = (cat: Catalog) => new Map(catalogRows(cat).map(r => [r.key, r.ko]));

describe("해역의 의미 키", () => {
  it("네 해역의 필드와 옛 결과 번호 전부를 원문 그대로 내보낸다", () => {
    const rows = catalogRows(CATALOG), actual = new Map(rows.map(r => [r.key, r.ko]));
    expect(rows).toHaveLength(actual.size);
    expect([...catalogKeys(catalogShapeOf(CATALOG))]).toEqual(rows.map(({ key }) => key));
    expect(actual).toStrictEqual(expectedRows(CATALOG));
    expect(actual.has("events/last-fleet/choices/0/outcomes/0/text")).toBe(false);
    for (const key of ["events/x-land/choices/0/outcomes/0/text", "events/o-land/choices/0/outcomes/0/text", "events/x-land/choices/2/outcomes/3/text"]) {
      expect(actual.get(key), key).toBeTruthy();
    }
    expect(actual.get("ports/salt/dim")).toBe("짠내 나는 곳");
    expect(actual.has("discoveries/library/tail")).toBe(false);
  });

  it("재발견, 마지막 섬 명명, 의뢰 완료에 실제 표시되는 위치와 조건을 구분한다", () => {
    const rows = new Map(catalogRows(CATALOG).map(row => [row.key, row]));
    expect(rows.get("discoveries/library/text")).toMatchObject({ surface: "발견 장면·도감 본문", context: expect.stringContaining("다른 선장이 다시 발견") });
    expect(rows.get("discoveries/library/again")).toMatchObject({ surface: "미사용 원문", context: expect.stringContaining("발견 장면과 도감은 text를 사용") });
    for (const [c, theme] of ["하늘에 보이는 것", "함께 온 사람들", "지나온 뱃길"].entries()) {
      const key = `events/last-chart/choices/${c}`;
      expect(rows.get(`${key}/label`)?.context).toContain(`naming/last/${c}`);
      expect(rows.get(`${key}/outcomes/0/text`)).toMatchObject({
        surface: "마지막 섬 이름 입력·항해 일지 본문",
        context: expect.stringContaining(theme),
      });
    }
    expect(rows.get("jobs/h-redfox/thanks")).toMatchObject({ surface: "전투 승리·완료 의뢰 일지 본문", context: expect.stringContaining("redfox를 이겼을 때") });
    expect(rows.get("jobs/g-feast/thanks")?.context).toContain("맡긴 항구에서");
    expect(rows.get("jobs/c-chairs/thanks")?.context).toContain("목적지에 입항하면 자동 완료");
    expect(rows.get("jobs/r-aunt/thanks")?.context).toContain("손님을 태운 채 목적지에 입항");
  });

  it("한국어로 왕복하고, 다른 글로 전부 바꿔도 규칙과 선택 필드는 그대로다", () => {
    const before = structuredClone(CATALOG), ko = asMap(CATALOG);
    expect(withCatalogText(CATALOG, ko)).toStrictEqual(before);
    const changed = new Map([...ko.keys()].map(key => [key, `«${key}»`]));
    // 독립 허용 목록의 키로만 기대값을 구성해 규칙까지 포함한 객체 전체를 대조한다.
    const expected = structuredClone(before);
    for (const key of expectedRows(before).keys()) {
      const [group, id, ...rest] = key.split("/");
      let at: unknown = group === "naming" ? expected.naming : expected[group as Exclude<keyof Catalog, "naming">].find(row => row.id === id);
      const path = group === "naming" ? [id, ...rest] : rest;
      const field = path.pop()!;
      for (const segment of path) at = (at as Record<string, unknown>)[segment];
      (at as Record<string, unknown>)[field] = changed.get(key);
    }
    expect(withCatalogText(CATALOG, changed)).toStrictEqual(expected);
    expect(CATALOG).toStrictEqual(before);
  });

  it("누락·여분·공백·규칙 삽입과 원본의 중복 키를 키 이름과 함께 거부한다", () => {
    const key = "ports/salt/dim", ko = asMap(CATALOG);
    const missing = new Map(ko); missing.delete(key);
    expect(() => withCatalogText(CATALOG, missing)).toThrow(key);
    expect(() => withCatalogText(CATALOG, new Map(ko).set(key, " \t\n"))).toThrow(key);
    expect(() => withCatalogText(CATALOG, new Map(ko).set(key, 1 as unknown as string))).toThrow(key);
    for (const extra of ["ports/unknown/name", "ports/salt/specials/0", "events/h-smoke/choices/0/outcomes/0/chance"]) {
      expect(() => withCatalogText(CATALOG, new Map(ko).set(extra, "글 아님"))).toThrow(extra);
    }
    const duplicate = { ...CATALOG, events: [...CATALOG.events, CATALOG.events[0]] };
    expect(() => catalogRows(duplicate)).toThrow(`events/${CATALOG.events[0].id}/pill`);
    expect(() => withCatalogText(duplicate, ko)).toThrow(`events/${CATALOG.events[0].id}/pill`);
    const empty = { ...CATALOG, naming: { ...CATALOG.naming, lastTail: "" } };
    expect(() => catalogRows(empty)).toThrow("naming/lastTail");
  });
});

function atLand(cell: Cell, seed: number, id: "o-land" | "x-land" = "o-land"): Game {
  const port = id === "o-land" ? "starnet" : "z1";
  const lengthMs = id === "o-land" ? RULES.offExplore.ms : RULES.explore.ms;
  return offSea(id, { from: port, to: port, explore: cell, lengthMs, sailedMs: lengthMs, events: [event({ id, atMs: lengthMs / 2, state: "open" })] }, { seed });
}

it.each([1, 7, 157])("씨앗 %i: 표시 글을 바꿔도 새 항해와 행동의 전체 기록이 같다", seed => {
  const changed = withCatalogText(CATALOG, new Map(catalogRows(CATALOG).map(({ key, ko }) => [key, key.startsWith("naming/") ? ko : `«${key}»`])));
  const rules = rulesOf(CATALOG);
  expect(newGame(seed, changed, [])).toStrictEqual(newGame(seed, CATALOG, []));
  expect(newGame(seed, rules, [])).toStrictEqual(newGame(seed, CATALOG, []));
  const now = 1234;
  const run = (start: Game, ...steps: (Action | "work")[]) => {
    let original = start, translated = structuredClone(start), ruleOnly = structuredClone(start);
    for (const action of steps) {
      if (action === "work") {
        const work = [{ ms: 3_600_000, agents: ["a"] }];
        original = addWork(original, work);
        translated = addWork(translated, work);
        ruleOnly = addWork(ruleOnly, work);
        continue;
      }
      const next = applyAction(original, action, original.revision, { cat: CATALOG, now });
      expect(next, action.type).not.toBe(original);
      translated = applyAction(translated, action, translated.revision, { cat: changed, now });
      ruleOnly = applyAction(ruleOnly, action, ruleOnly.revision, { cat: rules, now });
      expect(translated).toStrictEqual(next);
      expect(ruleOnly).toStrictEqual(next);
      original = next;
    }
    return original;
  };
  const start = freshGame(seed, [], { cat: CATALOG, now });
  expect(freshGame(seed, [], { cat: changed, now })).toStrictEqual(start);
  expect(freshGame(seed, [], { cat: rules, now })).toStrictEqual(start);
  expect(start.place.at).toBe("port");
  if (start.place.at === "port") {
    const [job] = start.offers[start.place.port];
    expect(run(start, { type: "accept", job: job.id }).jobs).toEqual([job]);
  }
  for (const choice of [1, 0, 2]) {
    const g = run(atSea({ events: [event({ id: "h-smoke", state: "open" })] }, { seed }), { type: "choose", event: 0, choice });
    expect(g.place).toMatchObject({ voyage: { events: [{ id: "h-smoke", state: "done", choice }] } });
  }
  const fight = run(atSea({ events: [event({ id: "f-red", state: "open" })] }, { seed }), { type: "choose", event: 0, choice: 0 });
  expect(fight.place).toMatchObject({ voyage: { fight: { foe: "red" } } });
  for (const choice of [0, 1, 2]) {
    const choose: Action = { type: "choose", event: 0, choice };
    const home = (cell: Cell) => run(atLand(cell, seed), choose, "work", { type: "enter" });
    const found = home([4, 1]), empty = home([4, 5]);
    expect(found.found).toEqual(["rapids"]);
    expect(found.log.at(-1)).toMatchObject({ k: "voyage", events: [{ id: "o-land", choice, outcome: 0 }] });
    expect(empty.found).toEqual([]);
    const log = empty.log.at(-1);
    expect(log).toMatchObject({ k: "voyage", events: [{ id: "o-land", choice }] });
    if (log?.k === "voyage") expect(choice === 2 ? [1] : [1, 2]).toContain(log.events[0].outcome);
  }
  const near = run(atLand([3, 1], seed, "x-land"), { type: "choose", event: 0, choice: 2 });
  expect(near.place).toMatchObject({ voyage: { events: [{ id: "x-land", choice: 2, outcome: 3 }] } });
});
