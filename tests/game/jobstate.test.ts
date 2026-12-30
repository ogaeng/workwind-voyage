import { describe, expect, it } from "vitest";
import { alertsOf, dueAt, jobRows, jobsAt, lowMemo } from "../../shared/game/jobstate";
import { RULES } from "../../shared/game/rules";
import type { Counts, Job, Mate, View } from "../../shared/schema";
import { portView, seaView } from "../helpers/view";

const job = (over: Partial<Job>): Job => ({ id: "j", text: "c1", kind: "carry", foe: null, from: "p1", to: "p2", good: null, count: 0, cells: 1, pay: 80, gift: null, ...over });
/** 생선을 찾는 의뢰. */
const want = (id: string, to: string, count: number, over: Partial<Job> = {}): Job => job({ id, kind: "fetch", from: to, to, good: "fish", count, cells: 0, ...over });
const errand = job({ id: "e", text: "errand", kind: "errand", to: "p2" });
const hunt = job({ id: "h", kind: "hunt", foe: "smuggler", to: "p2", cells: 0 });
/** id:상태 를 차례대로. 모으는 중이면 가진 몫도 적는다. */
const states = (rows: ReturnType<typeof jobRows>): string[] => rows.map(({ job: j, state: s }) => `${j.id}:${s.k}${s.k === "gather" ? s.have : ""}${s.k === "hand" && s.either ? "?" : ""}`);

describe("jobRows: 의뢰마다 지금 어떤 형편인지", () => {
  it("맡은 것이 없으면 비었다", () => { expect(jobRows(portView())).toEqual([]); });
  it("다섯 상태를 가른다. p1에 정박 중", () => {
    const jobs = [job({ id: "a" }), job({ id: "b", kind: "ride", to: "p3" }), hunt, want("c", "p1", 2), want("d", "p2", 2, { good: "salt" }), want("f", "p3", 3, { good: "tea" })];
    const v = portView({ jobs, errand, goods: { fish: 2, salt: 5, tea: 1 } });
    expect(states(jobRows(v))).toEqual(["c:hand", "a:carry", "b:carry", "h:hunt", "d:ready", "f:gather1", "e:carry"]);
    expect(jobRows(v)[0].job).toBe(jobs[3]);
  });
  it("맡긴 항구에 있어도 물건이 모자라면 모으는 중이다. 하나도 없으면 0", () => {
    expect(states(jobRows(portView({ jobs: [want("c", "p1", 3)], goods: { fish: 2 } })))).toEqual(["c:gather2"]);
    expect(states(jobRows(portView({ jobs: [want("c", "p1", 3)], goods: {} })))).toEqual(["c:gather0"]);
  });
  it("바다에서는 이번에 입항하면 끝낼 것이 먼저고, 심부름은 그래도 맨 뒤다. 바다에서는 건넬 수 없다", () => {
    const jobs = [job({ id: "a", to: "p3" }), want("c", "p2", 2), job({ id: "b" }), want("d", "p2", 9, { good: "salt" })];
    expect(states(jobRows(seaView({ jobs, errand, goods: { fish: 2 } })))).toEqual(["c:ready", "b:carry", "a:carry", "d:gather0", "e:carry"]);
  });
});

