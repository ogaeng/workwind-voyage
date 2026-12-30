import { describe, expect, it } from "vitest";
import { acceptJob, fillOffers, handIn, settle, settleHunt } from "../../shared/game/jobs";
import { buyPrice, sellPrice, trade } from "../../shared/game/market";
import { addRep, calmDown, ownerAt, standing, standingAt, yardAt } from "../../shared/game/rep";
import { rng } from "../../shared/game/rng";
import { GOODS, PARTS, RULES, SPECIAL } from "../../shared/game/rules";
import { buyPart } from "../../shared/game/ship";
import { makeView } from "../../shared/game/view";
import type { Catalog } from "../../shared/content/types";
import type { Game, GoodId, Job, Rep } from "../../shared/schema";
import { testCatalog } from "../helpers/catalog";
import { fogGame, game } from "../helpers/game";

const R = RULES.rep;
const rep = (o: Partial<Rep> = {}): Rep => ({ blue: 0, lamp: 0, red: 0, ...o });
const at = (port: string, over: Partial<Game> = {}): Game => fogGame({ place: { at: "port", port, bought: {}, errandTaken: false }, ...over });
const job = (over: Partial<Job> = {}): Job =>
  ({ id: "j", text: "c1", kind: "carry", foe: null, from: "p1", to: "p2", good: null, count: 0, cells: 3, pay: 100, gift: null, ...over });
const cat: Catalog = {
  ...testCatalog,
  events: [...testCatalog.events, ...["y1", "y2"].map((id) => ({ ...testCatalog.events.find((e) => e.id === "a1")!, id, kind: "ship" as const, friend: "red" as const }))],
  jobs: [...testCatalog.jobs, { id: "side-red", region: "fog", kind: "carry", side: { up: "red", down: "blue" }, ask: "몰래 날라 주게.", thanks: "고맙네." }, { id: "side-blue", region: "fog", kind: "carry", side: { up: "blue", down: "red" }, ask: "날라 주게.", thanks: "고맙네." }],
};
const view = (g: Game) => makeView(g, { cat, blowing: false, codex: [], notices: [], problem: null });

describe("평판의 단계", () => {
  it("경계에서 갈린다", () => {
    expect([-100, R.at.hostile, R.at.hostile + 1, R.at.cold, R.at.cold + 1, 0, R.at.warm - 1, R.at.warm, R.at.kin - 1, R.at.kin, 100].map(standing))
      .toEqual(["hostile", "hostile", "cold", "cold", "plain", "plain", "plain", "warm", "warm", "kin", "kin"]);
  });
  it("항구의 주인은 등급 2부터 있다", () => {
    expect(ownerAt(at("q1"), "q1")).toBe("red");
    expect(ownerAt(at("p1", { grade: 1 }), "p1")).toBeNull();
    expect(ownerAt(at("q1"), "없는 곳")).toBeNull();
    expect(standingAt(at("q1", { rep: rep({ red: 70 }) }), "q1")).toBe("kin");
    expect(standingAt(at("p1", { grade: 1, rep: rep({ blue: -90 }) }), "p1")).toBe("plain");
  });
});

describe("평판 움직이기", () => {
  it("더하고, 끝에서 멈추고, 단계가 바뀐 것만 순서대로 적는다", () => {
    const g = fogGame({ rep: rep({ blue: R.at.warm - 1, lamp: 98, red: R.at.cold + 2 }), arrivals: 4 });
    const n = addRep(g, { red: -5, blue: 1, lamp: 9 }, 8);
    expect(n.rep).toEqual({ blue: R.at.warm, lamp: R.max, red: R.at.cold - 3 });
    expect(n.log).toEqual([{ k: "rep", faction: "blue", to: "warm", up: true, n: 4, at: 8 }, { k: "rep", faction: "red", to: "cold", up: false, n: 4, at: 8 }]);
    expect(addRep(fogGame({ rep: rep({ red: -99 }) }), { red: -9 }, 1).rep.red).toBe(-R.max);
  });
  it("등급 1이거나 바뀐 것이 없으면 받은 그대로다", () => {
    const small = game(), g = fogGame({ rep: rep({ lamp: R.max }) });
    expect(addRep(small, { blue: 5 }, 1)).toBe(small);
    expect(addRep(g, { lamp: 5 }, 1)).toBe(g);
    expect(addRep(g, {}, 1)).toBe(g);
  });
  it("앙금은 냉랭한 데까지만 저절로 풀린다", () => {
    expect(calmDown(fogGame({ rep: rep({ blue: R.at.hostile, lamp: R.at.cold, red: R.at.cold + 1 }) }), 1).rep).toEqual({ blue: R.at.hostile + R.calm, lamp: R.at.cold + R.calm, red: R.at.cold + 1 });
    const fine = fogGame();
    expect(calmDown(fine, 1)).toBe(fine);
  });
  it("의뢰는 맡긴 항구의 주인이 고마워한다", () => {
    expect(settle(fogGame({ jobs: [job({ from: "q1" })] }), "p2", 1).rep).toEqual(rep({ red: R.job }));
    expect(settle(fogGame({ errand: job({ kind: "errand", text: "errand", from: "p2" }) }), "p2", 1).rep).toEqual(rep({ lamp: R.errand }));
    expect(handIn(at("p1", { goods: { tea: 2 }, jobs: [job({ kind: "fetch", to: "p1", good: "tea", count: 2, cells: 0 })] }), "j", 1).rep).toEqual(rep({ blue: R.job }));
    expect(settleHunt(fogGame({ jobs: [job({ kind: "hunt", foe: "ghost", from: "q3" })] }), "ghost", 1).rep).toEqual(rep({ blue: R.hunt }));
    expect(settle(fogGame({ jobs: [job({ from: "q1", side: { up: "red", down: "blue" } })] }), "p2", 1).rep).toEqual(rep({ red: R.sideUp, blue: R.sideDown }));
    expect(settle(game({ jobs: [job()] }), "p2", 1).rep).toEqual(rep());
  });
});

