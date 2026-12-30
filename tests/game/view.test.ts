import { describe, expect, it } from "vitest";
import { live, makeView, packsFor, noticeLine, pillLabel, sidebarDelay, sidebarLabel } from "../../shared/game/view";
import { sellPrice } from "../../shared/game/market";
import { viewSchema, type Game, type Job, type Rumor, type View } from "../../shared/schema";
import { T } from "../../shared/text";
import { testCatalog as cat } from "../helpers/catalog";
import { MIN, atSea, event, fogGame, game } from "../helpers/game";

const view = (g: Game, over: Partial<Parameters<typeof makeView>[1]> = {}): View =>
  makeView(g, { cat, blowing: false, codex: [], notices: [], problem: null, ...over });
const copy = { ports: cat.ports, events: cat.events, T };
const memo = (...ports: string[]): Game["memo"] => Object.fromEntries(ports.map((p) => [p, { n: 1, sell: { salt: 9 } }]));
const job: Job = { id: "j", text: "c1", kind: "carry", foe: null, from: "p1", to: "p2", good: null, count: 0, cells: 3, pay: 85, gift: null };
const rumor = (over: Partial<Rumor>): Rumor => ({ id: "r", from: "p1", port: "p2", good: "rope", dir: "up", real: false, left: 5, teller: "t3", heard: true, ...over });

it("형식에 맞는다", () => {
  for (const g of [game(), atSea(), atSea({ sailedMs: 10 * MIN, events: [event({ state: "open" })] })]) expect(viewSchema.parse(view(g))).toEqual(view(g));
});

describe("정박 중", () => {
  it("방문 횟수는 해도와 공유하되 정박 매입 장부는 보내지 않는다", () => {
    const g = game({ pastVisits: { p1: 1 }, bonds: { p1: 5 }, goods: { glass: 1 },
      place: { at: "port", port: "p1", bought: { glass: 1 }, paid: { glass: [30] }, errandTaken: false } });
    const v = viewSchema.parse(view(g));
    expect(v.pastVisits).toEqual({ p1: 1 });
    expect(v.port?.goods.find(x => x.good === "glass")).toMatchObject({ sell: 29, sellTotals: [29] });
    expect(v.port).not.toHaveProperty("paid");
  });
  it("물건마다 값과 합을 보낸다. 살 수 있는 만큼과 가진 만큼만", () => {
    const v = view(game({ money: 120, goods: { glass: 2 } }));
    expect(v.sea).toBeNull();
    const glass = v.port?.goods.find((x) => x.good === "glass");
    expect(glass).toEqual({ good: "glass", mark: "plain", swing: null, buy: 52, sell: 48, buyTotals: [52, 106], sellTotals: [48, 94] });
    expect(v.port?.goods.map((x) => x.mark)).toEqual(["special", "special", "want", "plain", "want", "want"]);
    const salt = view(game({ money: 9999 })).port?.goods[0];
    expect(salt?.buyTotals).toHaveLength(10);
  });
  it("갈 곳마다 길이와 쓸 순풍을 보낸다", () => {
    const v = view(game({ tailwindMs: 20 * MIN }));
    expect(v.port?.departs).toEqual([{ to: "p2", ms: 10 * MIN, tailwindMs: 8 * MIN, supply: 1 }, { to: "p4", ms: 10 * MIN, tailwindMs: 8 * MIN, supply: 1 }]);
    expect(view(game({ supply: 0 })).port?.departs[0].ms).toBe(Math.round(600_000 / 0.7));
  });
  it("조선소, 심부름, 소문, 맡은 일", () => {
    const g = game({ hull: 7, rumors: [rumor({ heard: false })], offers: { p1: [job] }, jobs: [{ ...job, id: "k" }] });
    const v = view(g);
    expect(v.port).toMatchObject({ id: "p1", yard: ["sail-patch", "sail-big", "hold-shelf"], repairCost: 24, offers: [job], errand: { kind: "errand" }, canHear: true });
    expect(v.jobs).toEqual([{ ...job, id: "k" }]);
    expect(v.cells).toEqual({ used: 5, max: 12 });
    expect(view(game()).port?.canHear).toBe(false);
  });
});

