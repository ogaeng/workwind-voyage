import { describe, expect, it } from "vitest";
import { CATALOG } from "../../shared/content/index";
import { fits, hintsFor } from "../../shared/game/clue";
import { rng } from "../../shared/game/rng";
import { FACTIONS, FAR_GOODS, FOG_GOODS, MARKS, PARTS, SHIPS } from "../../shared/game/rules";
import { addFar, addFog, addPeople, goodsAt, makeSea, newGame, reach, regionOf } from "../../shared/game/sea";
import { gameSchema, seaSchema, type Cell, type Game, type GoodId, type PartId, type Sea } from "../../shared/schema";
import { farCatalog as cat, farGame } from "../helpers/far";

const seeds = Array.from({ length: 1000 }, (_, i) => i * 7919 + 1);
const two = (s: number, codex: string[] = []): Sea => addFog(makeSea(s, cat, codex), s, cat, codex);
const three = (s: number, codex: string[] = []): Sea => addFar(two(s, codex), s, cat, codex);
const farPorts = (sea: Sea) => sea.ports.filter((p) => p.region === "far"), farIsles = (sea: Sea) => sea.discoveries.filter((d) => d.region === "far");
const grid: Cell[] = Array.from({ length: 48 }, (_, i): Cell => [i % 8, Math.floor(i / 8)]);
const mean = (xs: number[]): number => xs.reduce((a, b) => a + b, 0) / xs.length;
const FAR: readonly GoodId[] = FAR_GOODS, FOG: readonly GoodId[] = FOG_GOODS;