describe("값", () => {
  const goodsOf = (port: string): GoodId[] => at(port).sea.ports.find((p) => p.id === port)!.deals;
  it("우호면 특산을 싸게 사고 찾는 물건을 비싸게 판다. 적대면 거꾸로다", () => {
    const [plain, warm, kin, hostile, cold] = [0, R.at.warm, R.at.kin, R.at.hostile, R.at.cold].map((red) => at("q1", { rep: rep({ red }) }));
    for (const good of ["wax", "bell"] as const) {
      expect(buyPrice(warm, "q1", good)).toBeLessThan(buyPrice(plain, "q1", good));
      expect(buyPrice(kin, "q1", good)).toBeLessThan(buyPrice(warm, "q1", good));
      expect(buyPrice(hostile, "q1", good)).toBeGreaterThan(buyPrice(plain, "q1", good));
    }
    for (const good of ["pearl", "mirror"] as const) {
      expect(sellPrice(warm, "q1", good)).toBeGreaterThan(sellPrice(plain, "q1", good));
      expect(sellPrice(hostile, "q1", good)).toBeLessThan(sellPrice(plain, "q1", good));
    }
    for (const good of ["fish", "rope", "tea"] as const) expect(sellPrice(warm, "q1", good)).toBe(sellPrice(plain, "q1", good));
    for (const good of goodsOf("q1")) expect(buyPrice(cold, "q1", good)).toBe(buyPrice(plain, "q1", good));
  });
  it("특산은 5%쯤 싸고, 다른 세력의 항구 값은 그대로다", () => {
    const g = at("q1", { rep: rep({ red: R.at.warm }) }), plain = at("q1");
    expect(buyPrice(g, "q1", "bell")).toBe(Math.ceil(GOODS.bell * RULES.special * (1 - R.edge.warm) * (1 + RULES.spread) - 1e-9));
    for (const good of goodsOf("q2")) expect(sellPrice(g, "q2", good)).toBe(sellPrice(plain, "q2", good));
  });
  it("어느 단계에서도 그 자리에서 사고팔아 남지 않는다", () => {
    for (const red of [-100, 0, 20, 100]) for (const good of goodsOf("q1")) {
      const g = at("q1", { money: 50_000, supply: 0, rep: rep({ red }) });
      const back = trade(trade(g, "buy", good, 5), "sell", good, 5);
      expect(back.money, `${red} ${good}`).toBeLessThan(50_000);
    }
  });
});

describe("적대와 우호", () => {
  it("적대인 세력의 항구에서는 의뢰를 맡을 수 없고 화면에도 없다. 심부름은 된다", () => {
    const over: Partial<Game> = { offers: { ...fogGame().offers, q1: [job({ from: "q1", to: "q2" })] }, rep: rep({ red: R.at.hostile }) };
    const g = at("q1", over);
    expect(acceptJob(g, "j")).toBe(g);
    expect(view(g).port).toMatchObject({ offers: [], owner: { id: "red", standing: "hostile" } });
    expect(view(g).port?.errand).not.toBeNull();
    const ok = at("q1", { ...over, rep: rep({ red: R.at.hostile + 1 }) });
    expect(acceptJob(ok, "j").jobs).toHaveLength(1);
    expect(view(ok).port?.offers).toHaveLength(1);
  });
  it("우호부터 그 세력의 부품을 판다", () => {
    expect(yardAt(at("q1"), "q1")).toEqual(["plate-oak", "plate-iron", "gun-long"]);
    for (const [port, id] of [["q1", "red"], ["q2", "lamp"], ["q3", "blue"], ["p1", "blue"]] as const) {
      const g = at(port, { rep: rep({ [id]: R.at.warm }), money: 9_000 }), part = SPECIAL[id];
      expect(yardAt(g, port).at(-1), port).toBe(part);
      expect(view(g).port?.yard).toContain(part);
      expect(buyPart(g, part)).toMatchObject({ money: 9_000 - PARTS[part].price, parts: { owned: expect.arrayContaining([part]) } });
      const cold = at(port, { money: 9_000 });
      expect(buyPart(cold, part)).toBe(cold);
    }
    expect(yardAt(at("p1", { grade: 1, rep: rep({ blue: 90 }) }), "p1")).toEqual(["sail-patch", "sail-big", "hold-shelf"]);
  });
  it("한쪽 편을 드는 의뢰는 그 세력의 항구에서만, 삯이 더 세다", () => {
    const only = (id: string): Catalog => ({ ...cat, jobs: cat.jobs.filter((j) => j.id === id) });
    const made = fillOffers(at("q1"), "q1", only("side-red"), rng(3)).offers.q1;
    expect(made.length).toBeGreaterThan(0);
    for (const j of made) expect(j.side).toEqual({ up: "red", down: "blue" });
    expect(fillOffers(at("q1"), "q1", only("side-blue"), rng(3)).offers.q1).toEqual([]);
    const plain = fillOffers(at("q1"), "q1", { ...cat, jobs: [{ id: "side-red", region: "fog", kind: "carry" }] }, rng(3)).offers.q1;
    expect(made.map((j) => j.pay)).toEqual(plain.map((j) => Math.round(j.pay * RULES.sideRate)));
    expect(plain[0]).not.toHaveProperty("side");
  });
});
