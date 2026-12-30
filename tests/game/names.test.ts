import { describe, expect, it } from "vitest";
import { applyAction, freshGame } from "../../shared/game/act";
import { koreanPlaceCopy, namesFor } from "../../shared/copy/place";
import { createCopy } from "../../frame/copy";
import { readBundle } from "../../shared/copy/bundle";
import { locales } from "../../server/generated/locales";
import { canName, chartedOf, LAST_ISLE, nameAt, putName, takenNames } from "../../shared/game/names";
import { makeView } from "../../shared/game/view";
import { RULES } from "../../shared/game/rules";
import { actionSchema, savedStateSchema, type Captain, type Cell, type DreamId, type Game, type Named, type Past, type SavedState } from "../../shared/schema";
import { captain, event } from "../helpers/game";
import { atOff, offCatalog as cat, offGame, SPOTS, spot } from "../helpers/off";

const past = (n: number, names: Named[], dream: Past["dream"] = "chart"): Past => ({
  n, name: null, dream, done: { choice: 0 }, since: 0, until: 1, arrivals: 90, start: "p1", tone: 0, look: { ship: "plain", sail: "sail-plain", dye: null, grade: 4 },
  crew: [], heir: null, found: [], best: 0, grown: [], beaten: [], fought: null, names,
});
const at = (id: string, name: string, cell: Cell | null = [1, 2]): Named => ({ id, cell, name });
const isle = (name: string): Named => at(LAST_ISLE, name, null);

describe("물려받은 곳", () => {
  it("이름을 적은 적이 없으면 비어 있다", () => {
    expect(chartedOf([])).toEqual({ places: [], ends: [] });
    expect(chartedOf([past(1, [], "trade"), past(2, [], "fleet")])).toEqual({ places: [], ends: [] });
  });
  it("그 이름을 이어 적으면 처음 지은 선장이, 바꾸면 바꾼 선장이 남는다", () => {
    const one = past(1, [at("echo", "하품 골짜기")]);
    expect(chartedOf([one]).places).toEqual([{ id: "echo", cell: [1, 2], name: "하품 골짜기", by: 1 }]);
    expect(chartedOf([one, past(2, [at("echo", "하품 골짜기")])]).places[0]).toMatchObject({ name: "하품 골짜기", by: 1 });
    expect(chartedOf([one, past(2, [at("echo", "귤껍질 골짜기")])]).places[0]).toMatchObject({ name: "귤껍질 골짜기", by: 2 });
    // 바꿨다가 옛 이름으로 돌아오면 돌려놓은 선장이다
    expect(chartedOf([one, past(2, [at("echo", "귤껍질 골짜기")]), past(3, [at("echo", "하품 골짜기")])]).places[0]).toMatchObject({ by: 3 });
  });
  it("사이에 낀, 이름을 적지 않은 선장은 건너뛴다. 꿈의 종류는 보지 않는다", () => {
    const caps = [past(1, [at("echo", "하품 골짜기")]), past(2, [], "trade"), past(3, [at("echo", "하품 골짜기"), at("shadow", "연필 섬", [5, 5])], "promise")];
    expect(chartedOf(caps).places).toEqual([{ id: "echo", cell: [1, 2], name: "하품 골짜기", by: 1 }, { id: "shadow", cell: [5, 5], name: "연필 섬", by: 3 }]);
  });
  it("마지막 섬은 선장마다 따로 남고 물려받은 곳에는 없다", () => {
    expect(chartedOf([past(1, [isle("샛별 끝섬")]), past(2, []), past(3, [isle("먼길 끝섬")])])).toEqual({ places: [], ends: [{ n: 1, name: "샛별 끝섬" }, { n: 3, name: "먼길 끝섬" }] });
  });
});