describe("먼 바다 만들기", () => {
  it("안개 해역이 없거나, 이미 있거나, 후보가 모자라면 받은 바다다", () => {
    const near = makeSea(5, cat, []), sea = two(5), done = three(5);
    expect(farPorts(done)).toHaveLength(4);
    expect(addFar(near, 5, cat, [])).toBe(near);
    expect(addFar(done, 5, cat, [])).toBe(done);
    expect(addFar(sea, 5, { ...cat, ports: cat.ports.slice(0, -3) }, [])).toBe(sea);
    expect(addFar(sea, 5, { ...cat, discoveries: cat.discoveries.slice(0, -5) }, [])).toBe(sea);
  });
  it("같은 인자는 같은 바다고, 받은 바다는 고치지 않는다", () => {
    const sea = two(5), before = JSON.stringify(sea);
    expect(addFar(sea, 5, cat, [])).toEqual(addFar(sea, 5, cat, []));
    expect(JSON.stringify(sea)).toBe(before);
    expect(new Set(seeds.slice(0, 50).map((s) => JSON.stringify(farPorts(three(s))))).size).toBeGreaterThan(45);
  });
  it("앞의 두 해역은 안개 항구가 먼 물건 하나씩을 더 찾는 것만 달라진다", () => {
    for (const s of seeds) {
      const old = two(s), sea = three(s), added: GoodId[] = [];
      old.ports.forEach((p, i) => {
        if (p.region === "near") { expect(sea.ports[i]).toEqual(p); return; }
        const good = sea.ports[i].wants[3];
        expect(sea.ports[i]).toEqual({ ...p, wants: [...p.wants, good], deals: [...p.deals, good] });
        added.push(good);
      });
      expect([...added].sort()).toEqual([...FAR_GOODS].sort());
      expect(sea.routes.slice(0, old.routes.length)).toEqual(old.routes);
      expect(sea.discoveries.slice(0, old.discoveries.length)).toEqual(old.discoveries);
    }
  });
  it("먼 항구 넷과 숨은 섬 여섯이 서로 다른 칸에 있고, 도감에 없는 섬이 먼저다", () => {
    for (const s of seeds) {
      const sea = three(s), ports = farPorts(sea), isles = farIsles(sea);
      expect([ports.length, isles.length, sea.ports.length]).toEqual([4, 6, 12]);
      expect(new Set([...ports, ...isles].map((x) => x.cell.join())).size).toBe(10);
      for (const [i, a] of ports.entries()) for (const b of ports.slice(i + 1)) expect(Math.max(Math.abs(a.cell[0] - b.cell[0]), Math.abs(a.cell[1] - b.cell[1])), `${s}`).toBeGreaterThan(1); // 항구끼리는 맞닿지 않는다
      expect(new Set([...sea.ports, ...sea.discoveries].map((x) => x.id)).size).toBe(28);
    }
    for (const s of seeds.slice(0, 100)) expect(farIsles(three(s, ["y1", "y2", "y3", "y4"])).some((d) => ["y1", "y2", "y3", "y4"].includes(d.id))).toBe(false);
  });
  it("먼 항구의 물건: 특산 둘, 찾는 것 셋, 안개와 먼 바다의 여덟을 모두 다룬다", () => {
    for (const s of seeds) {
      const ports = farPorts(three(s));
      for (const p of ports) {
        expect(p.specials).toEqual(cat.ports.find((t) => t.id === p.id)?.specials);
        expect(p.wants).toHaveLength(3);
        expect(new Set([...p.specials, ...p.wants]).size).toBe(5);
        expect(p.wants.some((g) => FOG.includes(g))).toBe(true);
        expect([...p.deals].sort()).toEqual([...FOG_GOODS, ...FAR_GOODS].sort());
      }
      for (const g of FAR_GOODS) {
        expect(ports.some((p) => p.specials.includes(g)), `씨앗 ${s} ${g} 특산`).toBe(true);
        expect(ports.some((p) => p.wants.includes(g)), `씨앗 ${s} ${g} 찾는 곳`).toBe(true);
      }
    }
  });
  it("먼 조선소는 상점 부품 셋씩을 고르게 판다", () => {
    const seen = new Map<PartId, number>();
    for (const s of seeds) for (const p of farPorts(three(s))) {
      expect(new Set(p.yard).size).toBe(3);
      for (const id of p.yard) { expect(PARTS[id].shop).toBe(true); seen.set(id, (seen.get(id) ?? 0) + 1); }
    }
    expect(seen.size).toBe(12);
    expect(Math.min(...seen.values())).toBeGreaterThan(800); // 고르면 1,000번씩
  });
  it("고리 하나와 다리 둘로 이어져 등급 3이면 모든 항구에 닿고, 가까운 바다와 바로 잇지 않는다", () => {
    let cross = 0;
    for (const s of seeds) {
      const sea = three(s), region = (id: string) => sea.ports.find((p) => p.id === id)!.region;
      const mine = sea.routes.filter(([a, b]) => region(a) === "far" || region(b) === "far");
      const inside = mine.filter(([a, b]) => region(a) === "far" && region(b) === "far"), bridges = mine.filter((r) => !inside.includes(r));
      expect(inside.length).toBeGreaterThanOrEqual(4); expect(inside.length).toBeLessThanOrEqual(6); cross += inside.length - 4;
      expect(new Set(inside.map((r) => [...r].sort().join())).size).toBe(inside.length);
      for (const p of farPorts(sea)) expect(inside.filter((r) => r.includes(p.id)).length).toBeGreaterThanOrEqual(2);
      expect(bridges).toHaveLength(2);
      const ends = bridges.map((r) => [...r].sort((a, b) => region(a).localeCompare(region(b)))); // far가 앞
      expect(ends.every(([a, b]) => region(a) === "far" && region(b) === "fog")).toBe(true);
      expect(new Set(ends.flat()).size).toBe(4);
      const seen = new Set([sea.ports[0].id]), todo = [sea.ports[0].id];
      while (todo.length > 0) { const at = todo.pop()!; for (const [a, b] of sea.routes) for (const [x, y] of [[a, b], [b, a]]) if (x === at && !seen.has(y)) { seen.add(y); todo.push(y); } }
      expect(seen.size).toBe(12);
    }
    expect(cross / 1000).toBeGreaterThan(0.9); expect(cross / 1000).toBeLessThan(1.1);
  });
  it("저장 형식에 맞는다", () => {
    for (const s of seeds.slice(0, 200)) { const sea = addPeople(three(s), s); expect(seaSchema.parse(sea)).toEqual(sea); }
    const g = newGame(7, cat, []);
    expect(gameSchema.parse(g)).toEqual(g);
    expect(Object.keys(g.market)).toHaveLength(12); expect(Object.keys(g.offers)).toHaveLength(12);
  });
  it("진짜 글로도 바다가 만들어진다", () => {
    for (const s of seeds.slice(0, 200)) { const sea = newGame(s, CATALOG, []).sea; expect([farPorts(sea).length, farIsles(sea).length]).toEqual([4, 6]); }
  });
});

