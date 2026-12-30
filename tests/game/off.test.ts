import { describe, expect, it } from "vitest";
import { applyAction } from "../../shared/game/act";
import { canDrop, dropGoods, shardsOf } from "../../shared/game/off";
import { moveMarket } from "../../shared/game/market";
import { rng } from "../../shared/game/rng";
import { OFF_GOODS, RULES } from "../../shared/game/rules";
import { capacity, upgrade, usedCells } from "../../shared/game/ship";
import type { Action, Game, GoodId, Job } from "../../shared/schema";
import { atFar, farSea } from "../helpers/far";
import { captain, event } from "../helpers/game";
import { atOff, offCatalog as cat, offGame, offSea } from "../helpers/off";

const act = (g: Game, a: Action, now = 9): Game => applyAction(g, a, g.revision, { cat, now });
const kin = (...f: ("blue" | "lamp" | "red")[]) => captain({ kin: f });

describe("옛 해도 조각", () => {
  it("먼 바다의 섬은 둘까지, 안개 해역의 발견물은 하나만, 한식구는 하나만 센다", () => {
    const n = (found: string[], c = captain()) => shardsOf(atFar("z1", { found, captain: c }));
    expect(n([])).toEqual({ far: 0, fog: false, kin: false, n: 0 });
    expect(n(["f1", "f2", "f3"])).toEqual({ far: 0, fog: false, kin: false, n: 0 }); // 가까운 바다의 것은 들지 않는다
    expect(n(["y1"])).toEqual({ far: 1, fog: false, kin: false, n: 1 });
    expect(n(["y1", "y2", "y3", "y4"])).toEqual({ far: 2, fog: false, kin: false, n: 2 });
    const fog = atFar("z1").sea.discoveries.filter((d) => d.region === "fog").map((d) => d.id);
    expect(n(fog.slice(0, 3))).toEqual({ far: 0, fog: true, kin: false, n: 1 });
    expect(n(["y2", fog[1], "y1"], kin("blue", "red"))).toEqual({ far: 2, fog: true, kin: true, n: 4 });
  });
  it("지도 밖에서 찾은 곳은 조각이 아니다", () => expect(shardsOf(offGame({ found: ["rapids", "shadow"] })).n).toBe(0));
  it("늘어난 그때만 일지에 한 줄 남는다. 이미 가진 것은 적지 않는다", () => {
    const lines = (g: Game) => g.log.filter((e) => e.k === "shard");
    // 못 찾은 섬의 칸에 닿아 찾는다
    const isle = atFar("z1").sea.discoveries.find((d) => d.id === "y1")!;
    const at = (found: string[]) => farSea("x-land", { from: "z1", to: "z1", explore: isle.cell, events: [event({ id: "x-land", state: "open" })] }, { found });
    const one = act(at([]), { type: "choose", event: 0, choice: 1 });
    expect(one.found).toEqual(["y1"]); expect(lines(one)).toEqual([{ k: "shard", got: 1, n: one.arrivals, at: 9 }]);
    expect(lines(act(at(["y2"]), { type: "choose", event: 0, choice: 1 }))).toMatchObject([{ got: 2 }]);
    expect(lines(act(at(["y2", "y3"]), { type: "choose", event: 0, choice: 1 }))).toEqual([]); // 셋째 섬은 조각이 아니다
    expect(lines(act(atFar("z1", { found: ["y1", "y2"], captain: kin("blue") }), { type: "supply", count: 1 }))).toEqual([]);
  });
  it("한식구가 된 그 행동에서 한 줄 남는다", () => {
    const near = RULES.rep.at.kin - 1, job: Job = { id: "z1-0-0", text: "zg", kind: "fetch", foe: null, from: "z1", to: "z1", good: "tea", count: 1, cells: 0, pay: 10, gift: null };
    const g = atFar("z1", { rep: { blue: 0, lamp: near, red: 0 }, goods: { tea: 1 }, jobs: [job] }), n = act(g, { type: "hand", job: job.id });
    expect(n.captain.kin).toEqual(["lamp"]); expect(n.log.filter((e) => e.k === "shard")).toMatchObject([{ got: 1 }]);
  });
});