describe("그 선장의 눈으로 부르는 이름", () => {
  const caps = [past(1, [at("echo", "하품 골짜기"), isle("샛별 끝섬")]), past(2, [at("echo", "귤껍질 골짜기"), isle("먼길 끝섬")]), past(3, [])];
  it("제가 지은 이름이 먼저고, 없으면 앞선 선장 가운데 가장 나중의 이름이다", () => {
    expect([1, 2, 3, 4].map((n) => nameAt(caps, "echo", n))).toEqual([{ name: "하품 골짜기", by: 1 }, { name: "귤껍질 골짜기", by: 2 }, { name: "귤껍질 골짜기", by: 2 }, { name: "귤껍질 골짜기", by: 2 }]);
  });
  it("뒤의 선장이 지은 이름은 앞 선장에게 보이지 않는다", () => {
    expect(nameAt([past(1, []), past(2, [at("echo", "하품 골짜기")])], "echo", 1)).toBeNull();
    expect(nameAt(caps, "shadow", 3)).toBeNull();
  });
  it("마지막 섬은 제 기록만 본다", () => {
    expect([1, 2, 3].map((n) => nameAt(caps, LAST_ISLE, n))).toEqual([{ name: "샛별 끝섬", by: 1 }, { name: "먼길 끝섬", by: 2 }, null]);
  });
});

const SIX = [...SPOTS, spot("echo", [2, 5]), spot("moonpool", [5, 1])], IDS = SIX.map((d) => d.id);
const c = (names: Named[] = [], over: Partial<Captain> = {}): Captain => captain({ ask: "seen", dream: "chart", names, ...over });
/** 여섯 곳을 모두 찾고 지도 밖의 항구에 있는 넷째 꿈의 선장. */
const found = (names: Named[] = [], over: Partial<Game> = {}, cap: Partial<Captain> = {}): Game => atOff("starnet", { found: IDS, captain: c(names, cap), ...over }, SIX);
const put = (g: Game, id: string, name: string, before: Past[] = []): Game => putName(g, before, id, name, 9);
/** 마지막 항해의 장면. choice가 null이면 아직 고르지 않았다. */
const ending = (choice: number | null, names: Named[] = [], dream: DreamId = "chart"): Game =>
  offGame({ captain: c(names, { dream }), found: IDS, place: { at: "sea", voyage: { from: "starnet", to: "starnet", lengthMs: 100, sailedMs: 60, short: false, fight: null, last: { dream, won: choice !== null, seen: false }, events: [event({ id: "last-chart", atMs: 50, state: choice === null ? "open" : "done", choice, outcome: choice === null ? null : 0 })] } } }, SIX);
const lines = (g: Game) => g.log.filter((e) => e.k === "name");

describe("이름을 적을 수 있나", () => {
  it("넷째 꿈의 선장이 이 바다에서 찾은 지도 밖의 곳에만, 셋까지다", () => {
    const g = found();
    for (const id of IDS) expect(canName(g, id)).toBe(true);
    for (const id of ["f1", "y1", "starnet", "없는 곳", LAST_ISLE]) expect(canName({ ...g, found: [...IDS, "f1", "y1"] }, id), id).toBe(false);
    expect(canName({ ...g, found: ["echo"] }, "rapids")).toBe(false);
    for (const dream of [null, "trade", "promise", "fleet"] as const) expect(canName(found([], {}, { dream }), "echo")).toBe(false);
  });
  it("셋을 채우면 새로 적지는 못하고 적은 것을 고칠 수만 있다. 마지막 섬은 세지 않는다", () => {
    const three = [at("rapids", "하품 여울"), at("echo", "귤껍질 골짜기"), at("shadow", "연필 섬")], g = found(three);
    expect(IDS.filter((id) => canName(g, id)).sort()).toEqual(["echo", "rapids", "shadow"]);
    expect(put(g, "moonpool", "단추 웅덩이")).toBe(g);
    const n = put(g, "echo", "첫눈 골짜기"); expect(n.captain.names.map((x) => [x.id, x.name])).toEqual([["rapids", "하품 여울"], ["echo", "첫눈 골짜기"], ["shadow", "연필 섬"]]);
    expect(canName(found([...three.slice(1), isle("샛별 끝섬")]), "moonpool")).toBe(true);
  });
  it("다른 꿈으로 바꾸면 적지도 고치지도 못하지만 적은 이름은 남는다", () => {
    const g = found([at("echo", "하품 골짜기")], {}, { dream: "trade" });
    expect(put(g, "echo", "첫눈 골짜기")).toBe(g); expect(put(g, "rapids", "첫눈 여울")).toBe(g); expect(g.captain.names).toHaveLength(1);
  });
  it("항해 중이거나 이룬 뒤에도 고칠 수 있다", () => {
    expect(put(ending(null), "echo", "첫눈 골짜기").captain.names).toHaveLength(1);
    expect(put(found([at("echo", "하품 골짜기")], {}, { done: { choice: 0 } }), "echo", "첫눈 골짜기").captain.names[0].name).toBe("첫눈 골짜기");
  });
});

