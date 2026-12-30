import { describe, expect, it } from "vitest";
import { CATALOG } from "../../shared/content";
import { addFar, addFog, addOff, addPeople, type Charted, goodsAt, makeSea, neighbors, newGame, reach } from "../../shared/game/sea";
import { FAR_GOODS, OFF_GOODS, PARTS, RULES } from "../../shared/game/rules";
import { gameSchema, type Cell, type PartId, type Sea } from "../../shared/schema";
import { testCatalog as cat } from "../helpers/catalog";
import seas from "../helpers/near-seas.json";
import { game } from "../helpers/game";

const seeds = Array.from({ length: 1000 }, (_, i) => i * 7919 + 1);
const shopParts = (Object.keys(PARTS) as PartId[]).filter((p) => PARTS[p].shop && ["sail", "hold"].includes(PARTS[p].slot)).sort();

describe("바다 만들기", () => {
  // near-seas.json은 안개 해역이 생기기 전(5ad38a9)에 적어 둔 바다다. 다시 만들지 않는다.
  it("가까운 바다는 1단계와 한 글자도 다르지 않다", () => {
    seas.forEach(({ seed, sea }, i) => {
      const now = makeSea(seed, cat, i % 2 ? ["f1", "f3"] : []);
      expect({
        ports: now.ports.map(({ region: _r, deals: _d, owner: _o, crew: _c, ships: _s, ...p }) => p), routes: now.routes,
        discoveries: now.discoveries.map(({ region: _r, ...d }) => d),
      }).toEqual(sea);
    });
  });

  it("같은 씨앗은 같은 바다, 다른 씨앗은 대개 다른 바다", () => {
    expect(makeSea(5, cat, [])).toEqual(makeSea(5, cat, []));
    const kinds = new Set(seeds.slice(0, 50).map((s) => JSON.stringify(makeSea(s, cat, []))));
    expect(kinds.size).toBeGreaterThan(45);
  });

  it("항구 넷, 발견물 넷이 서로 다른 칸에 있다", () => {
    for (const s of seeds) {
      const sea = makeSea(s, cat, []);
      expect(new Set(sea.ports.map((p) => p.id)).size).toBe(4);
      expect(new Set(sea.discoveries.map((d) => d.id)).size).toBe(4);
      const cells = [...sea.ports, ...sea.discoveries].map((x) => x.cell.join(","));
      expect(new Set(cells).size).toBe(8);
      for (const { cell: [x, y] } of [...sea.ports, ...sea.discoveries]) {
        expect(Number.isInteger(x) && x >= 0 && x < 8 && Number.isInteger(y) && y >= 0 && y < 6).toBe(true);
      }
    }
  });

  it("모든 항구에 닿고 항구마다 뱃길이 2~3개다", () => {
    for (const s of seeds) {
      const sea = makeSea(s, cat, []);
      const keys = sea.routes.map(([a, b]) => [a, b].sort().join("-"));
      expect(new Set(keys).size).toBe(keys.length);
      const seen = new Set([sea.ports[0].id]);
      for (const id of seen) for (const n of neighbors(sea, id)) seen.add(n);
      expect(seen.size).toBe(4);
      for (const p of sea.ports) {
        const n = neighbors(sea, p.id);
        expect(n).not.toContain(p.id);
        expect(n.length).toBeGreaterThanOrEqual(2);
        expect(n.length).toBeLessThanOrEqual(3);
      }
    }
  });

  it("특산은 글의 것이고, 어느 특산이든 그것을 찾는 다른 항구가 있다", () => {
    for (const s of seeds) {
      const sea = makeSea(s, cat, []);
      for (const p of sea.ports) {
        expect(p.specials).toEqual(cat.ports.find((t) => t.id === p.id)?.specials);
        expect(new Set([...p.specials, ...p.wants]).size).toBe(5);
        for (const good of p.specials) {
          expect(sea.ports.some((o) => o.id !== p.id && o.wants.includes(good)), `씨앗 ${s} ${p.id} ${good}`).toBe(true);
        }
      }
    }
  });

  it("항구마다 부품 셋을 팔고, 상점 부품 여섯이 모두 어딘가에 있다", () => {
    for (const s of seeds) {
      const sea = makeSea(s, cat, []);
      for (const p of sea.ports) expect(new Set(p.yard).size).toBe(3);
      expect([...new Set(sea.ports.flatMap((p) => p.yard))].sort()).toEqual(shopParts);
    }
  });

  it("도감에 없는 발견물이 먼저 나온다", () => {
    for (const s of seeds.slice(0, 200)) {
      const four = makeSea(s, cat, ["f1", "f3", "f5", "f7"]).discoveries.map((d) => d.id).sort();
      expect(four).toEqual(["f2", "f4", "f6", "f8"]);
      const two = makeSea(s, cat, ["f1", "f2", "f3", "f4", "f5", "f6"]).discoveries.map((d) => d.id);
      expect(two).toContain("f7");
      expect(two).toContain("f8");
      expect(two).toHaveLength(4);
    }
  });

  it("후보마다 골고루 뽑힌다", () => {
    const n: Record<string, number> = {};
    for (const s of seeds) for (const p of makeSea(s, cat, []).ports) n[p.id] = (n[p.id] ?? 0) + 1;
    for (const p of cat.ports.filter((x) => x.region === undefined)) expect(n[p.id]).toBeGreaterThan(450);
  });
});

