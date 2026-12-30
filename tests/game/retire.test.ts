import { describe, expect, it } from "vitest";
import { CATALOG as cat } from "../../shared/content/index";
import { CREW_TEXT } from "../../shared/content/crew";
import { SHIP_TEXT } from "../../shared/content/things";
import { storyTextKo } from "../../shared/copy/story-ko";
import { applyAction, freshGame } from "../../shared/game/act";
import { dreamSteps } from "../../shared/game/captain";
import { treatCost, tripOf } from "../../shared/game/crew";
import { canRetire, pastOf, succeed, type RetireAsk } from "../../shared/game/retire";
import { chartedOf } from "../../shared/game/names";
import { rng } from "../../shared/game/rng";
import { CREW, FOES, RULES, TRIPS } from "../../shared/game/rules";
import { storyChoices, storyOf } from "../../shared/game/story";
import { taleAt } from "../../shared/game/tale";
import { pastSchema, savedStateSchema, type Action, type CrewId, type FoeId, type Game, type Past, type SavedState } from "../../shared/schema";
import { atFar } from "../helpers/far";
import { atSea, captain, game, mate } from "../helpers/game";

const NOW = 9_000_000, SEED = 77, IDS = Object.keys(CREW) as CrewId[];
/** 꿈을 이루고 먼 바다의 항구에 있는 선장. */
const old = (over: Partial<Game> = {}): Game => atFar("z1", {
  revision: 412, rolls: 390, money: 41_200, arrivals: 83, ship: "swift", supply: 7, goods: { salt: 4 }, tailwindMs: 600_000, rep: { blue: 80, lamp: 3, red: -50 },
  parts: { ...game().parts, sail: "sail-big", owned: ["sail-plain", "hold-plain", "plate-plain", "gun-plain", "sail-big"] }, dyes: { on: "p2", owned: ["p2"] },
  crew: [mate("star", { sailed: 30, tale: 4 }), mate("scope", { sailed: 11, tale: 3, mood: 1 }), mate("gull", { sailed: 12, tale: 2, aboard: false })],
  invested: { p1: 3, q1: 2, z2: 3 }, found: ["f1", "x2", "y3"], beaten: ["raider", "red"], bonds: { p1: 9 }, clues: { y1: 2 }, tried: [[2, 2]], helpers: ["a"], met: ["f-red"],
  jobs: [{ id: "j", text: "c-candle", kind: "carry", foe: null, from: "q1", to: "q2", good: null, count: 0, cells: 1, pay: 50, gift: null }],
  captain: captain({ n: 1, name: "보라", ask: "seen", dream: "trade", changed: true, done: { choice: 1, seen: true }, best: 52_000, since: 1_000, fought: true, kin: ["blue"] }), ...over,
});
const saved = (g: Game = old(), over: Partial<SavedState> = {}): SavedState => ({
  version: 5, game: g, codex: ["f1", "salt-cave", "x2", "y3"], tales: { star: 4, scope: 3, gull: 2 }, captains: [],
  clock: { at: 5, agents: { a: { turnId: "t", workspaceId: "w", child: false, workedMs: 3, pending: ["q"] } }, titles: { a: "일" } }, notices: [{ agentId: "a", at: 4 }], ...over,
});
const ask = (over: Partial<RetireAsk> = {}): RetireAsk => ({ type: "retire", captain: 1, heir: "star", name: "하늘", ...over });
const next = (s = saved(), a = ask()): SavedState => succeed(s, a, { seed: SEED, cat, now: NOW });

