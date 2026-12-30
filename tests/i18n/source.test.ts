import { describe, expect, it } from "vitest";
import { catalogRows, withCatalogText } from "../../scripts/i18n/catalog";
import { sourceRows } from "../../scripts/i18n/source";
import { CATALOG } from "../../shared/content";
import { DREAM_TEXT, NAMES } from "../../shared/content/captain";
import { CREW_TEXT, FACTION_TEXT, ROLE_TEXT, SKILL_TEXT, STANDING_TEXT } from "../../shared/content/crew";
import { GUIDE, LINES, TIPS } from "../../shared/content/lines";
import { TALES } from "../../shared/content/tales";
import { DYE_TEXT, GOOD_TEXT, PART_TEXT, SHIP_TEXT } from "../../shared/content/things";
import { koreanPlaceCopy, namesFor } from "../../shared/copy/place";
import { storyTextKo } from "../../shared/copy/story-ko";
import { applyAction } from "../../shared/game/act";
import { candidateOrder, chartedOf, LAST_ISLE } from "../../shared/game/names";
import { storyOf } from "../../shared/game/story";
import { makeView } from "../../shared/game/view";
import type { Game, Past } from "../../shared/schema";
import { captain, event } from "../helpers/game";
import { offGame, offSea } from "../helpers/off";

const rows = () => new Map(sourceRows().map(row => [row.key, row]));

describe("정적 한국어 원문", () => {
  it("허용된 상수의 모든 글과 원래 번호만 목록에 넣는다", () => {
    const all = sourceRows();
    const expected = new Map(catalogRows(CATALOG).map(({ key, ko }) => [key, ko]));
    function collect(key: string, value: unknown): void {
      if (typeof value === "string") expected.set(key, value);
      else if (typeof value === "object" && value !== null) {
        for (const [id, child] of Object.entries(value)) collect(`${key}/${id}`, child);
      }
    }
    for (const [prefix, value] of Object.entries({
      dream: DREAM_TEXT, names: NAMES, role: ROLE_TEXT, crew: CREW_TEXT, skill: SKILL_TEXT,
      faction: FACTION_TEXT, standing: STANDING_TEXT, tales: TALES, tips: TIPS, lines: LINES,
      ship: SHIP_TEXT, dye: DYE_TEXT, good: GOOD_TEXT, part: PART_TEXT,
    })) collect(prefix, value);
    for (const { id, title, text } of GUIDE) collect(`guide/${id}`, { title, text });
    expect(all).toHaveLength(expected.size);
    expect(new Map(all.map(({ key, ko }) => [key, ko]))).toStrictEqual(expected);
    for (const { key, ko, speaker, surface, context } of all) {
      expect([ko, speaker, surface, context].every(value => !!value.trim()), key).toBe(true);
    }
  });

  it("선원 여덟 명의 사연 네 토막과 두 대사, 꿈 네 가지의 걸음과 결말을 원래 순서로 보존한다", () => {
    const byKey = rows();
    expect(Object.keys(TALES)).toHaveLength(8);
    for (const [id, stories] of Object.entries(TALES)) {
      expect(stories).toHaveLength(4);
      stories.forEach(({ title, said }, part) => {
        expect(byKey.get(`tales/${id}/${part}/title`)?.ko).toBe(title);
        expect(said).toHaveLength(2);
        said.forEach((ko, i) => expect(byKey.get(`tales/${id}/${part}/said/${i}`)).toMatchObject({ ko, speaker: `선원/${id}` }));
      });
    }
    expect(byKey.get("tales/star/0/said/1")?.ko).toBe(TALES.star[0].said[1]);
    expect(Object.keys(DREAM_TEXT)).toHaveLength(4);
    for (const [id, { steps, done, next }] of Object.entries(DREAM_TEXT)) {
      expect(steps).toHaveLength(3);
      steps.forEach((ko, i) => expect(byKey.get(`dream/${id}/steps/${i}`)?.ko).toBe(ko));
      expect(byKey.get(`dream/${id}/done`)).toMatchObject({ ko: done, speaker: "갑판장/bosun" });
      expect(byKey.get(`dream/${id}/next`)).toMatchObject({ ko: next, speaker: "갑판장/bosun" });
    }
  });

  it("사연 토막마다 함께한 항해 횟수·장소·보상이 다르고 선장 후보는 사용 중인 이름을 피한다", () => {
    const byKey = rows();
    const tale = (part: number) => byKey.get(`tales/star/${part}/said/0`)?.context;
    expect(tale(0)).toContain("4회");
    expect(tale(1)).toMatch(/10회.*안개 해역.*wax.*빈 적재 칸/);
    expect(tale(2)).toMatch(/18회.*lamp 세력.*등급 3 이상.*단서.*600골드/);
    expect(byKey.get("tales/gull/2/said/0")?.context).toContain("blue 세력");
    expect(tale(3)).toMatch(/28회.*먼 바다.*항해 재주.*별도 물품/);
    expect(byKey.get("names/0")?.context).toContain("현재와 지난 선장이 쓰는 이름은 후보에서 제외");
  });

  it("후보 수와 배열 차례를 유지하고 길잡이는 ID와 표시 글만 내보낸다", () => {
    const byKey = rows();
    const originalOrder = (prefix: string) => [...byKey.values()].filter(({ key }) => key.startsWith(`${prefix}/`)).map(({ ko }) => ko);
    expect(originalOrder("names")).toStrictEqual(NAMES);
    expect(NAMES).toHaveLength(30);
    expect(originalOrder("naming/heads")).toStrictEqual(CATALOG.naming.heads);
    expect(CATALOG.naming.heads).toHaveLength(40);
    expect(CATALOG.naming.last).toHaveLength(3);
    CATALOG.naming.last.forEach((heads, c) => {
      expect(heads).toHaveLength(12);
      expect(originalOrder(`naming/last/${c}`)).toStrictEqual(heads);
    });
    expect(byKey.get("naming/lastTail")?.ko).toBe(CATALOG.naming.lastTail);
    expect(originalOrder("lines/blowAt/far")).toStrictEqual(LINES.blowAt.far);
    expect(originalOrder("lines/named")).toStrictEqual(LINES.named);
    expect(byKey.has("guide/blank/grade")).toBe(false);
    expect(byKey.get("guide/blank/text")).toMatchObject({ context: expect.stringContaining("등급 4") });
  });

  it("같은 글이어도 표시 위치를 구분하고 인사·사연·길잡이의 화자를 섞지 않는다", () => {
    const byKey = rows();
    const pill = byKey.get("events/last-chart/pill"), title = byKey.get("dream/chart/last");
    expect(pill?.ko).toBe("지도의 끝");
    expect(title?.ko).toBe(pill?.ko);
    expect(title?.surface).not.toBe(pill?.surface);
    expect(title?.context).not.toBe(pill?.context);
    expect(byKey.get("ports/salt/person/hello")).toMatchObject({ speaker: "항구 사람/salt", surface: "항구 주점 본문" });
    expect(byKey.get("ports/salt/text")).toMatchObject({ speaker: "갑판장/bosun", surface: "항구 시장 본문" });
    expect(byKey.get("lines/taleOpen")).toMatchObject({ speaker: "갑판장/bosun", context: expect.stringContaining("사연을 듣기 전") });
    expect(byKey.get("crew/star/hello")?.speaker).toBe("선원/star");
    expect(byKey.get("crew/gull/hello")?.speaker).toBe("선원/gull");
    expect(byKey.get("tales/star/0/said/1")?.speaker).toBe("선원/star");
    expect(byKey.get("lines/metAgain/horizon")).toMatchObject({ surface: expect.stringContaining("이름 옆") });
  });
});

