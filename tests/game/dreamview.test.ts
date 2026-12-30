import { describe, expect, it } from "vitest";
import { applyAction } from "../../shared/game/act";
import { departHints, goalOf, type Hint } from "../../shared/game/hints";
import { lastOf } from "../../shared/game/last";
import { pastOf } from "../../shared/game/retire";
import { RULES } from "../../shared/game/rules";
import { addWork } from "../../shared/game/voyage";
import { makeView, packsFor } from "../../shared/game/view";
import { pastSchema, viewSchema, type Captain, type CrewId, type DreamId, type Game, type Job, type View } from "../../shared/schema";
import { DREAM_EVENTS } from "../../shared/content/dreams";
import { atFar, farCatalog } from "../helpers/far";
import { MIN, captain, game, mate } from "../helpers/game";

const cat = { ...farCatalog, events: [...farCatalog.events, ...DREAM_EVENTS] };
const NOW = 5_000_000, NEED = RULES.dream.sailed;
const view = (g: Game, over: Partial<Parameters<typeof makeView>[1]> = {}): View => {
  const v = makeView(g, { cat, blowing: false, codex: [], notices: [], problem: null, now: NOW, ...over });
  expect(viewSchema.parse(v)).toEqual(v);
  return v;
};
const c = (dream: DreamId | null, over: Partial<Captain> = {}): Captain => captain({ ask: "seen", dream, ...over });
const memo = (...ports: string[]): Game["memo"] => Object.fromEntries(ports.map((p) => [p, { n: 1, sell: {} }]));
const hunt = (foe: Job["foe"], to = "z2"): Job => ({ id: "h", text: "h-twin", kind: "hunt", foe, from: "z1", to, good: null, count: 0, cells: 0, pay: 900, gift: null });
const of = (g: Game) => view(g).captain;
const kinds = (g: Game, to: string): Hint["k"][] => departHints(view(g), to).map((h) => h.k);
const dreamHint = (g: Game, to: string): Hint | undefined => departHints(view(g), to).find((h) => h.k === "grow" || h.k === "mate" || h.k === "wanted" || h.k === "red");