describe("은퇴할 수 있나", () => {
  it("꿈을 이루고 정박 중이면 된다. 혼자 가도 된다", () => {
    expect(canRetire(old(), ask(), 412)).toBe(true);
    expect(canRetire(old(), ask({ heir: null }), 412)).toBe(true);
  });
  it("번호가 다르거나, 바다거나, 이루지 않았거나, 데려갈 사람이 내렸거나 태운 적이 없으면 안 된다", () => {
    expect(canRetire(old(), ask(), 411)).toBe(false);
    expect(canRetire(old({ captain: captain({ done: { choice: 1 } }) }), ask(), 412)).toBe(false);
    expect(canRetire(old(), ask({ captain: 2 }), 412)).toBe(false);
    expect(canRetire(atSea({}, { ...old(), place: atSea().place }), ask(), 412)).toBe(false);
    expect(canRetire(old({ captain: captain({ dream: "trade", ask: "seen" }) }), ask(), 412)).toBe(false);
    expect(canRetire(old(), ask({ heir: "gull" }), 412)).toBe(false);
    expect(canRetire(old(), ask({ heir: "coin" }), 412)).toBe(false);
  });
  it("행동으로 보내면 아무 일도 없다. 은퇴는 엔진만 한다", () => {
    const g = old();
    expect(applyAction(g, ask(), g.revision, { cat, now: NOW })).toBe(g);
  });
});

describe("다음 선장", () => {
  it("도감, 들은 사연, 시계와 알림은 이어진다", () => {
    const s = saved(), n = next(s);
    for (const k of ["codex", "tales", "clock", "notices"] as const) expect(n[k], k).toEqual(s[k]);
    expect(savedStateSchema.parse(n)).toEqual(n);
  });
  it("바다, 배, 돈, 짐, 평판, 투자, 단골, 의뢰, 단서, 순풍은 새로 시작한다. 첫 선장의 첫날과 같다", () => {
    const n = next(), first = freshGame(SEED, saved().codex, { cat, now: NOW });
    const { crew, captain: c, revision, ...rest } = n.game, { crew: _c, captain: _k, revision: _r, ...want } = first;
    expect(rest).toEqual(want); expect(rest.rolls).toBe(1); expect(n.game.offers[n.game.sea.ports[0].id].length).toBeGreaterThan(0);
    expect(rest).toMatchObject({ grade: 1, money: RULES.start.money, goods: {}, jobs: [], tailwindMs: 0, rep: { blue: 0, lamp: 0, red: 0 }, invested: {}, clues: {}, tried: [], found: [], beaten: [], log: [], arrivals: 0 });
    expect(rest).not.toHaveProperty("bonds");
    expect(revision).toBe(413); expect(crew).toHaveLength(1);
    expect(c).toEqual(captain({ n: 2, name: "하늘" }));
  });
  it("데려간 사람은 사기가 가득하고, 함께한 항해는 0이고, 들은 사연은 이어진다. 혼자면 아무도 없다", () => {
    expect(next().game.crew).toEqual([{ id: "star", aboard: true, mood: 5, sailed: 0, tale: 4 }]);
    expect(next(saved(), ask({ heir: "scope" })).game.crew).toEqual([{ id: "scope", aboard: true, mood: 5, sailed: 0, tale: 3 }]);
    expect(next(saved(), ask({ heir: null })).game.crew).toEqual([]);
  });
  it("도감에 없는 곳부터 숨는다", () => {
    const near = cat.discoveries.filter((d) => d.region === undefined).map((d) => d.id), known = near.slice(0, 4);
    const ids = next(saved(old(), { codex: known })).game.sea.discoveries.filter((d) => d.region === "near").map((d) => d.id);
    expect(ids.sort()).toEqual(near.slice(4).sort());
  });
  it("지난 선장은 뒤에 붙는다", () => {
    const two = next(), g: Game = { ...two.game, captain: { ...two.game.captain, dream: "promise", ask: "seen", done: { choice: 0 } } };
    const three = succeed({ ...two, game: g }, ask({ captain: 2, name: "바람", heir: null }), { seed: 5, cat, now: NOW + 1 });
    expect(three.captains.map((p) => [p.n, p.name, p.dream, p.heir])).toEqual([[1, "보라", "trade", "star"], [2, "하늘", "promise", null]]);
    expect(three.game.captain.n).toBe(3);
  });
  it("같은 꿈을 다시 골라도 두 걸음이 비어 있다. 약속의 첫 걸음에는 함께 온 한 사람만 센다", () => {
    const g = next().game;
    expect(dreamSteps(g, "trade").map((s) => s.n)).toEqual([RULES.start.money, 0]);
    expect(dreamSteps(g, "fleet").map((s) => s.n)).toEqual([0, 0]);
    expect(dreamSteps(g, "promise").map((s) => s.n)).toEqual([1, 0]);
  });
  it("작은 배에서도 재주와 한턱이 되고, 사연은 큰 배부터다", () => {
    const n = next().game;
    expect(n.grade).toBe(1); expect(tripOf(n, "speed")).toBe(TRIPS.speed[2]); // 네 토막을 다 들은 사람
    expect(tripOf(next(saved(), ask({ heir: "scope" })).game, "bounty")).toBe(TRIPS.bounty[1]);
    expect(treatCost(n)).toBeNull(); expect(treatCost({ ...n, crew: [{ ...n.crew[0], mood: 4 }] })).toBe(RULES.crew.treat);
    const long = { ...n, crew: [mate("ledger", { sailed: 40, tale: 0 })] };
    expect(taleAt(long)).toBeNull(); expect(taleAt({ ...long, grade: 2 })).toEqual({ crew: "ledger", part: 0 });
  });
  it("데려가지 않은 사람을 다시 태우면 들은 토막에서 이어지고, 첫 토막의 돈을 또 받지 않는다", () => {
    const tales = { scope: 3, gull: 2 }, act = (g: Game, a: Action) => applyAction(g, a, g.revision, { cat, now: 1, tales });
    const g = atFar("p2", { captain: captain({ n: 2 }), crew: [] }), hired = act(g, { type: "hire", crew: "scope" });
    expect(hired.crew).toEqual([{ id: "scope", aboard: true, mood: RULES.crew.start, sailed: 0, tale: 3 }]);
    expect(g.money - hired.money).toBe(RULES.crew.fee.near);
    const ripe = { ...hired, crew: [{ ...hired.crew[0], sailed: 99 }] };
    expect(taleAt(ripe)).toBeNull(); // 넷째는 먼 바다에서만
    expect(taleAt({ ...ripe, place: { at: "port", port: "z1", bought: {}, errandTaken: false } })).toEqual({ crew: "scope", part: 3 });
    expect(act(atFar("p1", { crew: [] }), { type: "hire", crew: "star" }).crew[0].tale).toBe(0);
  });
});