describe("이름 적기", () => {
  it("곳의 칸과 함께 적고 일지에 한 줄 남는다. 고치면 글만 바뀌고 일지는 그대로 한 줄이다", () => {
    const g = found(), one = put(g, "echo", "하품 골짜기"), two = put(one, "echo", "첫눈 골짜기");
    expect(one.captain.names).toEqual([{ id: "echo", cell: [2, 5], name: "하품 골짜기" }]); expect(lines(one)).toEqual([{ k: "name", id: "echo", n: g.arrivals, at: 9 }]);
    expect(two.captain.names).toEqual([{ id: "echo", cell: [2, 5], name: "첫눈 골짜기" }]); expect(lines(two)).toEqual(lines(one));
    expect(put(two, "echo", "첫눈 골짜기")).toBe(two); expect(g.captain.names).toEqual([]);
    const s: SavedState = { version: 5, game: two, codex: [], tales: {}, captains: [], clock: { at: 0, agents: {}, titles: {} }, notices: [] };
    expect(savedStateSchema.parse(JSON.parse(JSON.stringify(s)))).toEqual(s);
  });
  it("다른 곳이 지금 쓰는 이름은 받지 않는다: 이 선장의 것, 물려받은 것, 지난 마지막 섬", () => {
    const before = [past(1, [at("shadow", "연필 섬", [3, 3]), isle("샛별 끝섬")])], g = found([at("echo", "하품 골짜기")]);
    expect([...takenNames(g, before, "rapids")].sort()).toEqual(["샛별 끝섬", "연필 섬", "하품 골짜기"].sort());
    for (const name of ["하품 골짜기", "연필 섬", "샛별 끝섬"]) expect(put(g, "rapids", name, before)).toBe(g);
    expect(put(g, "rapids", "하품 여울", before).captain.names).toHaveLength(2);
  });
  it("같은 곳의 이름과는 견주지 않는다. 물려받은 이름을 그대로 두거나 옛 이름으로 되돌릴 수 있다", () => {
    const before = [past(1, [at("shadow", "연필 섬", [3, 3])])], kept = put(found(), "shadow", "연필 섬", before);
    expect(kept.captain.names).toEqual([{ id: "shadow", cell: [3, 3], name: "연필 섬" }]); expect(lines(kept)).toHaveLength(1);
    const anew = put(kept, "shadow", "단추 섬", before); expect(put(anew, "shadow", "연필 섬", before).captain.names[0].name).toBe("연필 섬");
    // 이 선장이 그곳의 이름을 바꿨으면 옛 이름은 비었다
    expect(takenNames(anew, before, "echo").has("연필 섬")).toBe(false); expect(takenNames(anew, before, "echo").has("단추 섬")).toBe(true);
  });
  it("행동으로 보내면 앞뒤 빈칸과 자모가 풀린 한글을 맞춘 뒤에 견준다. 난수의 차례는 그대로다", () => {
    const g = found([at("echo", "늦잠 섬")]), send = (id: string, name: string) => actionSchema.safeParse({ type: "name", at: id, name });
    const same = send("shadow", ` ${"늦잠 섬".normalize("NFD")} `); if (!same.success) throw new Error("형식"); expect(same.data).toMatchObject({ name: "늦잠 섬" });
    expect(applyAction(g, same.data, g.revision, { cat, now: 9 })).toBe(g);
    const n = applyAction(g, { type: "name", at: "shadow", name: "하품 섬" }, g.revision, { cat, now: 9 });
    expect(n.captain.names.map((x) => x.name)).toEqual(["늦잠 섬", "하품 섬"]); expect([n.rolls, n.revision]).toEqual([g.rolls, g.revision + 1]);
    for (const bad of ["", "   ", "가\n나", "아홉글자는안됩니다"]) expect(send("shadow", bad).success, bad).toBe(false);
    // 지난 선장의 기록도 함께 본다
    expect(applyAction(g, { type: "name", at: "shadow", name: "연필 여울" }, g.revision, { cat, now: 9, past: [past(1, [at("rapids", "연필 여울", [4, 0])])] })).toBe(g);
  });
});