describe("선장 칸", () => {
  it("꿈이 없으면 비어 있다", () => {
    expect(of(game())).toEqual({ n: 1, name: null, dream: null, ask: "no", changed: false, steps: [], sailed: [], wanted: null, me: null, past: [], names: [] });
  });
  it("고른 꿈의 두 걸음을 보낸다", () => {
    expect(of(atFar("z1", { captain: c("trade", { name: "보라", changed: true, best: 12_345 }), invested: { p1: 3, z2: 2 } }))).toMatchObject({ name: "보라", dream: "trade", changed: true, steps: [{ n: 10_000, max: 10_000 }, { n: 1, max: 3 }], sailed: [], wanted: null });
  });
  it("약속: 내린 선원이 기다리는 곳은 가 본 항구일 때만 적는다", () => {
    const g = atFar("p1", { captain: c("promise"), memo: memo("p2", "q1"), crew: [mate("ladle", { sailed: 6 }), mate("scope", { sailed: 3, aboard: false }), mate("coin", { sailed: 2, aboard: false })] });
    const at = Object.fromEntries(of(g).sailed.map((x) => [x.crew, x]));
    expect(at.ladle).toEqual({ crew: "ladle", n: 6, aboard: true, port: null });
    expect(at.scope).toEqual({ crew: "scope", n: 3, aboard: false, port: "p2" });
    expect(at.coin).toEqual({ crew: "coin", n: 2, aboard: false, port: null }); // p4에는 가 본 적이 없다
    expect(at.star).toEqual({ crew: "star", n: 0, aboard: false, port: "p1" }); // 지금 있는 항구
    const q1 = g.sea.ports.find((p) => p.id === "q1")!.crew as CrewId;
    expect(at[q1]).toEqual({ crew: q1, n: 0, aboard: false, port: "q1" });
    expect(Object.keys(at)).toHaveLength(5);
  });
  it("붉은 돛: 첫 걸음을 채운 뒤에 못 이긴 선장이 남은 해역을 보낸다", () => {
    expect(of(atFar("q1", { captain: c("fleet") })).wanted).toBeNull();
    const g = (beaten: Game["beaten"], jobs: Job[] = []) => of(atFar("z1", { captain: c("fleet"), beaten, jobs })).wanted;
    expect(g(["red"])).toEqual({ left: ["fog", "far"], blocked: false });
    expect(g(["red", "redfox"])).toEqual({ left: ["fog", "far"], blocked: false });
    expect(g(["red", "redfox", "redhook"])).toEqual({ left: ["far"], blocked: false });
    expect(g(["red", "reddrum"])).toEqual({ left: ["fog"], blocked: false });
    expect(g(["red", "redfox", "redhook", "reddrum"])).toEqual({ left: [], blocked: false });
    expect(g(["red"], [hunt("twin")])).toMatchObject({ blocked: true }); expect(g(["red"], [hunt("reddrum")])).toMatchObject({ blocked: false });
    expect(of(atFar("z1", { captain: c("trade"), beaten: ["red"] })).wanted).toBeNull();
  });
  it("이뤘으면 지금 은퇴할 때의 기록이 있고, 지난 선장들도 보낸다", () => {
    const g = atFar("z1", { captain: c("trade", { done: { choice: 1 }, since: 7 }), arrivals: 80, found: ["y1"] }), past = [pastSchema.parse(pastOf(g, "star", 3))];
    const v = view(g, { captains: past });
    expect(v.captain.me).toEqual(pastOf(g, null, NOW)); expect(v.captain.past).toEqual(past);
  });
  it("now와 captains는 없어도 된다", () => {
    const v = makeView(atFar("z1", { captain: c("trade", { done: { choice: 1 } }) }), { cat, blowing: false, codex: [], notices: [], problem: null });
    expect(v.captain).toMatchObject({ me: { until: 0 }, past: [] });
  });
});

describe("마지막 항해", () => {
  const ready = atFar("z1", { captain: c("trade", { best: 40_000 }), money: 12_000, invested: { p1: 3, q1: 3, z2: 3 }, goods: { salt: 3, wax: 3, cotton: 3 }, supply: 0 });
  it("두 걸음을 채운 뒤부터 채비와 빠지는 것이 있다", () => {
    expect(view(ready).port?.last).toEqual(lastOf(ready)); expect(view(ready).port?.last?.ok).toBe(true);
    expect(view(atFar("z1", { captain: c("trade") })).port?.last).toBeNull(); expect(view(game()).port?.last).toBeNull();
  });
  it("바다에서는 꿈과 장면의 형편을 보낸다. 앞에 있을 장면은 이름도 보내지 않는다", () => {
    const act = (g: Game, a: Parameters<typeof applyAction>[1]) => applyAction(g, a, g.revision, { cat, now: NOW });
    const g = act(ready, { type: "last" }), v = view(g);
    expect(v.sea).toMatchObject({ last: { dream: "trade", scene: "ahead" }, events: [] }); expect(JSON.stringify(v)).not.toContain("last-trade");
    const open = addWork(g, [{ ms: 200 * MIN, agents: ["a"] }]);
    expect(view(open).sea).toMatchObject({ arrived: true, last: { scene: "open" }, events: [{ id: "last-trade", state: "open", can: [true, true, true] }] });
    expect(view(act(open, { type: "choose", event: 0, choice: 1 })).sea?.last).toEqual({ dream: "trade", scene: "result" });
    expect(view(act(atFar("z1"), { type: "depart", to: "z2" })).sea).not.toHaveProperty("last");
  });
});

