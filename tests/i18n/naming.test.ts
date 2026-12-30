import { expect, it } from "vitest";
import { placeGroups, placeOverrides } from "../../scripts/i18n/place-names";
import type { Value } from "../../shared/copy/patterns";
import { LOCALES } from "../../shared/copy/locale";
import { namesFor, numberedPlaceName, type PlaceCopy, koreanPlaceCopy } from "../../shared/copy/place";
import { readBundle } from "../../shared/copy/bundle";
import { locales as bundled } from "../../server/generated/locales";
import { applyAction } from "../../shared/game/act";
import { pastOf } from "../../shared/game/retire";
import { makeView } from "../../shared/game/view";
import { actionSchema, savedStateSchema, type Game } from "../../shared/schema";
import { captain, event } from "../helpers/game";
import { atOff, offCatalog as cat, offSea } from "../helpers/off";

const viewOf = (g: Game) => makeView(g, { cat, blowing: false, codex: [], notices: [], problem: null });

it.each(LOCALES)("%s: 검사기와 화면은 후보 번호·완성형 예외와 소진 꼬리말을 공유한다", (locale) => {
  const values = new Map<string, Value>([["naming/heads/0", " A "], ["naming/heads/1", "B"], ["discoveries/rapids/tail", " Q "]]);
  const placeGroupsForLocale = placeGroups(locale, values, placeOverrides(locale, [["rapids", 1, " C "], ["rapids", -1, " R "]]));
  const copy: PlaceCopy = { locale, placeGroups: placeGroupsForLocale };
  const view = viewOf(atOff("starnet"));
  const entry = { at: "rapids", order: [1, 0], choice: null, kept: null };
  const join = locale === "ko" || locale === "en" ? " " : "";
  const A = `A${join}Q`;
  expect(namesFor(view, entry, copy)).toEqual(["C", A]);
  // 모두 쓴 뒤에는 예외 꼬리말과 첫 빈 번호를 쓴다.
  const taken = ["C", A, ...Array.from({ length: 8 }, (_, i) => `R${join}${i + 2}`)];
  const withNames = (names: string[]) => ({ ...view, captain: { ...view.captain, names: names.map((name, i) => ({ id: `p${i}`, name, cell: null })) } });
  expect(namesFor(withNames(taken), entry, copy)).toEqual([`R${join}10`]);
  expect(namesFor(withNames([...taken, ...Array.from({ length: 90 }, (_, i) => `R${join}${i + 10}`)]), entry, copy)).toEqual([`R${join}100`]);
});

it("NFC 중복과 길이 초과를 빼며 기존에 적힌 글은 건드리지 않는다", () => {
  const decomposed = "가".normalize("NFD");
  const g = atOff("starnet", { captain: captain({ dream: "chart", names: [{ id: "echo", name: decomposed, cell: [2, 5] }] }) });
  const v = viewOf(g), at = "rapids";
  const names = [" 가 ", " 가나다라마바사아자 ", " 12345678 ", "12345678", `x${"\u0301".repeat(32)}`, "123456789", "나"];
  const copy: PlaceCopy = { locale: "ko", placeGroups: [{ id: at, suffix: "R", candidates: names.map((name, index) => ({ name, index })) }] };
  expect(namesFor(v, { at, order: [0, 1, 2, 3, 4, 5, 6], choice: null, kept: null }, copy)).toEqual(["12345678", "나"]);
  expect(v.captain.names[0].name).toBe(decomposed);
});