it("후보에 쓰인 철자여도 확정 이름·명명자·지난 선장 이야기 속 이름은 그대로 둔다", () => {
  const original = koreanPlaceCopy(CATALOG);
  const rapids = original.placeGroups.find(({ id }) => id === "rapids")!;
  const first = candidateOrder(offGame(), "rapids", CATALOG.naming).order[0];
  const mine: Game["captain"]["names"] = [{ id: "rapids", cell: [4, 0], name: rapids.candidates[first].name }];
  const previous: Past = {
    n: 1, name: "물마루", dream: "chart", done: { choice: 0 }, since: 0, until: 1, arrivals: 90, start: "salt", tone: 0,
    look: { ship: "plain", sail: "sail-plain", dye: null, grade: 4 }, crew: [], heir: null,
    found: ["rapids"], best: 0, grown: [], beaten: [], fought: null,
    names: [...mine, { id: LAST_ISLE, cell: null, name: "은하수 끝섬" }],
  };
  const past = [previous];
  const g = offSea("last-chart", {
    sailedMs: 2_400_000, to: "starnet", last: { dream: "chart", won: true, seen: false },
    events: [event({ id: "last-chart", state: "done", choice: 0, outcome: 0 })],
  }, { captain: captain({ n: 2, name: "새벽돛", dream: "chart", ask: "seen", names: mine }), found: ["rapids"] });
  // 지명과 꼬리말은 바꾸지 않고, 후보의 앞말만 교체한다.
  const translated = withCatalogText(CATALOG, new Map(catalogRows(CATALOG).map(({ key, ko }) =>
    [key, /^naming\/(heads|last)\//.test(key) ? `새${key.split("/").at(-1)}` : ko])));
  const translatedPlaces = koreanPlaceCopy(translated);
  const before = makeView(g, { cat: CATALOG, captains: past, blowing: true, codex: [], notices: [], problem: null });
  for (const at of ["rapids", LAST_ISLE]) {
    const entry = before.naming.find((n) => n.at === at)!;
    expect(namesFor(before, entry, translatedPlaces)).not.toEqual(namesFor(before, entry, original));
  }
  const last = before.naming.find((n) => n.at === LAST_ISLE)!;
  const saved = namesFor(before, last, original)[0];
  const named = applyAction(g, { type: "name", at: LAST_ISLE, name: saved }, g.revision, { cat: CATALOG, past, now: 10 });
  const entered = applyAction(named, { type: "enter" }, named.revision, { cat: translated, past, now: 10 });
  expect(entered.revision).toBe(named.revision + 1);
  expect(entered.captain.names).toEqual([...mine, { id: LAST_ISLE, cell: null, name: saved }]);
  const view = makeView(entered, { cat: translated, captains: past, blowing: true, codex: [], notices: [], problem: null });
  expect(view.offmap?.places).toContainEqual(expect.objectContaining({ id: "rapids", name: mine[0].name, by: 1 }));
  expect(chartedOf(past).ends).toEqual([{ n: 1, name: "은하수 끝섬" }]);
  const story = { CREW_TEXT, SHIP_TEXT, story: storyTextKo };
  const originalStory = storyOf(previous, { ...story, cat: CATALOG }, past);
  expect(originalStory.join(" ")).toContain("은하수 끝섬");
  expect(originalStory.join(" ")).toContain(mine[0].name);
  expect(storyOf(previous, { ...story, cat: translated }, past)).toEqual(originalStory);
  expect(view.captain.past[0].name).toBe("물마루");
});
