import { describe, expect, it } from "vitest";
import { applyAction, freshGame } from "../../shared/game/act";
import { choose, drawEvent } from "../../shared/game/events";
import { errandOf, fillOffers } from "../../shared/game/jobs";
import { addRumor, moveMarket, trade } from "../../shared/game/market";
import { rng } from "../../shared/game/rng";
import { FOG_GOODS, NEAR_GOODS, PARTS, RULES } from "../../shared/game/rules";
import { addFog, goodsAt, makeSea, reach, regionOf } from "../../shared/game/sea";
import { makeView } from "../../shared/game/view";
import { startVoyage } from "../../shared/game/voyage";
import type { Action, Game, GoodId, PartId, Voyage } from "../../shared/schema";
import { testCatalog as cat } from "../helpers/catalog";
import { MIN, event, fogGame } from "../helpers/game";

const seeds = Array.from({ length: 1000 }, (_, i) => i * 7919 + 1);
const isFog = (g: GoodId): boolean => (FOG_GOODS as readonly GoodId[]).includes(g);
const at = (port: string, over: Partial<Game> = {}): Game => fogGame({ place: { at: "port", port, bought: {}, errandTaken: false }, ...over });
const view = (g: Game) => makeView(g, { cat, blowing: false, codex: [], notices: [], problem: null });
const act = (g: Game, a: Action) => applyAction(g, a, g.revision, { cat, now: 1 });
const voyage = (g: Game): Voyage => { if (g.place.at !== "sea") throw new Error("바다가 아니다"); return g.place.voyage; };
const sail = (from: string, to: string, over: Partial<Game> = {}, v: Partial<Voyage> = {}): Game =>
  fogGame({ place: { at: "sea", voyage: { from, to, lengthMs: 18 * MIN, sailedMs: 9 * MIN, short: false, fight: null, events: [event({ state: "open" })], ...v } }, ...over });