it("영어 마지막 섬이 소진되면 999까지 공백을 쓰고 1000부터 공백을 빼 입항한다", () => {
  const bundle = readBundle(bundled.en, "en");
  const values = new Map(bundle.entries);
  const copy: PlaceCopy = { locale: "en", placeGroups: placeGroups("en", values, placeOverrides("en", bundle.places)) };
  const g = offSea("last-chart", {
    to: "starnet", sailedMs: 2_400_000, last: { dream: "chart", won: true, seen: false },
    events: [event({ id: "last-chart", state: "done", choice: 0, outcome: 0 })],
  }, { captain: captain({ n: 1012, dream: "chart" }) });
  const group = copy.placeGroups.find(({ id }) => id === "last/0")!;
  expect(group.suffix).toBe("Isle");
  const base = pastOf({ ...g, captain: { ...g.captain, done: { choice: 0 } } }, null, 9);
  const captains = [...group.candidates.map(({ name }) => name), ...Array.from({ length: 997 }, (_, i) => `Isle ${i + 2}`)].map((name, i) => ({ ...base, n: i + 1, names: [{ id: "last", cell: null, name }] }));
  const options = { cat, blowing: false, codex: [], notices: [], problem: null, captains };
  const candidate = () => { const v = makeView(g, options); return namesFor(v, v.naming[0], copy); };
  expect(candidate()).toEqual(["Isle 999"]);
  captains.push({ ...base, n: captains.length + 1, names: [{ id: "last", cell: null, name: "Isle 999" }] });
  expect(candidate()).toEqual(["Isle1000"]);
  captains.push({ ...base, n: captains.length + 1, names: [{ id: "last", cell: null, name: "Isle1000" }] });
  const [lastName] = candidate();
  expect(lastName).toBe("Isle1001");
  const after = applyAction(g, actionSchema.parse({ type: "enter", lastName }), g.revision, { cat, past: captains, now: 9 });
  expect([after.revision, after.rolls]).toEqual([g.revision + 1, g.rolls + 1]);
  const saved = savedStateSchema.parse({ version: 5, game: after, codex: [], tales: {}, captains, clock: { at: 0, agents: {}, titles: {} }, notices: [] });
  expect(saved.game.captain.names).toEqual([{ id: "last", cell: null, name: "Isle1001" }]);
});

it("검수 꼬리말도 들어갈 수 없는 자릿수에서는 이미 쓰이지 않은 번호를 반환한다", () => {
  const used = new Set(Array.from({ length: 998 }, (_, i) => i < 98 ? `ABCDE ${i + 2}` : `ABCDE${i + 2}`));
  used.add("1000");
  expect(numberedPlaceName("en", "ABCDE", used)).toBe("1001");
});

it.each([0, 1, 2] as const)("마지막 섬 갈래 %i: 언어별 입항은 자동 이름 외에 저장 결과가 같다", (choice) => {
  const before = offSea("last-chart", {
    to: "starnet", sailedMs: 2_400_000, last: { dream: "chart", won: true, seen: false },
    events: [event({ id: "last-chart", state: "done", choice, outcome: 0 })],
  }, { captain: captain({ dream: "chart" }) });
  const view = viewOf(before), entry = view.naming[0];
  expect(entry).toMatchObject({ at: "last", choice });
  const ctx = { cat, now: 9 };
  const saved = (g: Game) => ({ version: 5, game: g, codex: [], tales: {}, captains: [], clock: { at: 0, agents: {}, titles: {} }, notices: [] });
  const legacy = applyAction(before, { type: "enter" }, before.revision, ctx);
  for (const [i, locale] of LOCALES.entries()) {
    const copy: PlaceCopy = locale === "ko" ? koreanPlaceCopy(cat) : {
      locale,
      placeGroups: [0, 1, 2].map((branch) => ({ id: `last/${branch}`, suffix: "X", candidates: entry.order.map((index) => ({ index, name: `N${i}-${branch}-${index}` })) })),
    };
    const [lastName] = namesFor(view, entry, copy);
    expect(lastName).toBe(locale === "ko" ? legacy.captain.names[0].name : `N${i}-${choice}-${entry.order[0]}`);
    const action = actionSchema.parse({ type: "enter", lastName });
    const after = applyAction(before, action, before.revision, ctx);
    expect([after.revision, after.rolls]).toEqual([before.revision + 1, before.rolls + 1]);
    expect(after.captain.names).toEqual([{ id: "last", cell: null, name: lastName }]);
    expect(saved({ ...after, captain: { ...after.captain, names: legacy.captain.names } })).toStrictEqual(saved(legacy));
  }
});