const len = (s: string) => [...s].length;
const copy = koreanPlaceCopy(cat);
function candidatesOf(g: Game, captains: Past[], at: string): string[] {
  const v = makeView(g, { cat, captains, blowing: false, codex: [], notices: [], problem: null });
  return namesFor(v, v.naming.find((e) => e.at === at)!, copy);
}
describe("이름 후보", () => {
  it("앞말마다 하나씩, 그곳의 꼬리말을 붙여 여덟 글자 안으로 정해진 차례로 나온다", () => {
    const g = found();
    for (const id of IDS) {
      const all = candidatesOf(g, [], id), tail = cat.discoveries.find((d) => d.id === id)!.tail!;
      expect([...all].sort()).toEqual(cat.naming.heads.map((h) => `${h} ${tail}`).filter((n) => len(n) <= 8).sort()); expect(candidatesOf(g, [], id)).toEqual(all);
      expect(all).not.toEqual(cat.naming.heads.map((h) => `${h} ${tail}`)); // 섞여 있다
    }
    const heads = (id: string, s = g) => candidatesOf(s, [], id).slice(0, 6).map((n) => n.split(" ")[0]).join();
    expect(new Set(IDS.map((id) => heads(id))).size).toBe(6); expect(heads("echo", { ...g, seed: g.seed + 1 })).not.toBe(heads("echo"));
  });
  it("쓰인 이름은 나오지 않고, 남은 것의 차례는 그대로다", () => {
    const g = found(), all = candidatesOf(g, [], "shadow"), before = [past(1, [at("echo", all[1])])];
    expect(candidatesOf(found([at("rapids", all[0])]), before, "shadow")).toEqual(all.slice(2));
  });
  it("다 쓰였으면 번호를 붙인 이름 하나가 나온다. 그것도 쓰였으면 다음 번호다", () => {
    const all = candidatesOf(found(), [], "shadow"), before = [past(1, all.map((name, i) => at(`옛${i}`, name)))];
    const [one, ...more] = candidatesOf(found(), before, "shadow"); expect(more).toEqual([]); expect(one).toBe("섬 2");
    expect(candidatesOf(found([at("echo", "섬 2")]), before, "shadow")).toEqual(["섬 3"]);
    expect(put(found(), "shadow", one, before).captain.names).toHaveLength(1); expect(len(one)).toBeLessThanOrEqual(8);
  });
  it("후보는 모두 실제로 적힌다", () => { const g = found(); for (const id of IDS) for (const n of candidatesOf(g, [], id)) { const a = actionSchema.parse({ type: "name", at: id, name: n }); expect(applyAction(g, a, g.revision, { cat, now: 9 })).not.toBe(g); } });
  it("일본어 후보가 소진되면 이미 쓰인 번호를 건너뛰고 여덟 글자 안에서 저장한다", () => {
    const copy = createCopy(readBundle(locales.ja, "ja"));
    const place = "shadow";
    const { candidates, suffix } = copy.placeGroups.find(({ id }) => id === place)!;
    const blocked = [...candidates.map(({ name }) => name), `${suffix}2`, `${suffix}4`];
    // 마지막 섬에 이미 쓴 이름도 새 섬 후보에서 빠져야 한다.
    const captains = blocked.map((name, i) => past(i + 1, [isle(name)]));
    const before = found([], {}, { n: captains.length + 1 });
    const view = makeView(before, { cat, captains, blowing: false, codex: [], notices: [], problem: null });
    const entry = view.naming.find(({ at }) => at === place)!;
    const [name, ...rest] = namesFor(view, entry, copy);
    expect(rest).toEqual([]);
    expect(name).toBe(`${suffix}3`);
    expect(len(name)).toBeLessThanOrEqual(8);
    const action = actionSchema.parse({ type: "name", at: place, name });
    const game = applyAction(before, action, before.revision, { cat, past: captains, now: 9 });
    const saved = savedStateSchema.parse({ version: 5, game, captains, codex: [], tales: {}, clock: { at: 0, agents: {}, titles: {} }, notices: [] });
    expect(saved.game.captain.names).toEqual([at(place, name, [3, 3])]);
    expect(saved.captains).toEqual(captains);
  });
});