describe("먼 바다의 사람", () => {
  it("주인은 푸른 돛 하나, 등대지기회 둘, 붉은 돛 하나고, 배를 둘씩 판다. 주점에 새 선원은 없다", () => {
    const first = new Set<string>();
    for (const s of seeds) {
      const ports = farPorts(addPeople(three(s), s));
      expect(FACTIONS.map((f) => ports.filter((p) => p.owner === f).length)).toEqual([1, 2, 1]);
      for (const p of ports) { expect(p.crew).toBeNull(); expect(new Set(p.ships).size).toBe(2); expect(p.ships).toHaveLength(2); }
      expect(new Set(ports.flatMap((p) => p.ships)).size).toBe(Object.keys(SHIPS).length);
      first.add(ports.map((p) => p.owner).join());
    }
    expect(first.size).toBe(12); // 넷을 세우는 모든 순서가 나온다
  });
  it("앞의 두 해역의 주인과 선원과 배는 먼 바다가 있든 없든 같다", () => {
    for (const s of seeds.slice(0, 300)) {
      const pick = (sea: Sea) => addPeople(sea, s).ports.filter((p) => p.region !== "far").map((p) => [p.id, p.owner, p.crew, p.ships]);
      expect(pick(three(s))).toEqual(pick(two(s)));
    }
  });
});

describe("등급", () => {
  const at = (grade: number, port: string): Game => farGame({ grade, place: { at: "port", port, bought: {}, errandTaken: false } });
  it("먼 바다의 항구와 물건은 등급 3부터다", () => {
    expect(reach(at(2, "q2"), "q2")).toEqual(["q1", "q3"]); expect(reach(at(3, "q2"), "q2")).toEqual(["q1", "q3", "z1"]);
    expect(goodsAt(at(2, "q2"), "q2").some((g) => FAR.includes(g))).toBe(false); expect(goodsAt(at(3, "q2"), "q2")).toContain("amber");
    expect([regionOf(farGame().sea, "q2", "z1"), regionOf(farGame().sea, "z1"), regionOf(farGame().sea, "p1", "q1")]).toEqual(["far", "far", "fog"]);
  });
});

describe("이야기와 칸", () => {
  const ports = [{ id: "a", cell: [2, 2] as Cell }, { id: "b", cell: [6, 3] as Cell }];
  const marks = grid.map(([x]) => (x === 0 ? ("reef" as const) : null));
  const ok = (h: Parameters<typeof fits>[0]): string[] => grid.filter((c) => fits(h, ports, marks, c)).map((c) => c.join());
  it("아무 이야기도 없으면 항구가 없는 칸이 모두 맞는다", () => { expect(ok({})).toHaveLength(46); expect(ok({})).not.toContain("2,2"); });
  it("방향은 항구를 지나는 두 줄을 끼고 잰다. 위가 북쪽이다", () => {
    expect(ok({ dir: { port: "a", side: "nw" } })).toEqual(["0,0", "1,0", "2,0", "0,1", "1,1", "2,1", "0,2", "1,2"]);
    expect(ok({ dir: { port: "a", side: "ne" } })).toHaveLength(17); expect(ok({ dir: { port: "b", side: "se" } })).toEqual(["7,3", "6,4", "7,4", "6,5", "7,5"]);
    expect(ok({ dir: { port: "a", side: "sw" } })).toHaveLength(11);
  });
  it("거리는 가로와 세로 가운데 큰 쪽이다: 둘까지 가깝고, 셋과 넷은 조금 멀고, 다섯부터 아주 멀다", () => {
    expect(ok({ dist: { port: "a", band: 0 } })).toHaveLength(24);
    for (const c of ok({ dist: { port: "a", band: 1 } })) { const [x, y] = c.split(",").map(Number); expect([3, 4]).toContain(Math.max(Math.abs(x - 2), Math.abs(y - 2))); }
    expect(ok({ dist: { port: "a", band: 2 } })).toEqual(grid.filter(([x]) => x === 7).map((c) => c.join()));
  });
  it("표시까지 셋이 모두 맞아야 한다. 모르는 항구의 이야기는 어디에도 안 맞는다", () => {
    expect(ok({ mark: "reef" })).toHaveLength(6); expect(ok({ mark: "mist" })).toEqual([]);
    expect(ok({ dir: { port: "a", side: "nw" }, dist: { port: "a", band: 0 }, mark: "reef" })).toEqual(["0,0", "0,1", "0,2"]);
    expect(ok({ dir: { port: "없음", side: "nw" } })).toEqual([]); expect(ok({ dist: { port: "없음", band: 0 } })).toEqual([]);
  });
});

