import { describe, expect, it } from "vitest";
import { dealOf, departHints, gainCount, goalOf, jobNeed, jobShort, lastSource, worthCount } from "../../shared/game/hints";
import { lastReserve } from "../../shared/game/last";
import { jobsAt } from "../../shared/game/jobstate";
import type { Counts, GoodId, Job, View } from "../../shared/schema";
import { portView, seaView } from "../helpers/view";
import { makeView } from "../../shared/game/view";
import { fogGame } from "../helpers/game";
import { testCatalog } from "../helpers/catalog";

type Seen = { n: number; sell: Counts };
/** p1에 정박. 물건의 사는 값과 파는 값, 다른 항구의 메모를 정한다. */
function at(price: Partial<Record<GoodId, [number, number]>>, memos: Record<string, Seen>, over: Partial<View> = {}): View {
  const v = portView({ arrivals: 5, ...over });
  return {
    ...v,
    ports: v.ports.map((p) => ({ ...p, known: p.id === "p1" || memos[p.id] !== undefined, memo: memos[p.id] ?? null })),
    port: v.port && { ...v.port, goods: v.port.goods.map((g) => { const x = price[g.good]; return x === undefined ? g : { ...g, buy: x[0], sell: x[1] }; }) },
  };
}
const job = (over: Partial<Job>): Job => ({ id: "j", text: "c1", kind: "carry", foe: null, from: "p1", to: "p2", good: null, count: 0, cells: 1, pay: 80, gift: null, ...over });
const rumor = (over: Partial<View["rumors"][number]> = {}): View["rumors"][number] => ({ from: "p1", port: "p2", good: "tea", dir: "up", left: 3, teller: "t1", ...over });

it("마지막 채비는 방문한 취급 기록 중 최근 것을 고르고 현재 시장을 우선한다", () => {
  const v = at({}, { p1: { n: 5, sell: { wax: 1 } }, p2: { n: 1, sell: { wax: 99, salt: 99 } }, p3: { n: 2, sell: { wax: 3 } }, p4: { n: 4, sell: { wax: 12 } } });
  v.ports.find((p) => p.id === "p4")!.known = false;
  v.port!.goods = v.port!.goods.filter((g) => g.good === "salt");
  expect(lastSource(v, "salt")).toBe("p1");
  expect(lastSource(v, "wax")).toBe("p3");
  expect(lastSource(v, "wind")).toBeNull();
  v.ports.find((p) => p.id === "p2")!.known = false;
  v.ports.find((p) => p.id === "p3")!.memo = null;
  expect(lastSource(v, "wax")).toBeNull();
});

it("교역 채비는 같은 해역만 합하고 의뢰와 저가 우선 차감은 섞지 않는다", () => {
  const v = portView({ goods: { salt: 5, rope: 1, wax: 3 }, jobs: [job({ kind: "fetch", good: "salt", count: 2 })] });
  v.captain.dream = "trade";
  expect(lastReserve(v, "salt")).toBe(0);
  v.port!.last = { ms: 1, tailwindMs: 0, supply: 1, needs: [], pays: { money: 0, goods: { salt: 3 } }, ok: false };
  expect(lastReserve(v, "salt")).toBe(2);
  expect(lastReserve(v, "rope")).toBe(0);
  expect(lastReserve({ ...v, goods: { salt: 1 } }, "salt")).toBe(1);
  expect(lastReserve(v, "wax")).toBe(3);
  v.captain.dream = "promise";
  expect(lastReserve(v, "salt")).toBe(0);
  expect(lastReserve(v, "wax")).toBe(1);
  expect(lastReserve(v, "pearl")).toBe(0);
});