describe("마지막 섬", () => {
  it("장면에서 하나를 고른 뒤에 짓고, 입항한 뒤에도 고친다. 고르기 전과 다른 꿈에서는 안 된다", () => {
    expect(canName(ending(null), LAST_ISLE)).toBe(false); expect(canName(ending(1), LAST_ISLE)).toBe(true); expect(canName(ending(1, [], "trade"), LAST_ISLE)).toBe(false);
    const n = put(ending(1), LAST_ISLE, "웃음 끝섬"); expect(n.captain.names).toEqual([{ id: LAST_ISLE, cell: null, name: "웃음 끝섬" }]); expect(lines(n)).toMatchObject([{ id: LAST_ISLE }]);
    const home = found([isle("웃음 끝섬")], {}, { done: { choice: 1 } }); expect(put(home, LAST_ISLE, "단짝 끝섬").captain.names[0].name).toBe("단짝 끝섬");
    expect(put(ending(1), LAST_ISLE, "샛별 끝섬", [past(1, [isle("샛별 끝섬")])]).captain.names).toEqual([]);
    // 이름 셋을 다 적었어도 마지막 섬은 짓는다
    expect(canName(ending(0, [at("rapids", "가"), at("echo", "나"), at("shadow", "다")]), LAST_ISLE)).toBe(true);
  });
  it("후보는 고른 것마다 다르고, 항해 중과 입항한 뒤의 차례가 같다", () => {
    const seen = [0, 1, 2].map((k) => candidatesOf(ending(k), [], LAST_ISLE));
    seen.forEach((all, k) => {
      expect([...all].sort()).toEqual(cat.naming.last[k].map((h) => `${h} ${cat.naming.lastTail}`).filter((n) => len(n) <= 8).sort());
      expect(candidatesOf(found([isle("아무개 섬")], {}, { done: { choice: k } }), [], LAST_ISLE)).toEqual(all);
    });
    const before = [past(1, seen[0].map(isle))]; expect(candidatesOf(ending(0), before, LAST_ISLE)).toEqual(["끝섬 2"]);
  });
});

it("새 게임은 지난 선장이 이름을 적은 곳을 같은 칸에 둔다", () => {
  const g = freshGame(5, [], { cat, now: 0, past: [past(1, [at("echo", "하품 골짜기", [7, 0]), at("shadow", "연필 섬", [0, 3]), isle("샛별 끝섬")])] });
  const off = g.sea.discoveries.filter((d) => d.region === "off"); expect(off.slice(0, 2)).toEqual([{ id: "echo", region: "off", cell: [7, 0] }, { id: "shadow", region: "off", cell: [0, 3] }]);
  expect(off).toHaveLength(2 + RULES.offFresh[2]);
});