describe("숨은 것은 나가지 않는다", () => {
  it("못 찾은 발견물, 거짓 소문, 안 들은 소문, 앞의 사건", () => {
    const g = atSea({ events: [event({ id: "h2" }), event({ id: "w1", state: "done", choice: 0, outcome: 0 })] },
      { found: ["f3"], rumors: [rumor({}), rumor({ id: "숨은소문", teller: "t1", heard: false })], seed: 987654321 });
    const s = JSON.stringify(view(g));
    for (const hidden of ["f1", "f2", "f4", "h2", "real", "숨은소문", "t1", "987654321", "discoveries", "flow"]) expect(s, hidden).not.toContain(`"${hidden}`);
    expect(JSON.stringify({ ...view(g), captain: null })).not.toContain('"steps'); // 시세의 속사정. 선장 칸의 steps는 꿈의 걸음이다
    expect(s).not.toContain("987654321");
    expect(view(g).rumors).toEqual([{ from: "p1", port: "p2", good: "rope", dir: "up", left: 5, teller: "t3" }]);
    expect(view(g).sea?.events).toEqual([{ index: 1, id: "w1", atMs: 300_000, state: "done", choice: 0, outcome: 0, can: [true, true] }]);
  });
  it("글이 없는 사건은 뺀다", () => expect(view(atSea({ events: [event({ id: "사라짐", state: "open" })] })).sea?.events).toEqual([]));
});

it("바다: 도착 여부와 치를 수 있는 선택", () => {
  const v = view(atSea({ sailedMs: 10 * MIN, events: [event({ id: "s1", state: "open" })] }, { money: 10 }));
  expect(v.port).toBeNull();
  expect(v.sea).toMatchObject({ from: "p1", to: "p2", arrived: true, short: false, events: [{ index: 0, can: [false, true] }] });
});

it("들른 항구와 본 값", () => {
  const v = view(game({ memo: memo("p2") }));
  expect(v.ports.map((p) => [p.id, p.known])).toEqual([["p1", true], ["p2", true], ["p3", false], ["p4", false]]);
  expect(v.ports[1].memo).toEqual({ n: 1, sell: { salt: 9 } });
  expect(v.ports[0].memo).toBeNull();
});

describe("입구의 글", () => {
  it("사이드바", () => {
    const known = { memo: memo("p1", "p2") };
    expect(sidebarLabel(view(atSea({ sailedMs: 4 * MIN + 1 }, known)), copy)).toBe(T.label.sailing("항구이", 6));
    expect(sidebarLabel(view(atSea({ sailedMs: 10 * MIN - 5 }, known)), copy)).toBe(T.label.sailing("항구이", 1));
    expect(sidebarLabel(view(atSea({ sailedMs: 10 * MIN }, known)), copy)).toBe(T.label.offPort("항구이"));
    expect(sidebarLabel(view(game()), copy)).toBe(T.label.docked("항구일"));
    expect(sidebarLabel(view(atSea()), copy)).toBe(T.label.sailing("둘째 불빛", 10));
  });
  it("알약은 고를 일이 있을 때만 뜬다", () => {
    expect(pillLabel(view(game()), copy)).toBeNull();
    expect(pillLabel(view(atSea({ sailedMs: 2 * MIN })), copy)).toBeNull();
    expect(pillLabel(view(atSea({ sailedMs: 6 * MIN, events: [event({ state: "open" })] })), copy)).toEqual({ label: "수평선에 연기!" });
    expect(pillLabel(view(atSea({ sailedMs: 10 * MIN, events: [event({ state: "open" })] })), copy)).toEqual({ label: "수평선에 연기!" });
    expect(pillLabel(view(atSea({ sailedMs: 10 * MIN, events: [event({ state: "done", choice: 0, outcome: 0 })] }, { memo: memo("p2") })), copy)).toEqual({ label: T.label.arrived("항구이") });
    expect(pillLabel(view(atSea({ sailedMs: 10 * MIN, events: [] })), copy)).toEqual({ label: T.label.arrived(T.label.somePort) });
  });
  it("알림 한 줄은 승인을 먼저 알린다", () => {
    const n = (agentId: string, title: string, kind: "done" | "asking") => ({ agentId, title, kind });
    expect(noticeLine(view(game()), T)).toBeNull();
    expect(noticeLine(view(game(), { notices: [n("a", "결제 고치기", "done"), n("b", "문서", "done")] }), T)).toEqual({ text: T.notice.done("결제 고치기", 1), agentId: "a" });
    expect(noticeLine(view(game(), { notices: [n("c", "배포", "asking"), n("a", "결제", "done")] }), T)).toEqual({ text: T.notice.asking("배포", 0), agentId: "c" });
  });
});