describe("dealOf", () => {
  it("다른 항구의 시세를 본 적이 없으면 모른다. 이 항구의 메모는 세지 않는다", () => {
    expect(dealOf(at({ rope: [24, 22] }, {}), "rope")).toEqual({ k: "unknown" });
    expect(dealOf(at({ rope: [24, 22] }, { p1: { n: 4, sell: { rope: 90 } } }), "rope")).toEqual({ k: "unknown" });
    expect(dealOf(at({ rope: [24, 22] }, { p2: { n: 4, sell: { salt: 90 } } }), "rope")).toEqual({ k: "unknown" });
    expect(dealOf(seaView(), "rope")).toEqual({ k: "unknown" });
  });
  it("가장 비싸게 본 곳에 팔아 남으면 얼마나 남는지", () => {
    const v = at({ rope: [24, 22] }, { p2: { n: 2, sell: { rope: 40 } }, p3: { n: 3, sell: { rope: 48 } } });
    expect(dealOf(v, "rope")).toEqual({ k: "gain", to: "p3", won: 48, trips: 2, gain: 24 });
    expect(dealOf({ ...v, goods: { rope: 2 } }, "rope")).toEqual({ k: "gain", to: "p3", won: 48, trips: 2, gain: 20 }); // 실은 두 개를 먼저 팔면 44G로 내린다
  });
  it("실은 것까지 팔고 나면 남지 않으면 이득이라 하지 않는다. 펼쳤을 때의 셈과 같다", () => {
    const v = at({ tea: [72, 66] }, { p2: { n: 4, sell: { tea: 97 } } }, { goods: { tea: 8 } });
    expect(dealOf(v, "tea")).toMatchObject({ k: "there", to: "p2" });
    for (let have = 0; have < 12; have++) expect(dealOf({ ...v, goods: { tea: have } }, "tea").k === "gain").toBe(gainCount([72], 97, have) > 0);
  });
  it("내림한 값으로 셈해 0G가 남는 것은 이득으로 세지 않는다", () => { expect(gainCount([10, 21], 11.5, 0)).toBe(1); });
  it("값이 같으면 더 최근에 본 곳", () => {
    expect(dealOf(at({ rope: [24, 22] }, { p2: { n: 1, sell: { rope: 48 } }, p3: { n: 4, sell: { rope: 48 } }, p4: { n: 2, sell: { rope: 48 } } }), "rope")).toMatchObject({ to: "p3", trips: 1 });
  });
  it("가진 것이 있으면 여기가 비싼지 거기가 비싼지. 파는 값이 같으면 여기", () => {
    expect(dealOf(at({ salt: [37, 34] }, { p2: { n: 4, sell: { salt: 26 } } }, { goods: { salt: 4 } }), "salt")).toMatchObject({ k: "here", to: "p2" });
    expect(dealOf(at({ salt: [37, 34] }, { p2: { n: 4, sell: { salt: 34 } } }, { goods: { salt: 4 } }), "salt")).toMatchObject({ k: "here", to: "p2" });
    expect(dealOf(at({ fish: [35, 23] }, { p2: { n: 4, sell: { fish: 34 } } }, { goods: { fish: 2 } }), "fish")).toEqual({ k: "there", to: "p2", won: 34, trips: 1 });
  });
  it("가진 것이 없고 남지 않으면 손해", () => {
    for (const won of [20, 24]) expect(dealOf(at({ rope: [24, 22] }, { p2: { n: 4, sell: { rope: won } } }), "rope")).toMatchObject({ k: "loss", to: "p2" });
    expect(dealOf(at({ rope: [24, 22] }, { p2: { n: 4, sell: { rope: 20 } } }, { goods: { rope: 0 } }), "rope")).toMatchObject({ k: "loss", to: "p2" });
  });
});