describe("안개 해역 만들기", () => {
  it("이미 있거나 후보가 모자라면 받은 바다다", () => {
    const sea = addFog(makeSea(5, cat, []), 5, cat, []);
    expect(addFog(sea, 5, cat, [])).toBe(sea);
    const near = makeSea(5, cat, []);
    expect(addFog(near, 5, { ...cat, ports: cat.ports.filter((p) => p.region === undefined) }, [])).toBe(near);
    expect(addFog(near, 5, { ...cat, discoveries: cat.discoveries.slice(0, -5) }, [])).toBe(near);
  });
  it("같은 인자는 같은 바다고, 받은 바다는 고치지 않는다", () => {
    const near = makeSea(5, cat, []), before = JSON.stringify(near);
    expect(addFog(near, 5, cat, [])).toEqual(addFog(near, 5, cat, []));
    expect(JSON.stringify(near)).toBe(before);
    expect(new Set(seeds.slice(0, 50).map((s) => JSON.stringify(addFog(makeSea(s, cat, []), s, cat, []).ports.slice(4)))).size).toBeGreaterThan(45);
  });
  it("가까운 바다는 안개 물건 하나씩만 는다", () => {
    for (const s of seeds) {
      const near = makeSea(s, cat, []), sea = addFog(near, s, cat, []);
      const added = near.ports.map((p, i): GoodId => {
        const q = sea.ports[i], good = q.wants[3];
        expect(q).toEqual({ ...p, wants: [...p.wants, good], deals: [...p.deals, good] });
        return good;
      });
      expect([...added].sort()).toEqual([...FOG_GOODS].sort()); // 넷이 하나씩 나눠 찾는다
      expect(sea.routes.slice(0, near.routes.length)).toEqual(near.routes);
      expect(sea.discoveries.slice(0, 4)).toEqual(near.discoveries);
    }
  });
  it("안개 항구 넷과 발견물 여섯이 서로 다른 칸에 있다", () => {
    for (const s of seeds) {
      const sea = addFog(makeSea(s, cat, []), s, cat, []);
      const ports = sea.ports.slice(4), found = sea.discoveries.slice(4);
      expect([ports.length, found.length]).toEqual([4, 6]);
      expect([...ports, ...found].every((x) => x.region === "fog")).toBe(true);
      expect(new Set([...sea.ports, ...sea.discoveries].map((x) => x.id)).size).toBe(18);
      expect(new Set([...ports, ...found].map((x) => x.cell.join())).size).toBe(10);
      for (const { cell: [x, y] } of [...ports, ...found]) expect(Number.isInteger(x) && x >= 0 && x < 8 && Number.isInteger(y) && y >= 0 && y < 6).toBe(true);
    }
  });
  it("안개 항구의 물건: 특산 2, 찾는 것 3, 모두 8", () => {
    for (const s of seeds) {
      const ports = addFog(makeSea(s, cat, []), s, cat, []).ports.slice(4);
      for (const p of ports) {
        expect(p.specials).toEqual(cat.ports.find((t) => t.id === p.id)?.specials);
        expect(p.wants).toHaveLength(3);
        expect(new Set([...p.specials, ...p.wants]).size).toBe(5);
        expect(p.wants.some((g) => !isFog(g))).toBe(true);
        expect(new Set(p.deals).size).toBe(8);
        expect(p.deals).toHaveLength(8);
        for (const g of [...p.specials, ...p.wants]) expect(p.deals).toContain(g);
      }
      for (const g of FOG_GOODS) {
        expect(ports.some((p) => p.specials.includes(g)), `씨앗 ${s} ${g} 특산`).toBe(true);
        expect(ports.some((p) => p.wants.includes(g)), `씨앗 ${s} ${g} 찾는 곳`).toBe(true);
      }
    }
  });
  it("안개 조선소는 새 부품만 셋씩, 넷이 합치면 모두 있다", () => {
    const shop = (Object.keys(PARTS) as PartId[]).filter((p) => PARTS[p].shop && ["plate", "gun"].includes(PARTS[p].slot)).sort();
    for (const s of seeds) {
      const ports = addFog(makeSea(s, cat, []), s, cat, []).ports.slice(4);
      for (const p of ports) expect(new Set(p.yard).size).toBe(3);
      expect([...new Set(ports.flatMap((p) => p.yard))].sort()).toEqual(shop);
    }
  });
  it("넷을 고리로, 가까운 바다와는 서로 다른 항구끼리 두 길로 잇는다", () => {
    const extra = new Set<number>();
    for (const s of seeds) {
      const near = makeSea(s, cat, []), sea = addFog(near, s, cat, []);
      const added = sea.routes.slice(near.routes.length), fog = new Set(sea.ports.slice(4).map((p) => p.id));
      expect(new Set(sea.routes.map((r) => [...r].sort().join())).size).toBe(sea.routes.length);
      const inside = added.filter(([a, b]) => fog.has(a) && fog.has(b)), bridges = added.filter(([a, b]) => fog.has(a) !== fog.has(b));
      expect(inside.length + bridges.length).toBe(added.length);
      expect(bridges).toHaveLength(2);
      expect(new Set(bridges.flat()).size).toBe(4);
      for (const id of fog) expect(inside.filter((r) => r.includes(id)).length).toBeGreaterThanOrEqual(2);
      extra.add(inside.length);
    }
    expect([...extra].sort()).toEqual([4, 5, 6]);
  });
  it("도감에 없는 발견물이 먼저 나온다", () => {
    for (const s of seeds.slice(0, 200)) {
      const ids = addFog(makeSea(s, cat, []), s, cat, ["x1", "x2", "x3", "x4", "x5"]).discoveries.slice(4).map((d) => d.id);
      for (const id of ["x6", "x7", "x8", "x9", "x10"]) expect(ids).toContain(id);
    }
  });
});

