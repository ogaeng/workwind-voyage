import { describe, expect, it } from "vitest";
import { CATALOG } from "../../shared/content/index";
import { freshGame } from "../../shared/game/act";
import { abandonJob, acceptJob, errandOf, fillOffers, handIn, settle, takeErrand } from "../../shared/game/jobs";
import { rng } from "../../shared/game/rng";
import { FAR_GOODS, FOG_GOODS, GOODS, NEAR_GOODS, RULES } from "../../shared/game/rules";
import { reach } from "../../shared/game/sea";
import type { Game, Job } from "../../shared/schema";
import { testCatalog as cat } from "../helpers/catalog";
import { atSea, game } from "../helpers/game";
import { atOff, offCatalog } from "../helpers/off";

const job = (over: Partial<Job> = {}): Job =>
  ({ id: "p1-0-0", text: "c1", kind: "carry", foe: null, from: "p1", to: "p2", good: null, count: 0, cells: 3, pay: 85, gift: null, ...over });
const offered = (jobs: Job[], over: Partial<Game> = {}): Game => game({ offers: { p1: jobs, p2: [], p3: [], p4: [] }, ...over });

describe("부탁 채우기", () => {
  it("두 개까지 채우고 있던 것은 남긴다", () => {
    const one = fillOffers(offered([job({ id: "옛것" })]), "p1", cat, rng(1));
    expect(one.offers.p1).toHaveLength(2);
    expect(one.offers.p1[0].id).toBe("옛것");
    expect(fillOffers(one, "p1", cat, rng(2))).toBe(one);
  });
  it("여덟 항해가 지난 의뢰는 새것으로 바뀐다. 같은 글이 바로 다시 나오지 않는다", () => {
    const old = [job({ id: "p1-4-0", text: "c1" }), job({ id: "p1-5-0", text: "g1", kind: "fetch" })];
    for (let s = 0; s < 50; s++) {
      expect(fillOffers(offered(old, { arrivals: 11 }), "p1", cat, rng(s)).offers.p1).toEqual(old);
      const next = fillOffers(offered(old, { arrivals: 12 }), "p1", cat, rng(s)).offers.p1;
      expect(next).toHaveLength(2); expect(next[0]).toBe(old[1]); expect(next[1].id).toBe("p1-12-0"); expect(next[1].text).not.toBe("c1");
    }
  });
  it("맡은 의뢰는 오래되어도 그대로다", () => {
    const mine = job({ id: "p1-0-0" }); expect(fillOffers(offered([], { arrivals: 40, jobs: [mine] }), "p1", cat, rng(1)).jobs).toEqual([mine]);
  });
  it("종류마다 정해진 삯과 칸을 갖는다", () => {
    const seen = new Set<string>();
    let gifts = 0;
    let total = 0;
    for (let s = 0; s < 1500; s++) {
      const g = fillOffers(game({ arrivals: 3 }), "p1", cat, rng(s));
      expect(g.offers.p1.map((j) => j.id)).toEqual(["p1-3-0", "p1-3-1"]);
      for (const j of g.offers.p1) {
        seen.add(j.kind);
        total += 1;
        expect(cat.jobs.find((t) => t.id === j.text)?.kind).toBe(j.kind);
        // p1의 이웃은 p2와 p4. p3은 두 번 가야 한다.
        const far = j.to === "p3" ? 1.6 : 1;
        if (j.kind === "carry") {
          expect([2, 3, 4]).toContain(j.cells);
          expect(j.pay).toBe(Math.round((40 + 25 * j.cells) * far));
          expect(j).toMatchObject({ from: "p1", good: null, count: 0 });
          expect(["p2", "p3", "p4"]).toContain(j.to);
        } else if (j.kind === "ride") {
          expect(j).toMatchObject({ from: "p1", cells: 1, pay: Math.round(80 * far), good: null, count: 0 });
          expect(["p2", "p3", "p4"]).toContain(j.to);
        } else {
          expect(j).toMatchObject({ kind: "fetch", foe: null, from: "p1", to: "p1", cells: 0 });
          expect(["salt", "fish"]).not.toContain(j.good);
          expect([2, 3, 4]).toContain(j.count);
          if (j.good !== null) expect(j.pay).toBe(Math.round(GOODS[j.good] * j.count * 1.8));
        }
        if (j.gift !== null) {
          gifts += 1;
          expect(j.gift.kind).not.toBe("part");
          if (j.gift.kind === "money" || j.gift.kind === "goods") expect(j.gift.size).toBe("m");
        }
      }
    }
    expect([...seen].sort()).toEqual(["carry", "fetch", "ride"]);
    expect(gifts / total).toBeGreaterThan(0.16);
    expect(gifts / total).toBeLessThan(0.24);
  });
});