describe("이름 물려주기", () => {
  type Names = Game["captain"]["names"];
  /** 지금 선장이 이 이름들을 적고 이 꿈을 이뤄 은퇴한다. */
  const pass = (s: SavedState, names: Names, dream: "chart" | "trade", seed: number): SavedState =>
    succeed({ ...s, game: { ...s.game, captain: { ...s.game.captain, ask: "seen", dream, done: { choice: 0, seen: true }, names } } }, ask({ captain: s.game.captain.n, heir: null }), { seed, cat, now: NOW });
  const spots = (s: SavedState) => s.game.sea.discoveries.filter((d) => d.region === "off"), here = (s: SavedState, i: number) => spots(s)[i];
  it("앞 선장이 적은 곳은 다음 선장의 바다에서 같은 칸에 있고, 다른 꿈의 선장을 지나도 남는다", () => {
    const one: Names = [{ id: "echo", cell: [7, 0], name: "하품 골짜기" }, { id: "last", cell: null, name: "샛별 끝섬" }];
    const two = pass(saved(), one, "chart", 11), three = pass(two, [], "trade", 12);
    for (const s of [two, three]) { expect(here(s, 0)).toEqual({ id: "echo", region: "off", cell: [7, 0] }); expect(spots(s)).toHaveLength(4); expect(s.game.found).toEqual([]); expect(s.game.captain.names).toEqual([]); expect(savedStateSchema.parse(s)).toEqual(s); }
    expect(three.captains.map((p) => p.names)).toEqual([one, []]); expect(chartedOf(three.captains)).toEqual({ places: [{ id: "echo", cell: [7, 0], name: "하품 골짜기", by: 1 }], ends: [{ n: 1, name: "샛별 끝섬" }] });
  });
  it("이어 적으면 처음 지은 선장이, 새로 지으면 그 선장이 남는다. 앞의 기록은 바뀌지 않는다", () => {
    const first: Names = [{ id: "echo", cell: [7, 0], name: "하품 골짜기" }], two = pass(saved(), first, "chart", 11);
    const same = pass(two, first, "chart", 12), anew = pass(two, [{ id: "echo", cell: [7, 0], name: "첫눈 골짜기" }], "chart", 12);
    expect(chartedOf(same.captains).places[0]).toMatchObject({ name: "하품 골짜기", by: 1 }); expect(chartedOf(anew.captains).places[0]).toMatchObject({ name: "첫눈 골짜기", by: 2 });
    expect(anew.captains[0].names).toEqual(first);
  });
  it("이름을 짓고 꿈을 바꿔 은퇴해도 이름은 남고, 여섯 곳을 다 물려받으면 이름 없는 곳이 없다", () => {
    const trade = pass(saved(), [{ id: "echo", cell: [7, 0], name: "하품 골짜기" }], "trade", 11); expect(here(trade, 0).id).toBe("echo");
    let s = saved();
    for (let k = 0; k < 6; k++) { const left = spots(s).filter((d) => !chartedOf(s.captains).places.some((x) => x.id === d.id)); s = pass(s, (left.length > 0 ? left : freshGame(3, [], { cat, now: 1, past: s.captains }).sea.discoveries.filter((d) => d.region === "off")).slice(0, 1).map((d) => ({ id: d.id, cell: d.cell, name: `이름 ${k}` })), "chart", 20 + k); }
    expect(chartedOf(s.captains).places).toHaveLength(6); expect(spots(s).map((d) => d.cell)).toEqual(chartedOf(s.captains).places.map((x) => x.cell));
  });
});