describe("갈 수 있는 곳", () => {
  it("해역은 둘 가운데 더 먼 쪽이다", () => {
    const { sea } = fogGame();
    expect([regionOf(sea, "p1"), regionOf(sea, "q1"), regionOf(sea, "p1", "p2"), regionOf(sea, "p2", "q1"), regionOf(sea, "q1", "p2"), regionOf(sea, "q1", "q2")]).toEqual(["near", "fog", "near", "fog", "fog", "fog"]);
  });
  it("등급 2면 여덟 항구에 모두 닿고, 등급 1이면 가까운 넷뿐이다", () => {
    for (const s of seeds) for (const grade of [1, 2]) {
      const g = { ...freshGame(s, [], { cat, now: 0 }), grade };
      const seen = new Set([g.sea.ports[0].id]);
      for (const id of seen) for (const n of reach(g, id)) seen.add(n);
      expect(seen.size, `씨앗 ${s} 등급 ${grade}`).toBe(grade === 1 ? 4 : 8);
    }
  });
  it("정렬해 돌려주고, 등급 1은 안개로 떠날 수 없다", () => {
    expect(reach(at("p2"), "p2")).toEqual(["p1", "p3", "p4", "q1"]);
    expect(reach(at("p2", { grade: 1 }), "p2")).toEqual(["p1", "p3", "p4"]);
    expect(reach(at("p2"), "없음")).toEqual([]);
    const small = at("p2", { grade: 1 });
    expect(act(small, { type: "depart", to: "q1" })).toBe(small);
    expect(startVoyage(small, "q1", [])).toBe(small);
  });
  it("등급 1의 화면, 의뢰, 소문, 심부름에는 안개 해역이 없다", () => {
    for (let s = 0; s < 300; s++) {
      const r = rng(s);
      let g = at("p2", { grade: 1, goods: {}, arrivals: s });
      g = addRumor(fillOffers(g, "p2", cat, r), "p2", cat, r);
      for (const j of g.offers.p2) { expect(j.to).toMatch(/^p/); if (j.good !== null) expect(isFog(j.good)).toBe(false); if (j.gift?.kind === "goods") expect(isFog(j.gift.good)).toBe(false); expect(cat.jobs.find((t) => t.id === j.text)?.region).toBeUndefined(); }
      for (const x of g.rumors) { expect(x.port).toMatch(/^p/); expect(isFog(x.good)).toBe(false); }
      expect(errandOf(g)?.to).toMatch(/^p/);
      const v = JSON.stringify(view({ ...g, rumors: g.rumors.map((x) => ({ ...x, heard: true })) }));
      expect(v).not.toMatch(/"q\d"|"wax"|"bell"|"pearl"|"mirror"/);
    }
  });
  it("안개를 지나는 나르기와 손님은 길이가 긴 만큼 더 받는다", () => {
    const seen = new Set<string>();
    for (const from of ["p2", "q1"]) for (let s = 0; s < 400; s++) for (const j of fillOffers(at(from, { arrivals: s }), from, cat, rng(s)).offers[from]) {
      if (j.kind !== "carry" && j.kind !== "ride") continue;
      const fog = /^q/.test(from + j.to) || /^q/.test(j.to) ? 1.8 : 1, far = reach(at(from), from).includes(j.to) ? 1 : 1.6;
      expect(j.pay).toBe(Math.round((j.kind === "carry" ? 40 + 25 * j.cells : 80) * far * fog));
      seen.add(`${far}|${fog}`);
    }
    expect(seen).toEqual(new Set(["1|1", "1|1.8", "1.6|1.8"]));
  });
  it("안개 항구의 찾아오기는 그 항구에서 팔지 않는 물건이다", () => {
    let n = 0;
    for (const from of ["q1", "q2", "q3", "q4"]) for (let s = 0; s < 200; s++) for (const j of fillOffers(at(from, { arrivals: s }), from, cat, rng(s)).offers[from]) {
      if (j.kind !== "fetch") continue;
      n += 1; expect(goodsAt(at(from), from)).not.toContain(j.good);
    }
    expect(n).toBeGreaterThan(100);
  });
  it("등급 2라도 심부름은 같은 해역의 이웃에게 간다", () => {
    // 안개 항구가 이름순으로 앞서도 고르지 않는다.
    const g = at("p2", { goods: {} }), sea = JSON.parse(JSON.stringify(g.sea).replaceAll('"q1"', '"a1"')) as Game["sea"];
    expect(errandOf({ ...g, sea })?.to).toBe("p1");
    expect(errandOf(at("q1", { goods: {} }))?.to).toMatch(/^q/);
  });
  it("등급 2면 해도에 여덟 항구와 모든 뱃길이 있다", () => {
    const v = view(at("p2"));
    expect(v.ports.map((p) => [p.id, p.region])).toEqual([...["p1", "p2", "p3", "p4"].map((p) => [p, "near"]), ...["q1", "q2", "q3", "q4"].map((p) => [p, "fog"])]);
    expect(v.routes).toEqual(fogGame().sea.routes);
    expect(view(at("p2", { grade: 1 })).routes).toEqual(fogGame().sea.routes.slice(0, 5));
  });
  it("소문과 의뢰는 등급 2면 안개 항구도 가리킨다", () => {
    const tos = new Set<string>(), about = new Set<string>();
    for (let s = 0; s < 300; s++) {
      const r = rng(s), g = addRumor(fillOffers(at("q1", { arrivals: s }), "q1", cat, r), "q1", cat, r);
      for (const j of g.offers.q1) { tos.add(j.to); expect(j.kind).not.toBe("errand"); }
      for (const x of g.rumors) { about.add(x.port); expect(goodsAt(g, x.port)).toContain(x.good); }
    }
    for (const id of ["q2", "p1"]) { expect(tos).toContain(id); expect(about).toContain(id); }
  });
});