describe("섬마다의 이야기", () => {
  const all = seeds.map((s) => { const sea = three(s); return { s, ports: farPorts(sea), isles: farIsles(sea), marks: sea.marks }; });
  const count = (x: (typeof all)[number], h: Parameters<typeof fits>[0]): number => grid.filter((c) => fits(h, x.ports, x.marks, c)).length;
  it("답이 되는 칸은 늘 맞고, 셋을 겹치면 둘 이하만 남는다", () => {
    for (const x of all) for (const d of x.isles) {
      const h = d.hint!;
      expect(fits(h, x.ports, x.marks, d.cell), `씨앗 ${x.s} ${d.id}`).toBe(true);
      expect(count(x, h), `씨앗 ${x.s} ${d.id}`).toBeLessThanOrEqual(2);
      expect(x.marks[d.cell[0] + d.cell[1] * 8]).toBe(h.mark);
    }
  });
  it("하나면 열여섯 칸쯤, 둘이면 다섯 칸쯤으로 좁혀진다", () => {
    const one = all.flatMap((x) => x.isles.map((d) => count(x, { dir: d.hint!.dir }))), both = all.flatMap((x) => x.isles.map((d) => count(x, { dir: d.hint!.dir, dist: d.hint!.dist })));
    expect(mean(one)).toBeGreaterThan(13); expect(mean(one)).toBeLessThan(18);
    expect(mean(both)).toBeGreaterThan(4); expect(mean(both)).toBeLessThan(6.5);
    expect(both.filter((n) => n < 2).length / both.length).toBeLessThan(0.05);
  });
  it("해도의 표시는 마흔여덟 칸에 열여덟에서 스물여섯, 종류마다 셋 이상이고 항구에는 없다", () => {
    for (const x of all) {
      expect(x.marks).toHaveLength(48);
      const n = x.marks.filter((m) => m !== null).length;
      expect(n, `씨앗 ${x.s}`).toBeGreaterThanOrEqual(18); expect(n, `씨앗 ${x.s}`).toBeLessThanOrEqual(26);
      for (const m of MARKS) expect(x.marks.filter((k) => k === m).length, `씨앗 ${x.s} ${m}`).toBeGreaterThanOrEqual(3);
      for (const p of x.ports) expect(x.marks[p.cell[0] + p.cell[1] * 8]).toBeNull();
    }
  });
  it("표시만 보고는 섬을 짐작할 수 없다: 섬이 아닌 칸에도 고르게 있다", () => {
    const share = mean(all.map((x) => x.marks.filter((m, i) => m !== null && !x.isles.some((d) => d.cell[0] + d.cell[1] * 8 === i)).length));
    expect(share).toBeGreaterThan(12);
  });
  it("같은 난수면 같은 이야기고, 섬의 순서대로다", () => {
    const [x] = all, cells = x.isles.map((d) => d.cell), out = hintsFor(x.ports, cells, rng(3));
    expect(hintsFor(x.ports, cells, rng(3))).toEqual(out);
    expect(out.hints).toHaveLength(6);
    out.hints.forEach((h, i) => expect(fits(h, x.ports, out.marks, cells[i])).toBe(true));
  });
});