describe("같은 물건을 찾는 의뢰가 여럿이면 가진 것을 한 번씩만 센다", () => {
  const jobs = [want("a", "p3", 4), want("b", "p2", 4), want("c", "p4", 2)];
  it("맡은 차례대로 나눈다", () => {
    expect(states(jobRows(portView({ jobs, goods: { fish: 9 } })))).toEqual(["a:ready", "b:ready", "c:gather1"]);
    expect(states(jobRows(portView({ jobs, goods: { fish: 5 } })))).toEqual(["a:ready", "b:gather1", "c:gather0"]);
  });
  it("맡은 차례가 뒤라도 다 채울 수 있는 의뢰가 먼저 갖는다. 남은 것은 모자란 의뢰의 몫이다", () => {
    const two = [want("a", "p2", 4), want("b", "p2", 2)];
    expect(states(jobRows(portView({ jobs: two, goods: { fish: 2 } })))).toEqual(["a:gather0", "b:ready"]);
    expect(states(jobRows(portView({ jobs: two, goods: { fish: 3 } })))).toEqual(["a:gather1", "b:ready"]);
    expect(states(jobRows(portView({ jobs: two, goods: { fish: 5 } })))).toEqual(["a:ready", "b:gather1"]);
    expect(states(jobRows(seaView({ jobs: two, goods: { fish: 2 } })))).toEqual(["b:ready", "a:gather0"]);
    expect(states(jobRows(seaView({ jobs: [want("a", "p2", 4), want("b", "p3", 2)], goods: { fish: 3 } })))).toEqual(["a:gather3", "b:gather0"]); // 가는 항구의 의뢰가 그래도 먼저다
  });
  it("바다에서는 가는 항구의 의뢰가 먼저 갖는다", () => {
    expect(states(jobRows(seaView({ jobs, goods: { fish: 4 } })))).toEqual(["b:ready", "a:gather0", "c:gather0"]);
  });
  it("정박 중이면 그 항구의 의뢰가 먼저 갖는다", () => {
    expect(states(jobRows(portView({ jobs: [want("a", "p3", 4), want("b", "p1", 4)], goods: { fish: 4 } })))).toEqual(["b:hand", "a:gather0"]);
  });
  it("기준 항구를 주면 거기로 간다고 보고 나눈다. 정박한 항구에서 건넬 수 있는 것은 그대로다", () => {
    const v = portView({ jobs: [want("a", "p1", 4), want("b", "p2", 4)], goods: { fish: 4 } });
    expect(states(jobRows(v))).toEqual(["a:hand", "b:gather0"]);
    expect(states(jobRows(v, "p2"))).toEqual(["a:hand", "b:ready"]);
  });
  it("한 항구에 둘인데 한 몫뿐이면 둘 다 건넬 수 있고, 하나만 된다고 표시한다", () => {
    const two = [want("a", "p1", 3), want("b", "p1", 4)];
    expect(states(jobRows(portView({ jobs: two, goods: { fish: 6 } })))).toEqual(["a:hand?", "b:hand?"]);
    expect(states(jobRows(portView({ jobs: two, goods: { fish: 7 } })))).toEqual(["a:hand", "b:hand"]);
    expect(states(jobRows(portView({ jobs: two, goods: { fish: 3 } })))).toEqual(["a:hand", "b:gather0"]);
    expect(states(jobRows(portView({ jobs: [two[0], want("b", "p1", 4, { good: "salt" })], goods: { fish: 3, salt: 4 } })))).toEqual(["a:hand", "b:hand"]); // 다른 물건끼리는 상관없다
  });
});

describe("jobsAt: 그 항구로 가면 할 의뢰", () => {
  it("끝낼 것, 모자란 것, 현상금의 차례다. 같으면 맡은 차례고 심부름은 끝낼 것 가운데 맨 뒤다", () => {
    const jobs = [hunt, want("s", "p2", 3, { good: "tea" }), job({ id: "x", to: "p3" }), job({ id: "a" }), want("c", "p2", 2)];
    const v = portView({ jobs, errand, goods: { fish: 2 } });
    expect(states(jobsAt(v, "p2"))).toEqual(["a:carry", "c:ready", "e:carry", "s:gather0", "h:hunt"]);
    expect(states(jobsAt(v, "p3"))).toEqual(["x:carry"]); expect(jobsAt(v, "p4")).toEqual([]);
  });
  it("그리로 간다고 보고 물건을 나눈다", () => {
    const v = portView({ jobs: [want("a", "p3", 4), want("b", "p2", 4)], goods: { fish: 4 } });
    expect(states(jobsAt(v, "p2"))).toEqual(["b:ready"]); expect(states(jobsAt(v, "p3"))).toEqual(["a:ready"]);
  });
  it("한 항구에서 둘을 찾는데 한 몫뿐이면 하나만 끝낼 수 있다", () => {
    expect(states(jobsAt(portView({ jobs: [want("a", "p2", 4), want("b", "p2", 4)], goods: { fish: 4 } }), "p2"))).toEqual(["a:ready", "b:gather0"]);
  });
});

describe("dueAt: 그 항구에 닿으면 끝낼 수 있는 것", () => {
  it("모자란 의뢰와 현상금은 뺀다. 심부름은 맨 뒤", () => {
    const v = portView({ jobs: [hunt, job({ id: "a" }), want("s", "p2", 3, { good: "tea" }), want("c", "p2", 2), job({ id: "b", kind: "ride", to: "p3" })], errand, goods: { fish: 2 } });
    expect(states(dueAt(v, "p2"))).toEqual(["a:carry", "c:ready", "e:carry"]); expect(states(dueAt(v, "p3"))).toEqual(["b:carry"]); expect(dueAt(v, "p4")).toEqual([]);
    expect(states(dueAt(seaView({ jobs: [job({ id: "a" })] }), "p2"))).toEqual(["a:carry"]);
  });
  it("한 몫뿐인 물건으로 둘을 끝낸다고 하지 않는다", () => { expect(states(dueAt(seaView({ jobs: [want("a", "p2", 4), want("b", "p2", 4)], goods: { fish: 4 } }), "p2"))).toEqual(["a:ready"]); });
});