it("의뢰에 쓸 물건은 다른 항구에 팔 것으로 세지 않는다", () => {
  const jobs = [job({ kind: "fetch", to: "p3", good: "tea", count: 4, cells: 0 })], memo = { p2: { n: 4, sell: { tea: 80 } } };
  const v = at({ tea: [72, 66] }, memo, { goods: { tea: 4 }, jobs });
  expect(dealOf(v, "tea")).toMatchObject({ k: "gain", gain: 8 }); expect(dealOf({ ...v, jobs: [] }, "tea").k).toBe("there");
  expect(departHints(v, "p2")).toEqual([]);
  expect(departHints({ ...v, goods: { tea: 6 } }, "p2")).toEqual([{ k: "cargo", good: "tea", n: 2, won: 80 }]);
  expect(dealOf(at({ tea: [90, 85] }, memo, { goods: { tea: 4 }, jobs }), "tea").k).toBe("loss"); // 팔 것이 남지 않았다
});
it("jobNeed: 맡은 구해 오기에 드는 개수를 모두 더한다. 들어온 의뢰는 세지 않는다", () => {
  const f = (id: string, good: GoodId, count: number) => job({ id, kind: "fetch", good, count, cells: 0 });
  const v = portView({ jobs: [f("a", "tea", 4), f("b", "tea", 2), f("c", "oil", 3), job({ id: "d" })] });
  expect([jobNeed(v, "tea"), jobNeed(v, "oil"), jobNeed(v, "salt")]).toEqual([6, 3, 0]);
});
describe("jobShort", () => {
  const tea = (pay: number, id = "a") => job({ id, kind: "fetch", good: "tea", count: 4, cells: 0, pay });
  const v = (jobs: Job[], have = 0): View => {
    const w = at({ tea: [50, 40] }, {}, { jobs, goods: { tea: have } });
    return { ...w, port: { ...w.port!, goods: w.port!.goods.map((g) => (g.good === "tea" ? { ...g, buyTotals: [50, 101, 153, 206], sellTotals: [40, 79, 117, 154] } : g)) } };
  };
  it("여기서 사서 채우면 남는 의뢰에 모자란 개수. 살수록 오르는 값으로 센다", () => {
    expect(jobShort(v([tea(207)]), "tea")).toBe(4); expect(jobShort(v([tea(206)]), "tea")).toBe(0); // 4개에 206G
    expect(jobShort(v([]), "tea")).toBe(0); expect(jobShort(seaView({ jobs: [tea(900)] }), "tea")).toBe(0);
  });
  it("거의 다 모았으면 가진 것은 여기서 팔 값으로 친다", () => {
    expect(jobShort(v([tea(168)], 3), "tea")).toBe(1); expect(jobShort(v([tea(167)], 3), "tea")).toBe(0); // 하나 50G에 셋을 팔 117G
    expect(jobShort(v([tea(900)], 4), "tea")).toBe(0);
  });
  it("worthCount: 의뢰에 쓸 것을 먼저 채우고, 그 뒤로 남는 데까지 센다", () => {
    const w = v([tea(900)]), totals = [50, 101, 153, 206, 260, 315];
    expect(worthCount(w, "tea", totals, 20)).toEqual({ jobs: 4, all: 4 });
    expect(worthCount(w, "tea", totals, 56)).toEqual({ jobs: 4, all: 5 });
    expect(worthCount(w, "tea", [50, 101], 90)).toEqual({ jobs: 2, all: 2 }); // 돈이 모자라 둘밖에 못 산다
    expect(worthCount(v([]), "tea", totals, 56)).toEqual({ jobs: 0, all: gainCount(totals, 56, 0) });
  });
});
it("goalOf: 안개 앞, 먼 바다의 배, 숨은 섬 여섯, (지도 밖은 offview가 본다) 모든 항구의 오랜 단골의 차례다", () => {
  expect(goalOf(portView({ nearFound: 1 }))).toEqual({ k: "fog", ship: false, found: 1 });
  expect(goalOf(portView({ grade: 2, nearFound: 1 }))).toEqual({ k: "fog", ship: true, found: 1 });
  const after = portView({ grade: 2, fog: "seen", nearFound: 4 });
  expect(goalOf(after)).toEqual({ k: "big" });
  const isles = (n: number) => ({ ...after, grade: 3, isles: Array.from({ length: n }, (_, i) => ({ id: `y${i}`, cell: [i, 0] as [number, number] })) });
  expect(goalOf(isles(2))).toEqual({ k: "isles", n: 2, max: 6 });
  const all = { ...isles(6), grade: 4 }; // 지도 밖까지 다 찾았다
  expect(goalOf(all)).toEqual({ k: "bond", n: 0, max: 4 });
  expect(goalOf({ ...all, bonds: { p1: 12, p2: 30 } })).toEqual({ k: "bond", n: 2, max: 4 });
  expect(goalOf({ ...all, bonds: { p1: 12, p2: 12, p3: 12, p4: 12 } })).toEqual({ k: "done" });
});