describe("사이 시간", () => {
  it("바람이 불고 바다에 있을 때만 나아가고 끝에서 멈춘다", () => {
    const v = view(atSea({ sailedMs: 9 * MIN }), { blowing: true });
    expect(live(v, 30_000).sea?.sailedMs).toBe(9.5 * MIN);
    expect(live(v, 5 * MIN).sea).toMatchObject({ sailedMs: 10 * MIN, arrived: false });
    const still = view(atSea());
    expect(live(still, MIN)).toBe(still);
    const port = view(game(), { blowing: true });
    expect(live(port, MIN)).toBe(port);
  });
});

describe("첫 항해의 길잡이", () => {
  const tip = (g: Game) => view(g).tip;
  it("차례대로 바뀐다", () => {
    expect(tip(game())).toBe("buy");
    expect(tip(game({ goods: { salt: 1 } }))).toBe("depart");
    expect(tip(game({ jobs: [job] }))).toBe("depart");
    expect(tip(game({ errand: { ...job, kind: "errand" } }))).toBe("depart");
    expect(tip(atSea())).toBeNull();
    expect(tip(atSea({ sailedMs: 6 * MIN, events: [event({ state: "open" })] }))).toBe("event");
    expect(tip(atSea({ sailedMs: 10 * MIN, events: [event({ state: "open" })] }))).toBe("event");
    expect(tip(atSea({ sailedMs: 10 * MIN, events: [] }))).toBe("enter");
    expect(tip(game({ arrivals: 1, goods: { salt: 1 } }))).toBe("sell");
    expect(tip(game({ arrivals: 1 }))).toBe("pier"); // 다 팔고 나면 부두 의뢰를 알린다
    expect(tip(game({ arrivals: 1, jobs: [0, 1, 2].map((i) => ({ ...job, id: `j${i}` })) }))).toBeNull(); // 의뢰를 다 맡았으면 부두 귀띔은 쓸모없다
    expect(tip(game({ arrivals: 2 }))).toBe("rumor");
    expect(tip(game({ arrivals: 3 }))).toBe("yard");
    expect(tip(game({ arrivals: 4 }))).toBeNull();
    expect(tip(atSea({ sailedMs: 6 * MIN, events: [event({ state: "open" })] }, { arrivals: 1 }))).toBeNull();
  });
});

it("값은 시세 함수와 같다", () => {
  const g = game();
  for (const x of view(g).port?.goods ?? []) expect(x.sell).toBe(sellPrice(g, "p1", x.good));
});

describe("안개 해역", () => {
  const fight = (end: "win" | null) => ({ foe: "raider" as const, event: 0, me: { hull: 8, sail: 4, crew: 4 }, them: { hull: 6, sail: 3, crew: 6 }, range: 1 as const, wind: 0 as const, turn: 0, mends: 2, aids: [], mine: null, last: null, next: "iron" as const, shown: "iron" as const, hits: null, end });
  it("싸우는 중이거나 결과를 보는 중이면 알약과 사이드바가 전투 중이다. 도착한 뒤에도 그렇다", () => {
    for (const end of [null, "win"] as const) for (const sailedMs of [MIN, 10 * MIN]) {
      const v = view(atSea({ sailedMs, fight: fight(end), events: [event({ state: "done", choice: 0 })] }));
      expect(pillLabel(v, copy)).toEqual({ label: T.label.fighting }); expect(sidebarLabel(v, copy)).toBe(T.label.fighting);
      expect(sidebarDelay({ ...v, blowing: true })).toBeNull();
    }
    expect([...T.label.fighting].length).toBeLessThanOrEqual(10);
  });
  it("안개 그림은 큰 배이거나 안개 해역에 있거나 안개 해역으로 갈 때만 있어야 한다", () => {
    expect(packsFor(view(game()))).toEqual(["near"]); expect(packsFor(view(atSea()))).toEqual(["near"]); expect(packsFor(view(game({ grade: 2 })))).toEqual(["near", "fog", "crew"]); expect(packsFor(view(fogGame()))).toEqual(["near", "fog", "crew"]);
    const v = view(fogGame({ place: { at: "port", port: "q1", bought: {}, errandTaken: false } })); expect(packsFor({ ...v, grade: 1 })).toEqual(["near", "fog"]);
  });
});