it("dueAt: 앞서 맡은 의뢰에는 모자라도, 뒤의 것을 채울 수 있으면 끝낼 수 있다. 입항하면 그대로 건넬 수 있다", () => {
  const jobs = [want("a", "p2", 4), want("b", "p2", 2)], goods = { fish: 2 };
  expect(states(dueAt(portView({ jobs, goods }), "p2"))).toEqual(["b:ready"]); expect(states(dueAt(seaView({ jobs, goods }), "p2"))).toEqual(["b:ready"]);
});

describe("lowMemo: 시세가 가장 낮던 항구", () => {
  const seen = (memos: Record<string, { n: number; sell: Counts }>, v: View = portView({ arrivals: 5 })): View => ({ ...v, ports: v.ports.map((p) => ({ ...p, memo: memos[p.id] ?? null })) });
  /** 지금 항구의 파는 값을 정한다. */
  const here = (v: View, sell: number): View => ({ ...v, port: v.port && { ...v.port, goods: v.port.goods.map((g) => (g.good === "fish" ? { ...g, buy: sell + 3, sell } : g)) } });
  it("본 적이 없으면 null", () => {
    expect(lowMemo(seaView(), "fish")).toBeNull();
    expect(lowMemo(seen({ p2: { n: 3, sell: { salt: 9 } } }, seaView()), "fish")).toBeNull();
  });
  it("가장 낮은 곳. 같으면 더 최근에 본 곳", () => {
    const at = seaView({ arrivals: 5 });
    expect(lowMemo(seen({ p2: { n: 4, sell: { fish: 30 } }, p3: { n: 1, sell: { fish: 12 } } }, at), "fish")).toEqual({ to: "p3", n: 1 });
    expect(lowMemo(seen({ p2: { n: 1, sell: { fish: 12 } }, p3: { n: 4, sell: { fish: 12 } }, p4: { n: 2, sell: { fish: 12 } } }, at), "fish")).toEqual({ to: "p3", n: 4 });
  });
  it("정박 중이면 그 항구는 옛 기록이 아니라 지금 파는 값으로 견준다", () => {
    const v = seen({ p1: { n: 1, sell: { fish: 2 } }, p2: { n: 4, sell: { fish: 20 } } });
    expect(lowMemo(here(v, 25), "fish")).toEqual({ to: "p2", n: 4 });
    expect(lowMemo(here(v, 20), "fish")).toEqual({ to: "p1", n: 5 });
  });
});

describe("alertsOf: 단추에 붙는 알림", () => {
  const mate = (over: Partial<Mate>): Mate => ({ id: "star", aboard: true, mood: 3, sailed: 0, tale: 0, ...over });
  it("평소에는 없다", () => { expect(alertsOf(portView({ hull: RULES.hullMax, crew: [mate({})], jobs: [want("a", "p1", 2)], goods: { fish: 1 } }))).toEqual({ jobs: false, hull: false, mates: false, dream: false }); });
  it("지금 건넬 수 있는 의뢰", () => {
    expect(alertsOf(portView({ jobs: [want("a", "p1", 2)], goods: { fish: 2 } })).jobs).toBe(true);
    expect(alertsOf(seaView({ jobs: [want("a", "p2", 2)], goods: { fish: 2 } })).jobs).toBe(false);
  });
  it("선체가 절반 아래", () => {
    expect(alertsOf(portView({ hull: RULES.hullMax / 2 })).hull).toBe(false); expect(alertsOf(seaView({ hull: RULES.hullMax / 2 - 1 })).hull).toBe(true);
  });
  it("지금 탄 선원의 사기가 0. 내린 사람은 세지 않는다", () => {
    expect(alertsOf(portView({ crew: [mate({ mood: 0 })] })).mates).toBe(true); expect(alertsOf(portView({ crew: [mate({ mood: 0, aboard: false })] })).mates).toBe(false);
  });
});