it("이웃은 양쪽에서 같고 정렬되어 있다", () => {
  const { sea } = game();
  expect(neighbors(sea, "p2")).toEqual(["p1", "p3", "p4"]);
  expect(neighbors(sea, "p3")).toEqual(["p2", "p4"]);
  expect(neighbors(sea, "없음")).toEqual([]);
});

it("새 게임", () => {
  const g = newGame(11, cat, []);
  expect(gameSchema.parse(g)).toEqual(g);
  expect(g.sea).toEqual(addPeople(addFog(makeSea(11, cat, []), 11, cat, []), 11));
  expect(g.place).toEqual({ at: "port", port: g.sea.ports[0].id, bought: {}, errandTaken: false });
  expect(g).toMatchObject({
    seed: 11, rolls: 0, revision: 0, money: RULES.start.money, supply: RULES.start.supply, goods: {}, hull: 10, grade: 1, ship: "plain", crew: [], rep: { blue: 0, lamp: 0, red: 0 },
    parts: { sail: "sail-plain", hold: "hold-plain", plate: "plate-plain", gun: "gun-plain", owned: ["sail-plain", "hold-plain", "plate-plain", "gun-plain"] },
    tailwindMs: 0, arrivals: 0, memo: {}, rumors: [], jobs: [], errand: null, found: [], met: [], helpers: [], log: [], fog: "no",
  });
  for (const p of g.sea.ports) {
    expect(g.offers[p.id]).toEqual([]);
    expect(Object.keys(g.market[p.id]).sort()).toEqual([...p.deals].sort());
    for (const good of p.deals) expect(g.market[p.id][good]).toEqual({ flow: 1, steps: 0 });
  }
});