describe("맡기와 그만두기", () => {
  it("맡으면 목록에서 옮겨 온다", () => {
    const g = acceptJob(offered([job()]), "p1-0-0");
    expect(g.jobs).toEqual([job()]);
    expect(g.offers.p1).toEqual([]);
  });
  it("세 개가 있거나 칸이 모자라거나 없는 것이면 그대로다", () => {
    const three = offered([job()], { jobs: [job({ id: "a", cells: 0 }), job({ id: "b", cells: 0 }), job({ id: "c", cells: 0 })] });
    expect(acceptJob(three, "p1-0-0")).toBe(three);
    const full = offered([job()], { goods: { salt: 8 } });
    expect(acceptJob(full, "p1-0-0")).toBe(full);
    const g = offered([job()]);
    expect(acceptJob(g, "없음")).toBe(g);
    const s = atSea({}, { offers: { p1: [job()] } });
    expect(acceptJob(s, "p1-0-0")).toBe(s);
  });
  it("그만두면 칸이 비고 돈은 그대로다. 바다에서도 된다", () => {
    const g = abandonJob(atSea({}, { jobs: [job()], errand: job({ id: "e", kind: "errand" }) }), "p1-0-0");
    expect(g).toMatchObject({ jobs: [], money: 120, errand: { id: "e" } });
    expect(abandonJob(g, "e").errand).toBeNull();
    expect(abandonJob(g, "없음")).toBe(g);
  });
});

describe("심부름", () => {
  it("빈 창고면 어느 항구에나 있다", () => {
    expect(errandOf(game())).toEqual({ id: "p1-0-errand", text: "errand", kind: "errand", foe: null, from: "p1", to: "p2", good: null, count: 0, cells: 4, pay: 45, gift: null });
    expect(errandOf(game({ place: { at: "port", port: "p3", bought: {}, errandTaken: false } }))?.to).toBe("p2");
  });
  it("짐이나 심부름이 있거나, 이번에 받았거나, 칸이 없거나, 바다면 없다", () => {
    expect(errandOf(game({ goods: { salt: 1 } }))).toBeNull();
    expect(errandOf(game({ goods: { salt: 0 } }))).not.toBeNull();
    expect(errandOf(game({ errand: job() }))).toBeNull();
    expect(errandOf(game({ place: { at: "port", port: "p1", bought: {}, errandTaken: true } }))).toBeNull();
    expect(errandOf(game({ supply: 9 }))).toBeNull();
    expect(errandOf(atSea())).toBeNull();
  });
  it("받으면 보급 하나를 함께 받는다. 그만두어도 다시 받지 못한다", () => {
    const g = takeErrand(game({ money: 0, supply: 0 }));
    expect(g).toMatchObject({ supply: 1, money: 0, errand: { kind: "errand", to: "p2" }, place: { errandTaken: true } });
    const left = abandonJob(g, "p1-0-errand");
    expect(takeErrand(left)).toBe(left);
    expect(takeErrand(game({ supply: 8 }))).toMatchObject({ supply: 8, errand: { cells: 4 } });
  });
  it("받은 정박에서 그만두면 받은 보급을 돌려준다. 떠난 뒤나 의뢰는 그대로다", () => {
    const g = takeErrand(game({ money: 0, supply: 0 }));
    expect(abandonJob(g, "p1-0-errand")).toMatchObject({ supply: 0, errand: null, place: { errandTaken: true } });
    expect(abandonJob({ ...g, supply: 0 }, "p1-0-errand").supply).toBe(0);
    const had = takeErrand(game({ supply: 2 })); // 원래 가진 것은 두고 심부름 몫만 뺀다
    expect([had.supply, abandonJob(had, "p1-0-errand").supply]).toEqual([3, 2]);
    expect(abandonJob(atSea({}, { errand: g.errand, supply: 1 }), "p1-0-errand").supply).toBe(1);
    const later = { ...g, arrivals: g.arrivals + 1, place: { at: "port" as const, port: "p1", bought: {}, errandTaken: false } }; // 다른 데 들렀다 같은 항구로 돌아옴
    expect(abandonJob(later, "p1-0-errand").supply).toBe(1);
    const both = { ...g, jobs: [job()] };
    expect(abandonJob(both, "p1-0-0")).toMatchObject({ supply: 1, jobs: [] });
  });
  it("심부름 짐으로 가득 차 받지 못한 보급은 돌려주지 않는다", () => {
    const g = takeErrand(game({ supply: 8 }));
    expect(abandonJob(g, g.errand!.id).supply).toBe(8);
    const old = { ...g, place: { at: "port" as const, port: "p1", bought: {}, errandTaken: true } };
    expect(abandonJob(old, g.errand!.id).supply).toBe(8);
  });
  it("빈손이어도 심부름으로 돈을 번다", () => {
    const g = takeErrand(game({ money: 0, supply: 0 }));
    expect(settle({ ...g, place: { at: "port", port: "p2", bought: {}, errandTaken: false } }, "p2", 5)).toMatchObject({ money: 45, errand: null });
  });
});