describe("지난 선장의 기록", () => {
  it("이야기에 쓸 것만 담는다. 씨앗은 없다", () => {
    const p = pastOf(old(), "star", NOW);
    expect(p).toEqual({
      n: 1, name: "보라", dream: "trade", done: { choice: 1, seen: true }, since: 1_000, until: NOW, arrivals: 83, start: "p1", tone: Math.floor(rng(7 ^ 0x5e11)() * 1000),
      look: { ship: "swift", sail: "sail-big", dye: "p2", grade: 3 },
      crew: [{ id: "star", sailed: 30, tale: 4 }, { id: "scope", sailed: 11, tale: 3 }, { id: "gull", sailed: 12, tale: 2 }],
      heir: "star", found: ["f1", "x2", "y3"], best: 52_000, grown: ["p1", "z2"], beaten: ["raider", "red"], fought: true, names: [],
    });
    expect(pastSchema.parse(p)).toEqual(p);
  });
  it("이름 넷을 적어도 가장 길 때 1.75KB가 안 된다", () => {
    const real = freshGame(3, [], { cat, now: 1 }), ports = real.sea.ports.map((p) => p.id);
    const p = pastOf(old({
      sea: real.sea, found: real.sea.discoveries.map((d) => d.id), beaten: Object.keys(FOES) as FoeId[], invested: Object.fromEntries(ports.slice(0, 6).map((id) => [id, 3 as const])), arrivals: 1_234,
      crew: IDS.map((id) => mate(id, { sailed: 123, tale: 4 })), captain: captain({ n: 12, name: "👨‍👩‍👧‍👦".repeat(4) + "🐳".repeat(4), dream: "promise", ask: "seen", done: { choice: 2, seen: true }, best: 1_234_567, since: 1_766_800_000_000, fought: true, names: ["sandbar", "paperbay", "moonpool", "last"].map((id) => ({ id, cell: id === "last" ? null : [7, 5], name: "👨‍👩‍👧‍👦".repeat(4) + "🐳".repeat(4) })) }),
    }), "ledger", 1_766_800_000_000);
    expect(p.found).toHaveLength(20); expect(p.beaten).toHaveLength(11);
    expect(Buffer.byteLength(JSON.stringify(p))).toBeLessThan(1_792);
  });
});