it("주점 손님은 앞 선장에게 들려준 사연까지 센다. 태우면 그대로다", () => {
  const g = atFar("q1", { captain: c("trade"), money: 9000 }), id = view(g).port!.guest!.id;
  expect(view(g).port!.guest!.tale).toBe(0); expect(view(g, { tales: { [id]: 4 } }).port!.guest!.tale).toBe(4);
  expect(applyAction(g, { type: "hire", crew: id }, g.revision, { cat, now: NOW, tales: { [id]: 4 } }).crew.find((m) => m.id === id)?.tale).toBe(4);
});

it("숨은 것이 나가지 않는다: 가 보지 않은 항구에 있는 선원과 씨앗", () => {
  const g = atFar("z1", { seed: 987654321, memo: memo("p2"), captain: c("promise", { n: 2 }), crew: [mate("ladle"), mate("star", { aboard: false })] }), s = JSON.stringify(view(g));
  expect(s).not.toContain("987654321"); expect(s).toContain('"scope"'); expect(s).not.toContain('"coin"');
  expect(view(g).captain.sailed.find((x) => x.crew === "star")).toEqual({ crew: "star", n: 0, aboard: false, port: null }); // 물려받았다가 내린 사람도
});

describe("다음 목표", () => {
  const goal = (g: Game) => goalOf(view(g));
  it("안개 해역을 보기 전과, 꿈이 없거나 이룬 뒤는 지금 그대로다", () => {
    expect(goal(game({ captain: c("trade") })).k).toBe("fog");
    expect(goal(atFar("z1")).k).toBe("isles"); expect(goal(atFar("z1", { grade: 2 })).k).toBe("big");
    expect(goal(atFar("z1", { captain: c("trade", { done: { choice: 0 } }) })).k).toBe("isles");
  });
  it("꿈의 첫째로 덜 찬 걸음이고, 둘을 채우면 마지막 항해다", () => {
    expect(goal(atFar("z1", { captain: c("trade") }))).toEqual({ k: "dream", dream: "trade", step: 1, lack: null });
    expect(goal(atFar("z1", { captain: c("trade", { best: 10_000 }) }))).toEqual({ k: "dream", dream: "trade", step: 2, lack: null });
    expect(goal(atFar("z1", { invested: { p1: 3, q1: 3, z1: 3 }, captain: c("trade") }))).toMatchObject({ step: 1 });
    expect(goal(atFar("z1", { invested: { p1: 3, q1: 3, z1: 3 }, captain: c("trade", { best: 10_000 }) }))).toMatchObject({ step: 3 });
  });
  it("먼 바다의 배가 있어야 하는데 아직 없으면 그것부터다", () => {
    const at = (dream: DreamId, over: Partial<Game>, own: Partial<Captain> = {}) => goal(atFar("q1", { grade: 2, captain: c(dream, own), ...over }));
    expect(at("trade", {})).toMatchObject({ step: 1, lack: null }); expect(at("trade", {}, { best: 10_000 })).toMatchObject({ step: 2, lack: "big" });
    expect(at("fleet", {})).toMatchObject({ step: 1, lack: null }); expect(at("fleet", { beaten: ["red"] })).toMatchObject({ step: 2, lack: "big" });
    const four = (["star", "scope", "ladle", "coin"] as const).map((id) => mate(id, { sailed: NEED })), rest = (["gull", "boom", "needle", "ledger"] as const).map((id) => mate(id, { sailed: NEED, aboard: false }));
    expect(at("promise", { crew: four })).toMatchObject({ step: 2, lack: null }); expect(at("promise", { crew: [...four, ...rest] })).toMatchObject({ step: 3, lack: "big" });
  });
});