it("나와 있거나 얼마 전에 마친 글은 다시 나오지 않는다", () => {
  const done = (text: string) => ({ k: "job" as const, text, to: "p2", n: 1, at: 1 });
  for (let s = 0; s < 200; s++) {
    const g = fillOffers(game({ log: [done("c1"), done("r1")], offers: { p1: [], p2: [job({ id: "x", text: "g1" })], p3: [], p4: [] } }), "p1", cat, rng(s));
    for (const j of g.offers.p1) expect(["c2", "g2", "r2"]).toContain(j.text);
  }
});

describe("끝내기", () => {
  it("들어간 항구로 가던 것만 저절로 끝난다", () => {
    const g = settle(game({ jobs: [job(), job({ id: "r", kind: "ride", text: "r1", pay: 60 }), job({ id: "far", to: "p3" }), job({ id: "f", kind: "fetch", to: "p2", good: "oil", count: 2 })] }), "p2", 77);
    expect(g.money).toBe(120 + 85 + 60);
    expect(g.jobs.map((j) => j.id)).toEqual(["far", "f"]);
    expect(g.log).toEqual([{ k: "job", text: "c1", to: "p2", pay: 85, n: 0, at: 77 }, { k: "job", text: "r1", to: "p2", pay: 60, n: 0, at: 77 }]);
  });
  it("덤을 받는다", () => {
    expect(settle(game({ jobs: [job({ gift: { kind: "goods", good: "tea", size: "m" } })] }), "p2", 0).goods).toEqual({ tea: 3 });
  });
  it("끝낼 것이 없으면 그대로다", () => {
    const g = game({ jobs: [job({ to: "p3" })] });
    expect(settle(g, "p2", 0)).toBe(g);
  });
  it("글이 없어진 부탁도 끝난다", () => expect(settle(game({ jobs: [job({ text: "사라진 글" })] }), "p2", 0).money).toBe(205));
  it("찾아오기는 부탁한 항구에서 짐을 내고 삯을 받는다", () => {
    const f = job({ id: "f", kind: "fetch", text: "g1", from: "p1", to: "p1", good: "oil", count: 2, cells: 0, pay: 323 });
    const g = handIn(game({ jobs: [f], goods: { oil: 2, salt: 1 } }), "f", 8);
    expect(g).toMatchObject({ money: 443, jobs: [], goods: { salt: 1 }, log: [{ k: "job", text: "g1", to: "p1", n: 0, at: 8 }] });
    expect(g.goods.oil ?? 0).toBe(0);
    const less = game({ jobs: [f], goods: { oil: 1 } });
    expect(handIn(less, "f", 8)).toBe(less);
    const away = game({ jobs: [f], goods: { oil: 2 }, place: { at: "port", port: "p2", bought: {}, errandTaken: false } });
    expect(handIn(away, "f", 8)).toBe(away);
    const carry = game({ jobs: [job()], goods: { oil: 2 } });
    expect(handIn(carry, "p1-0-0", 8)).toBe(carry);
  });
});

it("심부름을 여러 번 해도 얼마 전에 마친 부탁은 다시 나오지 않는다", () => {
  const done = CATALOG.jobs.slice(0, 8).map((j) => j.id);
  const log = done.flatMap((id, n) => [{ k: "job" as const, text: id, to: "p2", n, at: 0 }, { k: "job" as const, text: "errand", to: "p1", n, at: 0 }]);
  for (let s = 0; s < 200; s++) for (const j of fillOffers(game({ log }), "p1", CATALOG, rng(s)).offers.p1) expect(done).not.toContain(j.text);
});