describe("항구가 다루는 물건", () => {
  it("등급 1에게는 가까운 바다의 여섯만 보인다", () => {
    expect(goodsAt(at("p1", { grade: 1 }), "p1")).toEqual([...NEAR_GOODS]);
    expect(goodsAt(at("p1"), "p1")).toEqual([...NEAR_GOODS, "wax"]);
    expect(goodsAt(at("p1"), "없음")).toEqual([]);
  });
  it("시장에는 그것만 있고, 없는 물건은 사고팔 수 없다", () => {
    const g = at("q1", { goods: { oil: 2, glass: 1 } });
    expect(view(g).port?.goods.map((x) => x.good)).toEqual(g.sea.ports[4].deals);
    for (const good of ["oil", "glass"] as const) { expect(trade(g, "buy", good, 1)).toBe(g); expect(trade(g, "sell", good, 1)).toBe(g); }
    expect(trade(g, "buy", "wax", 1).goods.wax).toBe(1);
    const small = at("p1", { grade: 1 });
    expect(trade(small, "buy", "wax", 1)).toBe(small);
  });
  it("떠날 때 적는 값도, 움직이는 시세도 그것만이다", () => {
    const g = act(at("q1"), { type: "depart", to: "q2" });
    expect(Object.keys(g.memo.q1.sell).sort()).toEqual([...fogGame().sea.ports[4].deals].sort());
    const m = moveMarket(at("q1"), "q1", rng(1)).market;
    for (const p of fogGame().sea.ports) expect(Object.keys(m[p.id]).sort()).toEqual([...p.deals].sort());
  });
});