describe("4등급 배", () => {
  const ready = (over: Partial<Game> = {}, port = "z1"): Game => atFar(port, { found: ["y1", "y2"], captain: kin("lamp"), money: 20_000, ...over });
  it("조각 셋과 16,000골드로 먼 바다의 조선소에서 올린다. 창고가 네 칸 는다", () => {
    const g = ready(), n = upgrade(g);
    expect(RULES.grade4Price).toBe(16_000); expect([n.grade, n.money]).toEqual([4, 4_000]);
    expect(capacity(n) - capacity(g)).toBe(4); expect([n.ship, n.parts]).toEqual([g.ship, g.parts]);
    expect(upgrade(ready({ money: 16_000 })).money).toBe(0);
  });
  it("조각이나 돈이 모자라거나, 먼 바다가 아니거나, 바다 위거나, 이미 4등급이면 그대로다", () => {
    for (const g of [ready({ found: ["y1"] }), ready({ captain: captain() }), ready({ money: 15_999 }), ready({}, "p1"), ready({}, "q1"), farSea("v1", {}, { found: ["y1", "y2"], captain: kin("lamp"), money: 20_000 }), atOff("starnet", { grade: 3, found: ["y1", "y2"], captain: kin("lamp") }), ready({ grade: 4 })]) expect(upgrade(g)).toBe(g);
  });
  it("올리면 지도 밖을 한 번 알리고, 보고 닫아도 난수의 차례는 그대로다", () => {
    const n = act(ready(), { type: "upgrade" });
    expect(n.off).toBe("new"); expect(n.log.slice(-2)).toMatchObject([{ k: "grade", grade: 4 }, { k: "off" }]);
    const seen = act(n, { type: "offSeen" });
    expect([seen.off, seen.rolls, seen.revision]).toEqual(["seen", n.rolls, n.revision + 1]);
    expect(act(seen, { type: "offSeen" })).toBe(seen); expect(act(seen, { type: "supply", count: 1 }).log.filter((e) => e.k === "off")).toHaveLength(1);
  });
});

describe("짐 내려 두기", () => {
  const goods = { tea: 3, wax: 2, wind: 1 };
  it("지도 밖의 항구에서 그 항구가 다루지 않는 짐만 내릴 수 있다", () => {
    const g = atOff("starnet", { goods });
    expect((["tea", "wax", "wind", "salt"] as GoodId[]).map((x) => canDrop(g, x))).toEqual([true, true, false, false]);
    for (const x of [atFar("z1", { goods }), atOff("p1", { goods }), offSea("o-napwind", {}, { goods })]) expect(canDrop(x, "tea")).toBe(false);
  });
  it("그 물건을 모두 내리고 돈은 받지 않는다. 맡은 의뢰는 남는다", () => {
    const job: Job = { id: "p1-1-0", text: "zg", kind: "fetch", foe: null, from: "p1", to: "p1", good: "tea", count: 2, cells: 0, pay: 90, gift: null };
    const g = atOff("starnet", { goods, jobs: [job] }), n = dropGoods(g, "tea");
    expect(n.goods).toEqual({ wax: 2, wind: 1 }); expect(n.money).toBe(g.money); expect(n.jobs).toEqual([job]); expect(usedCells(g) - usedCells(n)).toBe(3);
    expect({ ...n, goods: g.goods }).toEqual(g); expect(g.goods).toEqual(goods);
  });
  it("못 내리는 것이면 받은 그대로다. 행동으로도 같다", () => {
    const g = atOff("starnet", { goods });
    for (const x of ["wind", "salt"] as GoodId[]) { expect(dropGoods(g, x)).toBe(g); expect(act(g, { type: "drop", good: x })).toBe(g); }
    expect(act(g, { type: "drop", good: "wax" }).goods).toEqual({ tea: 3, wind: 1 });
  });
});

it("지도 밖이 있어도 앞의 세 해역의 시세는 지도 밖이 없을 때와 같다", () => {
  const off: readonly string[] = OFF_GOODS, g = offGame();
  const bare = { ...g, sea: { ...g.sea, ports: g.sea.ports.filter((p) => p.region !== "off").map((p) => ({ ...p, wants: p.wants.filter((x) => !off.includes(x)), deals: p.deals.filter((x) => !off.includes(x)) })) } };
  const plain = { ...bare, market: Object.fromEntries(bare.sea.ports.map((p) => [p.id, Object.fromEntries(p.deals.map((x) => [x, { flow: 1, steps: 0 }]))])) };
  for (let s = 0; s < 50; s++) {
    const a = moveMarket({ ...g, rolls: s }, "z1", rng(s)), b = moveMarket({ ...plain, rolls: s }, "z1", rng(s));
    for (const p of plain.sea.ports) expect(a.market[p.id]).toMatchObject(b.market[p.id]);
    expect(a.market.starnet.scale?.flow).not.toBe(1); expect(a.market.z1.scale?.flow).not.toBe(1);
  }
});