describe("지도 밖", () => {
  const ids = CATALOG.discoveries.filter((d) => d.region === "off").map((d) => d.id), OFF: readonly string[] = OFF_GOODS;
  const gap = (a: Cell, b: Cell) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
  const offOf = (sea: Sea) => ({ ports: sea.ports.filter((p) => p.region === "off"), spots: sea.discoveries.filter((d) => d.region === "off") });
  /** 앞 선장이 이름을 적은 곳 n개. 실제로 물려받는 모양처럼 앞 바다들에서 하나씩 이어 온다. */
  const keptOf = (seed: number, n: number): Charted[] => {
    const kept: Charted[] = [];
    for (let k = 0; kept.length < n; k++) {
      const { spots } = offOf(newGame(seed * 31 + k, CATALOG, [], kept).sea), left = spots.filter((d) => !kept.some((x) => x.id === d.id));
      for (const d of left.slice(0, Math.min(3, n - kept.length))) kept.push({ id: d.id, cell: d.cell, name: "늦잠 섬", by: 1 });
    }
    return kept;
  };
  const cases = Array.from({ length: 1000 }, (_, i) => { const n = i % 7, kept = keptOf(i, n); return { seed: i * 7919 + 1, n, kept, g: newGame(i * 7919 + 1, CATALOG, [], kept) }; });

  it("앞의 세 해역은 그대로이고, 먼 바다의 항구만 뒤에 지도 밖의 물건 하나를 더 찾는다", () => {
    for (const { seed, kept, g } of cases.slice(0, 200)) {
      const before = addPeople(addFar(addFog(makeSea(seed, CATALOG, []), seed, CATALOG, []), seed, CATALOG, []), seed), now = addOff(before, seed, CATALOG, [], kept);
      expect(now).toEqual(g.sea); expect(addOff(now, seed, CATALOG, [], kept)).toBe(now);
      const extra: string[] = [];
      before.ports.forEach((p, i) => {
        if (p.region !== "far") { expect(now.ports[i]).toEqual(p); return; }
        const good = now.ports[i].wants.at(-1)!; extra.push(good);
        expect(now.ports[i]).toEqual({ ...p, wants: [...p.wants, good], deals: [...p.deals, good] });
      });
      expect(extra.filter((x) => x === "scale")).toHaveLength(2); expect(extra.filter((x) => x === "dew")).toHaveLength(2);
      expect(now.routes.slice(0, before.routes.length)).toEqual(before.routes); expect(now.discoveries.slice(0, before.discoveries.length)).toEqual(before.discoveries); expect(now.marks).toEqual(before.marks);
    }
  });
  it("항구 둘은 네 칸 넘게 떨어지고 지도 밖의 물건 둘이 다 난다. 다루는 것은 여섯, 찾는 것은 셋이다", () => {
    for (const { seed, g } of cases) {
      const { ports } = offOf(g.sea);
      expect(ports, `씨앗 ${seed}`).toHaveLength(2); expect(gap(ports[0].cell, ports[1].cell)).toBeGreaterThanOrEqual(4);
      expect(OFF_GOODS.every((x) => ports.some((p) => p.specials.includes(x)))).toBe(true);
      expect(ports.map((p) => [p.owner, p.crew, p.ships, p.yard.length])).toEqual([["lamp", null, [], 3], ["blue", null, [], 3]]);
      for (const p of ports) {
        expect(p.deals).toEqual([...OFF_GOODS, ...FAR_GOODS]); expect(new Set(p.wants).size).toBe(3); expect(p.wants.some((x) => p.specials.includes(x))).toBe(false);
        const lack = OFF_GOODS.filter((x) => !p.specials.includes(x)); expect(p.wants.slice(0, lack.length)).toEqual(lack);
        expect(g.offers[p.id]).toEqual([]); expect(Object.keys(g.market[p.id]).sort()).toEqual([...p.deals].sort());
      }
    }
  });
  it("물려받은 곳은 그 칸에 모두 있고, 새 곳은 수에 맞게 무엇과도 맞닿지 않는다", () => {
    for (const { seed, n, kept, g } of cases) {
      const { ports, spots } = offOf(g.sea), fresh = spots.slice(n);
      expect(spots.slice(0, n), `씨앗 ${seed}`).toEqual(kept.map(({ id, cell }) => ({ id, region: "off", cell })));
      expect(fresh).toHaveLength([4, 3, 3, 3, 2, 1, 0][n]); expect(new Set(spots.map((d) => d.id)).size).toBe(spots.length); expect(spots.every((d) => ids.includes(d.id))).toBe(true);
      for (const p of ports) for (const k of kept) expect(gap(p.cell, k.cell)).toBeGreaterThan(0);
      for (const d of fresh) for (const x of [...ports, ...spots.filter((o) => o !== d)]) expect(gap(d.cell, x.cell), `씨앗 ${seed} ${d.id}`).toBeGreaterThan(1);
      for (const { cell: [x, y] } of [...ports, ...spots]) expect(x >= 0 && x < 8 && y >= 0 && y < 6).toBe(true);
    }
  });
  it("도감에 없는 곳이 먼저 나온다", () => {
    for (let s = 0; s < 100; s++) {
      const known = [ids[s % 6], ids[(s + 1) % 6]], got = offOf(newGame(s, CATALOG, known).sea).spots.map((d) => d.id);
      expect(got.sort()).toEqual(ids.filter((x) => !known.includes(x)).sort());
    }
  });
  it("두 항구는 서로 이어지고, 저마다 다른 먼 바다의 항구 하나와 이어진다", () => {
    for (const { g } of cases) {
      const [a, b] = offOf(g.sea).ports.map((p) => p.id), far = g.sea.ports.filter((p) => p.region === "far").map((p) => p.id);
      const gates = [a, b].map((id) => neighbors(g.sea, id).filter((x) => far.includes(x)));
      expect([neighbors(g.sea, a).length, neighbors(g.sea, b).length]).toEqual([2, 2]); expect(neighbors(g.sea, a)).toContain(b); expect(gates.map((x) => x.length)).toEqual([1, 1]); expect(gates[0]).not.toEqual(gates[1]);
    }
  });
  it("4등급이면 모든 항구에 닿고, 그 아래면 지도 밖의 항구도 물건도 보이지 않는다", () => {
    for (const { g } of cases.slice(0, 200)) for (const grade of [1, 2, 3, 4] as const) {
      const at = { ...g, grade }, off = offOf(g.sea).ports.map((p) => p.id), seen = new Set([g.sea.ports[0].id]);
      for (const id of seen) for (const n of reach(at, id)) seen.add(n);
      if (grade === 4) expect(seen.size).toBe(g.sea.ports.length); else expect(off.some((id) => seen.has(id))).toBe(false);
      const goods = g.sea.ports.filter((p) => seen.has(p.id)).flatMap((p) => goodsAt(at, p.id));
      expect(goods.some((x) => OFF.includes(x))).toBe(grade === 4);
    }
  });
  it("같은 씨앗은 같은 지도 밖, 다른 씨앗은 대개 다른 지도 밖이다", () => {
    expect(newGame(5, CATALOG, [])).toEqual(newGame(5, CATALOG, []));
    expect(new Set(Array.from({ length: 50 }, (_, s) => JSON.stringify(offOf(newGame(s, CATALOG, []).sea)))).size).toBe(50);
  });
});