describe("지도 밖의 의뢰", () => {
  const J = RULES.job, NEAR: readonly string[] = NEAR_GOODS, FOG: readonly string[] = FOG_GOODS, FAR: readonly string[] = FAR_GOODS;
  const many = (port: string, over: Partial<Game> = {}) => Array.from({ length: 400 }, (_, s) => fillOffers(atOff(port, { arrivals: s, rep: { blue: 90, lamp: 90, red: 90 }, ...over }), port, offCatalog, rng(s)).offers[port]).flat();
  const carry = (j: Job) => (j.kind === "carry" ? J.carryBase + J.carryPerCell * j.cells : J.ridePay);
  it("현상금은 없고, 지도 밖의 글과 어디에나 있는 글만 나온다", () => {
    for (const port of ["starnet", "dewfall"]) {
      const all = many(port), texts = new Set(all.map((j) => j.text)), text = (id: string) => offCatalog.jobs.find((t) => t.id === id)!;
      expect(all.some((j) => j.kind === "hunt" || j.foe !== null)).toBe(false);
      expect([...texts].every((id) => text(id).region === undefined || text(id).region === "off")).toBe(true); expect(["c-firstlight", "g-ordinary", "r-sleepless"].every((id) => texts.has(id))).toBe(true);
    }
  });
  it("지도 밖을 지나는 나르기와 태워 주기는 일곱 배다. 먼 바다의 항구에서 떠나도 같다", () => {
    const moves = [...many("starnet"), ...many("z1")].filter((j) => j.kind !== "fetch" && j.kind !== "hunt" && offCatalog.jobs.find((t) => t.id === j.text)?.side === undefined);
    const off = (id: string) => id === "starnet" || id === "dewfall", next = (j: Job) => reach(atOff(j.from), j.from).includes(j.to);
    const out = moves.filter((j) => off(j.from) || off(j.to)); expect(out.some((j) => off(j.from)) && out.some((j) => !off(j.from))).toBe(true);
    for (const j of out) expect(j.pay, j.id).toBe(Math.round(carry(j) * (next(j) ? 1 : J.farRate) * 7));
    for (const j of moves.filter((x) => !out.includes(x))) expect(j.pay, j.id).toBe(Math.round(carry(j) * (next(j) ? 1 : J.farRate) * J.seaRate));
  });
  it("찾아오기는 가까운 바다와 안개 해역의 물건이고, 삯은 먼 바다와 같은 다섯 배다", () => {
    const fetch = many("starnet").filter((j) => j.kind === "fetch"); expect(fetch.length).toBeGreaterThan(50);
    for (const j of fetch) { expect([...NEAR, ...FOG]).toContain(j.good); if (offCatalog.jobs.find((t) => t.id === j.text)?.side === undefined) expect(j.pay).toBe(Math.round(GOODS[j.good!] * j.count * J.fetchRate * J.seaRate)); }
    expect(new Set(fetch.map((j) => j.good)).size).toBe(NEAR.length + FOG.length);
  });
  it("덤은 반은 돈 m, 반은 먼 바다의 물건 m이다", () => {
    const gifts = many("starnet").flatMap((j) => (j.gift === null ? [] : [j.gift])), money = gifts.filter((x) => x.kind === "money");
    for (const x of gifts) { if (x.kind === "money") expect(x.size).toBe("m"); else { expect(x).toMatchObject({ kind: "goods", size: "m" }); expect(FAR).toContain(x.kind === "goods" ? x.good : ""); } }
    expect(money.length / gifts.length).toBeGreaterThan(0.35); expect(money.length / gifts.length).toBeLessThan(0.65); expect(gifts.length / many("starnet").length).toBeLessThan(0.3);
  });
  it("다른 바다의 찾아오기는 4등급이 되어도 지도 밖의 물건을 찾지 않는다. 삯도 그대로다", () => {
    const top = (g: Game): number => { let max = 0; for (const p of g.sea.ports.filter((x) => x.region !== "off")) for (let s = 0; s < 40; s++) for (const j of fillOffers({ ...g, offers: { ...g.offers, [p.id]: [] } }, p.id, CATALOG, rng(s)).offers[p.id]) if (j.kind === "fetch") { expect(["scale", "dew"], p.id).not.toContain(j.good); max = Math.max(max, j.pay); } return max; };
    for (let seed = 1; seed <= 12; seed++) { const g = freshGame(seed, [], { cat: CATALOG, now: 0 }); expect(top({ ...g, grade: 4 }), `씨앗 ${seed}`).toBe(top({ ...g, grade: 3 })); }
  });
  it("4등급 전에는 지도 밖으로 가는 의뢰가 없다", () => expect(many("z1", { grade: 3 }).some((j) => ["starnet", "dewfall"].includes(j.to))).toBe(false));
});