describe("이야기", () => {
  const day = 86_400_000;
  const base: Past = {
    n: 2, name: null, dream: "trade", done: { choice: 0 }, since: null, until: 2 * day, arrivals: 83, start: "salt", tone: 0,
    look: { ship: "plain", sail: "sail-plain", dye: null, grade: 1 }, crew: [], heir: null, found: [], best: 0, grown: [], beaten: [], fought: null, names: [],
  };
  const named = (id: string, name: string): Past["names"][number] => ({ id, name, cell: id === "last" ? null : [7, 0] });
  const long: Past = {
    ...base, since: 0, look: { ...base.look, ship: "swift", dye: "glass", grade: 4 },
    crew: [{ id: "scope", sailed: 10, tale: 0 }, { id: "star", sailed: 10, tale: 4 }],
    found: ["echo", "salt-cave"], best: 1_234_567, grown: ["salt", "glass", "tea"], fought: true,
    names: [named("echo", "늦잠 여울"), named("other", "Blue Bay")],
  };
  // 번호와 문구는 분리 전 보관 사본에서 읽은 값이다.
  const copy = { cat, CREW_TEXT, SHIP_TEXT, story: storyTextKo };
  type Line = readonly [tone: number, slot: number, choice: number, text: string];
  const linesOf = (p: Past, lines: readonly Line[], past: readonly Past[] = []) => {
    for (const [tone, slot, index, text] of lines) {
      const record = { ...p, tone };
      expect(storyChoices(record)[slot], `tone ${tone}, 자리 ${slot}`).toBe(index);
      expect(storyOf(record, copy, past)[slot]).toBe(text);
    }
  };

  it("모르는 시점과 전투를 말하지 않고 같은 번호의 여덟 줄을 보여 준다", () => {
    expect(storyChoices(base)).toEqual([0, 1, 0, 0, 0, 0, 1, 0]);
    expect(storyOf(base, copy)).toEqual([
      "소금섬에서 낡은 돛단배 한 척으로 시작했습니다. 그때는 여기까지 올 줄 아무도 몰랐죠.",
      "마지막까지 탄 배는 두돛배예요. 긁힌 자국마다 어디서 생겼는지 다 기억합니다.",
      "선원 자리는 자주 비어 있었습니다. 그래도 갑판장 하나는 끝까지 곁에 있었죠.",
      "아직 해도에 못 그린 곳이 많습니다. 다음 사람 몫으로 남겨 둔 셈이죠.",
      "궂은 날도 제법 겪었지만 배는 늘 무사히 항구로 돌아왔습니다. 그거면 됐죠.",
      "돈은 들어온 만큼 나갔습니다. 그래도 밥 굶은 날은 없었어요.",
      "바다 위에 큰 장날을 열고 잔칫상부터 차렸습니다. 끝없이 이어진 상 얘기가 아직도 주점마다 돌아요.",
      "83번의 항해를 마치고 키를 넘깁니다. 바다는 그대로니 언제든 놀러 오세요.",
    ]);
    linesOf({ ...base, since: 1 }, [[2, 0, 1, "첫 닻을 올린 곳은 소금섬이었어요. 배는 삐걱거렸지만 바람 하나는 좋았습니다."]]);
    linesOf(base, [[1, 1, 0, "돛단배는 어느새 어엿한 두돛배가 됐습니다. 갑판 닦는 일만 세 배로 늘었어요."]]);
  });

  it("이틀 경계, 배와 돛, 동률인 선원, 발견과 최고 금액을 보존한다", () => {
    expect(storyChoices({ ...long, tone: 2 })).toEqual([2, 3, 3, 1, 2, 2, 1, 0]);
    linesOf(long, [
      [2, 0, 2, "소금섬에서 돛단배로 떠난 지 2일, 참 멀리도 왔습니다. 닻 올리며 들뜨던 마음이 아직 생생해요."],
      [6, 0, 3, "지난 선장 이야기를 들으며 소금섬에서 다시 돛단배를 띄웠어요. 어느새 2일이 훌쩍 흘렀습니다."],
      [3, 1, 2, "유리만 물감으로 물들인 돛은 멀리서도 눈에 띄었죠. 아이들이 부두에서 먼저 알아보고 손을 흔들었습니다."],
      [0, 1, 3, "뱃머리에 별등을 단 배로 지도 밖까지 다녀왔습니다. 돌아올 때마다 부두에서 별이 들어오는 줄 알더군요."],
      [5, 1, 4, "쾌속선을 골라 타고 물 위를 미끄러지듯 다녔어요. 바람에 제 모자만 몇 개나 날아갔는지 모릅니다."],
      [8, 2, 1, "가장 오래 함께한 사람은 매눈이었어요. 눈빛만 봐도 국이 짠지 싱거운지 알 정도였습니다."],
      [1, 2, 3, "매눈과 잔별이 있어 갑판이 조용할 날이 없었습니다. 조용하면 오히려 걱정이 됐죠."],
      [0, 2, 4, "잔별은 묵혀 둔 사연을 끝까지 들려줬어요. 그날 밤은 다들 등불 곁에서 한참을 깨어 있었습니다."],
      [2, 3, 1, "늦잠 여울을 처음 찾은 날이 아직도 생생해요. 다들 난간에 매달려 입을 못 다물었습니다."],
      [3, 3, 2, "해도 빈칸에 2곳을 새로 채워 넣었어요. 맨 마지막에 적은 이름이 어느 섬이었죠."],
      [0, 3, 4, "아무것도 없던 자리에 늦잠 여울이라고 적었습니다. 이제 그 바다를 지나는 배는 다들 그렇게 부르겠죠."],
      [5, 3, 5, "지도 밖에 이름을 2개 지어 줬어요. Blue Bay는 밤새 고민해서 붙인 이름입니다."],
      [0, 4, 2, "싸움은 영 우리 체질이 아니었습니다. 대신 배 고치는 솜씨가 몰라보게 늘었죠."],
      [3, 5, 1, "한때는 1,234,567골드를 한 손에 쥐었어요. 무거워서 두 손으로 다시 들었습니다."],
      [1, 5, 2, "소금섬은 우리가 끝까지 키운 항구예요. 갈 때마다 부두가 한 뼘씩 길어져 있었죠."],
      [0, 5, 3, "끝까지 키운 항구만 3곳입니다. 이제 어딜 가도 밥값은 안 받겠다고 해요."],
      [3, 7, 3, "항해 83번을 마치고 선원들과 부두에서 헤어졌어요. 다들 등을 돌리고서야 눈물을 훔치더군요."],
    ]);
    linesOf({ ...base, look: { ...base.look, ship: "trade" } }, [[2, 1, 5, "배가 불룩한 상선을 타고 다녔습니다. 짐을 가득 실은 날엔 갈매기 앉을 자리도 없었죠."]]);
    linesOf({ ...base, look: { ...base.look, ship: "war" } }, [[2, 1, 6, "뱃전이 두툼한 싸움배를 몰았어요. 겉은 무서워도 빨래는 늘 뱃머리에 널었습니다."]]);
    linesOf({ ...base, found: Array.from({ length: 10 }, (_, i) => `f${i}`), beaten: ["raider"] }, [
      [0, 3, 3, "찾은 곳이 10곳이나 돼서 해도에 더 적을 자리가 없었어요. 결국 뒷장까지 빌려 썼습니다."],
      [0, 4, 3, "시비 거는 배를 몇 번 혼내 줬더니 소문이 났어요. 나중엔 멀리서 먼저 비켜 가더군요."],
    ]);
    linesOf({ ...base, beaten: ["red"] }, [[0, 4, 4, "그 시끄럽던 붉은 돛도 꺾어 봤습니다. 호통 소리만큼은 끝내 못 이겼지만요."]]);
  });

  it("원래 이름을 알 수 없는 항구·배·선원·섬은 대체 표현과 조사를 쓴다", () => {
    // 더는 현재 목록에서 찾을 수 없는 옛 ID를 직접 넘긴다.
    const unknown = { ...base, start: "missing", look: { ...base.look, ship: "missing" },
      crew: [{ id: "missing", sailed: 1, tale: 0 }], found: ["missing"], heir: "missing" } as unknown as Past;
    linesOf(unknown, [
      [2, 0, 1, "첫 닻을 올린 곳은 어느 항구였어요. 배는 삐걱거렸지만 바람 하나는 좋았습니다."],
      [0, 1, 1, "마지막까지 탄 배는 어느 배예요. 긁힌 자국마다 어디서 생겼는지 다 기억합니다."],
      [0, 2, 1, "가장 오래 함께한 사람은 어느 선원이었어요. 눈빛만 봐도 국이 짠지 싱거운지 알 정도였습니다."],
      [0, 3, 1, "어느 섬을 처음 찾은 날이 아직도 생생해요. 다들 난간에 매달려 입을 못 다물었습니다."],
      [3, 7, 2, "어느 선원은 다음 선장을 따라나섰습니다. 항해 83번의 이야기도 함께 실어 보냈어요."],
    ]);
  });

  it("뒤 선장이 바꾼 이름은 이름을 지은 선장이나 물려받은 선장의 이야기로 거슬러 가지 않는다", () => {
    const first: Past = { ...base, n: 1, found: ["echo"], names: [named("echo", "늦잠 여울")] };
    const history = [first, { ...base, n: 3, names: [named("echo", "Blue Bay")] }];
    const inherited: Past = { ...base, crew: IDS.map((id) => ({ id, sailed: 10, tale: 0 })), found: ["echo"], heir: "scope" };
    linesOf(first, [[2, 3, 1, "늦잠 여울을 처음 찾은 날이 아직도 생생해요. 다들 난간에 매달려 입을 못 다물었습니다."]], history);
    linesOf(inherited, [
      [0, 2, 2, "여덟 선원이 모두 이 배를 거쳐 갔습니다. 주점마다 우리 자리가 하나씩 있었어요."],
      [0, 3, 1, "늦잠 여울을 처음 찾은 날이 아직도 생생해요. 다들 난간에 매달려 입을 못 다물었습니다."],
      [3, 7, 2, "매눈은 다음 선장을 따라나섰습니다. 항해 83번의 이야기도 함께 실어 보냈어요."],
    ], history);
  });

  it("맺는말은 함께 고르는 후보와 조건이 겹쳐도 한 번만 센다", () => {
    const closes = (p: Past) => Array.from({ length: 9 }, (_, tone) => storyChoices({ ...p, tone })[7]);
    expect(closes(base)).toEqual([0, 0, 0, 1, 0, 1, 0, 0, 1]);
    const withName = { ...base, names: [named("last", "샛별 끝섬")] };
    expect(closes(withName)).toEqual([0, 0, 0, 4, 0, 1, 1, 0, 4]);
    expect(closes({ ...base, heir: "scope" })).toEqual([0, 0, 0, 2, 0, 2, 1, 0, 4]);
    linesOf(withName, [
      [5, 7, 1, "항해 83번, 일지는 여기서 덮습니다. 다음 장은 새 선장님이 써 주시겠죠."],
      [3, 7, 4, "항해 83번을 마치고 지도를 다음 선장에게 넘깁니다. 우리가 적은 이름은 그대로 두었어요."],
    ]);
  });

  it("네 꿈의 결말, 전투 지휘, 마지막 섬의 이름과 기호를 보존한다", () => {
    linesOf({ ...base, fought: false }, [[0, 4, 1, "포는 한 번도 쏘지 않았어요. 덕분에 포구에 제비가 둥지를 틀었습니다."]]);
    linesOf({ ...base, done: { choice: 1 } }, [[0, 6, 2, "큰 장날이 선 바다 위에 세 바다의 물건을 한가득 펼쳤어요. 해 질 때까지 흥정 소리가 끊이지 않았습니다."]]);
    linesOf({ ...base, done: { choice: 2 } }, [[0, 6, 3, "바다 위 큰 장날은 풍악 소리로 열었습니다. 갑판마다 춤판이 벌어져 배가 죄다 들썩였어요."]]);
    linesOf({ ...base, dream: "promise" }, [[0, 6, 4, "약속한 바닷가에서 여덟이 다시 만났습니다. 불가에 둘러앉아 밤새 지난 항해를 이야기했어요."]]);
    linesOf({ ...base, dream: "promise", done: { choice: 1 } }, [[0, 6, 5, "약속한 바닷가에 여덟이 모여 저마다 하나씩 넣어 국을 끓였습니다. 이상한 맛이었는데도 솥 바닥까지 비웠죠."]]);
    linesOf({ ...base, dream: "promise", done: { choice: 2 } }, [[0, 6, 6, "여덟과 다시 만난 바닷가에서 신발을 벗고 나란히 걸었습니다. 뒤돌아보니 모래밭에 발자국이 아홉 줄로 남았어요."]]);
    linesOf({ ...base, dream: "fleet", done: { choice: 0, turns: 5 } }, [
      [0, 4, 5, "여우, 갈고리, 북소리 선장을 하나씩 꺾었습니다. 수배서를 떼는 손맛이 제법이었어요."],
      [0, 6, 7, "붉은 기함과 맞붙어 5수 만에 돛을 내리게 했습니다. 선장님이 끝까지 직접 지휘한 싸움이었죠."],
    ]);
    linesOf({ ...base, dream: "fleet", done: { choice: 0, turns: 5, mate: true } }, [[0, 6, 8, "부선장에게 지휘를 맡겨 5수 만에 붉은 기함을 꺾었어요. 선장님은 뱃머리에서 팔짱만 끼고 계셨습니다."]]);
    const chart: Past = { ...base, dream: "chart", names: [named("last", "샛별 끝섬")] };
    linesOf(chart, [[0, 6, 9, "지도의 끝에서 다 같이 누워 하늘을 올려다봤어요. 그 섬 이름은 샛별 끝섬입니다."]]);
    linesOf({ ...chart, done: { choice: 1 } }, [[0, 6, 10, "지도의 끝에서 모닥불을 피우고 둘러앉았습니다. 서로의 얼굴을 보며 샛별 끝섬이라고 이름을 지었어요."]]);
    linesOf({ ...chart, done: { choice: 2 }, names: [named("last", "Blue Bay")] }, [[0, 6, 11, "지도의 끝에서 지나온 뱃길을 하나하나 되짚었어요. 그 섬은 Blue Bay라는 이름으로 남았습니다."]]);
    linesOf({ ...chart, done: { choice: 2 }, names: [named("last", "{n}$&<b>")] }, [[0, 6, 11, "지도의 끝에서 지나온 뱃길을 하나하나 되짚었어요. 그 섬은 {n}$&<b>라는 이름으로 남았습니다."]]);
    linesOf({ ...chart, done: { choice: 1 }, names: [] }, [[0, 6, 0, "오래 품은 꿈을 끝내 이뤘습니다. 그날따라 바람이 유난히 순했어요."]]);
  });
});