describe("출항의 귀띔", () => {
  it("상단: 우호이고 다음 값을 낼 수 있는 항구. 투자한 곳이 있는 해역은 가장 많이 한 항구만", () => {
    const g = (over: Partial<Game> = {}) => atFar("z1", { captain: c("trade"), rep: { blue: 20, lamp: 0, red: 0 }, money: 500, ...over }); // z2는 blue, z4는 red
    expect(dreamHint(g(), "z2")).toEqual({ k: "grow", step: 1 }); expect(dreamHint(g(), "z4")).toBeUndefined();
    expect(dreamHint(g({ money: 299 }), "z2")).toBeUndefined(); expect(dreamHint(g({ invested: { z2: 1 } }), "z2")).toBeUndefined(); // 다음은 900G
    expect(dreamHint(g({ invested: { z2: 1 }, money: 900 }), "z2")).toEqual({ k: "grow", step: 2 });
    expect(dreamHint(g({ invested: { z1: 1 } }), "z2")).toBeUndefined(); expect(dreamHint(g({ invested: { p1: 2 } }), "z2")).toEqual({ k: "grow", step: 1 });
    expect(dreamHint(g({ invested: { z3: 3 } }), "z2")).toBeUndefined(); expect(dreamHint(g({ invested: { z2: 3 }, money: 9_999 }), "z2")).toBeUndefined();
    expect(dreamHint(g({ rep: { blue: 19, lamp: 0, red: 0 } }), "z2")).toBeUndefined(); expect(dreamHint(g({ captain: c(null) }), "z2")).toBeUndefined();
    expect(dreamHint(g({ captain: c("trade", { done: { choice: 0 } }) }), "z2")).toBeUndefined();
    expect(dreamHint(atFar("p1", { ...g(), grade: 2, place: atFar("p1").place, rep: { blue: 50, lamp: 50, red: 50 } }), "p2")).toBeUndefined();
  });
  it("약속: 열 번을 못 채운 선원이 기다리는 가 본 항구. 같은 직책의 탄 선원이 닿으면 열 번을 채울 때부터", () => {
    const g = (own: Game["crew"], over: Partial<Game> = {}) => atFar("p1", { captain: c("promise"), memo: memo("p2"), crew: own, ...over }); // p2에는 scope(포수)
    expect(dreamHint(g([]), "p2")).toEqual({ k: "mate", crew: "scope", n: 0 });
    expect(dreamHint(g([], { memo: {} }), "p2")).toBeUndefined();
    expect(dreamHint(g([mate("boom", { sailed: NEED - 2 })]), "p2")).toBeUndefined(); expect(dreamHint(g([mate("boom", { sailed: NEED - 1 })]), "p2")).toEqual({ k: "mate", crew: "scope", n: 0 });
    expect(dreamHint(g([mate("boom", { sailed: NEED }), mate("scope", { sailed: 4, aboard: false })]), "p2")).toEqual({ k: "mate", crew: "scope", n: 4 });
    expect(dreamHint(g([mate("scope", { sailed: NEED, aboard: false })]), "p2")).toBeUndefined(); expect(dreamHint(g([mate("scope", { sailed: 2 })]), "p2")).toBeUndefined();
    expect(dreamHint(g([mate("star", { sailed: 1 })]), "p2")).toEqual({ k: "mate", crew: "scope", n: 0 });
  });
  it("붉은 돛: 여기 해역의 선장을 다 이겼고 거기에는 남았을 때. 현상금을 맡고 있으면 말하지 않는다", () => {
    const g = (port: string, over: Partial<Game> = {}) => atFar(port, { captain: c("fleet"), beaten: ["red", "redfox", "redhook"], ...over });
    expect(dreamHint(g("q2"), "z1")).toEqual({ k: "wanted" }); expect(dreamHint(g("q2"), "q1")).toBeUndefined(); expect(dreamHint(g("z1"), "z2")).toBeUndefined();
    expect(dreamHint(g("z1", { beaten: ["red", "reddrum"] }), "q2")).toEqual({ k: "wanted" }); expect(dreamHint(g("p2", { beaten: ["red"] }), "q1")).toEqual({ k: "wanted" });
    expect(dreamHint(g("q2", { jobs: [hunt("twin", "q1")] }), "z1")).toBeUndefined(); expect(dreamHint(g("q2", { jobs: [hunt("reddrum", "z3")] }), "z1")).toBeUndefined();
    expect(dreamHint(g("q2", { beaten: ["red"] }), "z1")).toBeUndefined(); expect(dreamHint(g("p2", { beaten: [] }), "q1")).toEqual({ k: "red" });
  });
  it("붉은 돛: 아직 못 이겼으면 안개 해역 밖에서 안개 항구로 가는 길에 붉은 돛이 나오는 바다라고 말한다", () => {
    const g = (port: string, over: Partial<Game> = {}) => atFar(port, { captain: c("fleet"), beaten: [], ...over });
    expect(dreamHint(g("z1"), "q2")).toEqual({ k: "red" }); expect(dreamHint(g("p2"), "q1")).toEqual({ k: "red" });
    expect(dreamHint(g("q2"), "q1")).toBeUndefined(); // 이미 안개 해역이다
    expect(dreamHint(g("z1"), "z2")).toBeUndefined(); expect(dreamHint(g("p2"), "p1")).toBeUndefined();
    expect(dreamHint(g("z1", { rep: { blue: 0, lamp: 0, red: 40 } }), "q2")).toBeUndefined(); // 붉은 돛과 친하면 싸움을 걸지 않는다
    expect(dreamHint(g("z1", { captain: c("trade") }), "q2")).toBeUndefined();
  });
  it("의뢰 바로 뒤에 하나만 들어가고, 모두 합쳐 셋이다", () => {
    const carry: Job = { ...hunt(null), id: "c", text: "c-candle", kind: "carry", cells: 1 };
    const rumor = (id: string, good: "sand" | "wind") => ({ id, from: "z1", port: "z2", good, dir: "up" as const, real: true, left: 4, teller: "t1", heard: true });
    const g = atFar("z1", { captain: c("trade"), rep: { blue: 20, lamp: 0, red: 0 }, jobs: [carry], rumors: [rumor("a", "sand"), rumor("b", "wind")] });
    expect(kinds(g, "z2")).toEqual(["job", "grow", "rumor"]);
    expect(kinds({ ...g, captain: c(null) }, "z2")).toEqual(["job", "rumor", "rumor"]);
    expect(kinds({ ...g, jobs: [], rumors: [] }, "z2")).toEqual(["grow"]); // 새 소식은 다른 할 말이 없을 때만이다
  });
});