describe("안개 항해", () => {
  it("18분에 보급 둘, 해역을 건너도 같다. 가까운 바다는 그대로다", () => {
    for (const [from, to, ms, supply] of [["q1", "q2", 18, 2], ["p2", "q1", 18, 2], ["q1", "p2", 18, 2], ["p1", "p2", 10, 1]] as const) {
      const g = startVoyage(at(from), to, []);
      expect([voyage(g).lengthMs, g.supply, voyage(g).short]).toEqual([ms * MIN, 5 - supply, false]);
      expect(view(at(from)).port?.departs.find((d) => d.to === to)).toEqual({ to, ms: ms * MIN, tailwindMs: 0, supply });
    }
  });
  it("보급이 하나라도 모자라면 느리다. 있는 것은 쓴다", () => {
    for (const supply of [0, 1]) {
      const g = startVoyage(at("q1", { supply }), "q2", []);
      expect([voyage(g).short, g.supply, voyage(g).lengthMs]).toEqual([true, 0, Math.round((18 * MIN) / RULES.shortSpeed)]);
      expect(view(at("q1", { supply })).port?.departs[0].ms).toBe(Math.round((18 * MIN) / RULES.shortSpeed));
    }
    expect(voyage(startVoyage(at("p1", { supply: 1 }), "p2", [])).short).toBe(false);
  });
  it("서로 다른 안개 사건 둘이 앞뒤에 하나씩 있다", () => {
    for (let s = 0; s < 300; s++) {
      const g = act(at("q1", { seed: s }), { type: "depart", to: "q2" }), { events, lengthMs } = voyage(g);
      expect(events).toHaveLength(2);
      const [a, b] = events.map((e) => e.atMs / lengthMs);
      expect(a >= 0.2 && a <= 0.4501 && b >= 0.5499 && b <= 0.8001, `${a} ${b}`).toBe(true);
      expect(events[0].id).not.toBe(events[1].id);
      for (const e of events) expect(cat.events.find((t) => t.id === e.id)?.region).toBe("fog");
      expect(g.met.slice(-2)).toEqual(events.map((e) => e.id));
    }
    const near = voyage(act(at("p1"), { type: "depart", to: "p2" })).events;
    expect(near).toHaveLength(1);
    expect(cat.events.find((t) => t.id === near[0].id)?.region).toBeUndefined();
  });
  it("안개 사건을 모두 최근에 만났어도 둘은 서로 다르다", () => {
    const met = cat.events.filter((e) => e.region === "fog").map((e) => e.id);
    for (let s = 0; s < 200; s++) {
      const { events } = voyage(act(at("q1", { seed: s, met }), { type: "depart", to: "q2" }));
      expect(events[0].id).not.toBe(events[1].id);
    }
  });
  it("수평선은 그 해역에 못 찾은 것이 있을 때만 나온다", () => {
    const kind = (id: string) => cat.events.find((e) => e.id === id)?.kind, r = rng(1);
    const kinds = (g: Game, region: "near" | "fog") => new Set(Array.from({ length: 300 }, () => kind(drawEvent(g, cat, r, { region, slot: 0, taken: [] }).id)));
    const nearDone = fogGame({ found: ["f1", "f2", "f3", "f4"] }), fogDone = fogGame({ found: ["x1", "x2", "x3", "x4", "x5", "x6"] });
    expect([kinds(nearDone, "near").has("horizon"), kinds(nearDone, "fog").has("horizon")]).toEqual([false, true]);
    expect([kinds(fogDone, "near").has("horizon"), kinds(fogDone, "fog").has("horizon")]).toEqual([true, false]);
  });
  it("찾는 것은 그 항해의 해역에 있는 것뿐이다", () => {
    for (let s = 0; s < 100; s++) {
      expect(choose(sail("q1", "q2"), cat, 0, 0, 1, rng(s)).found.every((id) => id.startsWith("x"))).toBe(true);
      expect(choose(sail("p1", "p2"), cat, 0, 0, 1, rng(s)).found.every((id) => id.startsWith("f"))).toBe(true);
    }
    // 이 해역에 남은 것이 없으면 다른 해역에 남아 있어도 돈이다.
    const g = choose(sail("p1", "p2", { found: ["f1", "f2", "f3", "f4"] }), cat, 0, 0, 1, () => 0);
    expect(g.found).toHaveLength(4);
    expect(g.money).toBe(5_000 + RULES.event.money.m);
  });
  it("두 사건을 모두 일지에 적는다", () => {
    const done = (id: string, choice: number) => event({ id, state: "done", choice, outcome: 0, got: { money: 25 } });
    const enter = (events: Voyage["events"]) => act(sail("q1", "q2", {}, { sailedMs: 18 * MIN, events }), { type: "enter" }).log.find((e) => e.k === "voyage");
    expect(enter([done("a1", 1), done("a2", 2)])).toMatchObject({ events: [{ id: "a1", choice: 1, got: { money: 25 } }, { id: "a2", choice: 2 }] });
    expect(enter([event({ id: "a1", state: "passed" }), done("a2", 2)])).toMatchObject({ events: [{ id: "a2" }] });
    expect(enter([done("a1", 1), event({ id: "b-red", state: "done", choice: 0, outcome: null })])).not.toHaveProperty("also");
  });
  it("안개 앞에 서는 데는 가까운 바다의 발견만 센다", () => {
    const g = (found: string[]) => act(at("p1", { found }), { type: "buy", good: "salt", count: 1 }).fog;
    expect([g(["f1", "f2", "f3", "x1", "x2"]), g(["f1", "f2", "f3", "f4"])]).toEqual(["no", "new"]);
  });
});