describe("departHints", () => {
  it("새 해역에 아는 항구가 없으면, 그 해역으로 이어진 항구에 가는 길이라고 알린다", () => {
    const v0 = makeView(fogGame({ arrivals: 20, fog: "seen" }), { cat: testCatalog, blowing: false, codex: [], notices: [], problem: null });
    const known = (ids: string[]): View => ({ ...v0, ports: v0.ports.map((p) => ({ ...p, known: ids.includes(p.id) })) });
    const v = known(["p1", "p2", "p3", "p4"]), gate = { k: "gate", region: "fog" };
    expect(departHints(v, "p2")).toContainEqual(gate); // p2-q1
    expect(departHints(v, "p4")).toContainEqual(gate); // p4-q3
    expect(departHints(v, "p3")).not.toContainEqual(gate);
    expect(departHints(known(["p1", "p2", "p3", "p4", "q2"]), "p2")).not.toContainEqual(gate); // 안개 항구 하나를 알면 그만
    const near = { ...v, port: { ...v.port!, departs: [...v.port!.departs, { ...v.port!.departs[0], to: "q1" }] } };
    expect(departHints(near, "p4")).not.toContainEqual(gate); // 여기서 바로 안개 항구로 갈 수 있으면 그 줄이 알린다
    expect(departHints(near, "q1")).toEqual([gate]); // 그 줄: "처음 가는 곳" 대신 어느 해역인지
  });
  const seen = { p2: { n: 4, sell: { salt: 40, fish: 34, rope: 10 } } };
  it("일, 짐, 소문의 순서로 많아야 셋", () => {
    const v = at({ salt: [37, 34], fish: [25, 23], rope: [24, 22] }, seen, {
      goods: { salt: 1, fish: 2, rope: 9 }, jobs: [job({ id: "a" }), job({ id: "b", pay: 100 })], errand: job({ id: "e", kind: "errand", pay: 45 }),
      rumors: [rumor({ port: "p3" }), rumor(), rumor({ good: "oil", dir: "down" })],
    });
    // 소금은 6×1, 생선은 11×2가 남으니 생선만 알린다
    expect(departHints(v, "p2")).toEqual([{ k: "job", rows: jobsAt(v, "p2") }, { k: "cargo", good: "fish", n: 2, won: 34 }, { k: "rumor", good: "tea", dir: "up" }]);
  });
  it("모자란 의뢰와 현상금도 알린다. 거기서 끝낼 것이 앞이다", () => {
    const jobs = [job({ id: "h", kind: "hunt", foe: "red", cells: 0 }), job({ id: "f", kind: "fetch", good: "tea", count: 3, cells: 0 }), job({ id: "a" }), job({ id: "x", to: "p3" })];
    const [first] = departHints(at({}, {}, { jobs, goods: { tea: 1 } }), "p2");
    expect(first.k === "job" && first.rows.map((r) => [r.job.id, r.state])).toEqual([["a", { k: "carry" }], ["f", { k: "gather", have: 1 }], ["h", { k: "hunt" }]]);
  });
  it("의뢰에 모자란 물건의 시세가 낮던 항구에는 구할 곳이라고 알린다. 물건마다 한 번이고, 짐과 소문보다 앞이다", () => {
    const f = (id: string, good: GoodId, count: number) => job({ id, kind: "fetch", good, count, cells: 0, to: "p3" }), jobs = [f("a", "tea", 3), f("b", "tea", 2), f("c", "glass", 2)];
    const memos = { p2: { n: 4, sell: { tea: 20, glass: 30, salt: 40 } }, p4: { n: 3, sell: { tea: 50, glass: 60 } } }, prices = { salt: [37, 34], tea: [90, 85], glass: [90, 85] } as const;
    const v = at({ salt: [...prices.salt], tea: [...prices.tea], glass: [...prices.glass] }, memos, { jobs, goods: { salt: 2 }, rumors: [rumor()] });
    expect(departHints(v, "p2")).toEqual([{ k: "get", good: "tea" }, { k: "get", good: "glass" }, { k: "cargo", good: "salt", n: 2, won: 40 }]);
    expect(departHints(v, "p4")).toEqual([]); expect(departHints(v, "p3")).toEqual([{ k: "job", rows: jobsAt(v, "p3") }]);
    expect(departHints({ ...v, goods: { salt: 2, tea: 5 } }, "p2")[0]).toEqual({ k: "get", good: "glass" }); // 다 모은 것은 빼고
    expect(departHints(at({ tea: [22, 19], glass: [22, 19] }, memos, { jobs }), "p2")).toEqual([]); // 여기가 더 싸다
  });
  it("여기와 거기서 같은 물건을 찾는데 한 몫뿐이면, 저마다 채울 수 있어도 구할 곳이라고 알린다", () => {
    const f = (id: string, to: string) => job({ id, kind: "fetch", good: "tea", count: 3, cells: 0, to }), memos = { p2: { n: 4, sell: { tea: 20 } } };
    const v = (tea: number) => at({ tea: [90, 85] }, memos, { jobs: [f("a", "p1"), f("b", "p2")], goods: { tea } });
    expect(departHints(v(3), "p2")).toEqual([{ k: "job", rows: jobsAt(v(3), "p2") }, { k: "get", good: "tea" }]);
    expect(departHints(v(6), "p2")).toEqual([{ k: "job", rows: jobsAt(v(6), "p2") }]);
  });
  it("소문만 많아도 셋까지", () => {
    const v = at({}, seen, { rumors: (["tea", "oil", "rope", "salt"] as const).map((good) => rumor({ good })) });
    expect(departHints(v, "p2")).toEqual((["tea", "oil", "rope"] as const).map((good) => ({ k: "rumor", good, dir: "up" })));
  });
  it("가 본 곳인데 알릴 것이 없으면 비었다. 여기가 더 비싼 짐도 알리지 않는다", () => {
    expect(departHints(at({ salt: [44, 40] }, seen, { goods: { salt: 3 } }), "p2")).toEqual([]);
  });
  it("첫 정박에 실은 것을 팔 곳은 처음 가는 곳이라는 말 대신 그것을 알린다. 의뢰에 쓸 것만 있으면 아니다", () => {
    const v = at({}, {}, { lead: { good: "fish", to: "p2" }, goods: { fish: 2 } });
    expect([departHints(v, "p2"), departHints(v, "p4")]).toEqual([[{ k: "lead", good: "fish" }], [{ k: "new" }]]);
    expect(departHints({ ...v, goods: {} }, "p2")).toEqual([{ k: "new" }]); // 아직 안 샀다
    expect(departHints({ ...v, jobs: [job({ kind: "fetch", to: "p1", good: "fish", count: 2 })] }, "p2")).toEqual([{ k: "new" }]);
  });
  it("처음 가는 곳은 다른 할 말이 없을 때만 그렇게 말한다", () => {
    expect(departHints(at({}, {}), "p2")).toEqual([{ k: "new" }]);
    const one = at({}, {}, { jobs: [job({})] }); expect(departHints(one, "p2")).toEqual([{ k: "job", rows: jobsAt(one, "p2") }]);
    expect(departHints(at({}, {}), "zz")).toEqual([]); // 모르는 항구
  });
});