it("탄 선원이 있으면 작은 배에서도 선원 그림을 받는다", () => {
  expect(packsFor(view(game()))).toEqual(["near"]); expect(packsFor(view(game({ crew: [mate("star")] })))).toEqual(["near", "crew"]);
  expect(packsFor(view(game({ crew: [mate("star", { aboard: false })] })))).toEqual(["near"]);
});
it("꿈을 고르면 마지막 장면의 그림을, 지난 선장이 있으면 그 배의 그림을 받는다", () => {
  const v = view(game()); expect(packsFor({ ...v, captain: { ...v.captain, dream: "fleet" } })).toEqual(["near", "dream"]);
  expect(packsFor({ ...v, captain: { ...v.captain, past: [{ n: 1 } as never] } })).toEqual(["near", "fog", "crew", "far", "off"]); // 물려받은 도감에 먼 바다와 지도 밖의 것도 있다
});
it("둘째 선장에게는 처음 하는 사람에게 하는 말을 하지 않는다. 권하는 장사는 그대로다", () => {
  for (const arrivals of [0, 1, 2, 3]) { const g = game({ arrivals, goods: { salt: 1 } }); expect(view(g).tip).not.toBeNull(); expect(view({ ...g, captain: captain({ n: 2 }) }).tip).toBeNull(); }
  expect(view(game({ captain: captain({ n: 2 }) })).lead).toEqual(view(game()).lead); expect(view(game()).lead).not.toBeNull();
});
