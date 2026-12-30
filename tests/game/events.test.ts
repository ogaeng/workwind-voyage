import { describe, expect, it } from "vitest";
import { CATALOG } from "../../shared/content/index";
import { RULES } from "../../shared/game/rules";
import { canChoose, choiceNotes, choose, drawEvent, gainGoods, giveGift } from "../../shared/game/events";
import { rng } from "../../shared/game/rng";
import { T } from "../../shared/text";
import type { Catalog, Choice, Outcome } from "../../shared/content/types";
import type { Game, Voyage } from "../../shared/schema";
import { testCatalog as cat } from "../helpers/catalog";
import { MIN, atSea, choiceTags, event, game, seq } from "../helpers/game";

const v = (g: Game): Voyage => { if (g.place.at !== "sea") throw new Error("바다가 아니다"); return g.place.voyage; };
const open = (id: string, over: Partial<Game> = {}, voyage: Partial<Voyage> = {}): Game =>
  atSea({ sailedMs: 5 * MIN, events: [event({ id, state: "open" })], ...voyage }, over);
/** 결과가 하나뿐인 사건 하나로 된 글. */
const only = (outcome: Partial<Outcome>, cost: Choice["cost"] = {}): Catalog => ({
  ...cat,
  events: [{ id: "x", kind: "drift", pill: "시험", text: "시험.", choices: [
    { label: "한다", cost, outcomes: [{ chance: 1, text: "됐다.", ...outcome }] },
    { label: "만다", cost: {}, outcomes: [{ chance: 1, text: "말았다." }] },
  ] }],
});

describe("사건 뽑기", () => {
  it("꿈에서만 나오는 사건은 뽑지 않고, 뺀 뒤의 순서도 그대로다", () => {
    const [h] = cat.events, extra: Catalog = { ...cat, events: [{ ...h, id: "o1", kind: "ship", only: true }, ...cat.events, { ...h, id: "o2", kind: "last" }] };
    const a = rng(5), b = rng(5);
    for (let i = 0; i < 500; i++) expect(drawEvent(game(), extra, a)).toEqual(drawEvent(game(), cat, b));
  });
  const kindOf = (id: string) => cat.events.find((e) => e.id === id)?.kind;
  it("못 찾은 발견물이 있으면 열에 넷은 수평선이고 자리는 0.3~0.7", () => {
    const r = rng(3);
    let horizon = 0;
    for (let i = 0; i < 10_000; i++) {
      const e = drawEvent(game(), cat, r);
      if (kindOf(e.id) === "horizon") horizon += 1;
      expect(e.share).toBeGreaterThanOrEqual(0.3);
      expect(e.share).toBeLessThanOrEqual(0.7);
    }
    expect(horizon / 10_000).toBeGreaterThan(0.38);
    expect(horizon / 10_000).toBeLessThan(0.42);
  });
  it("이 바다의 것을 다 찾으면 수평선이 나오지 않는다", () => {
    const r = rng(4);
    for (let i = 0; i < 500; i++) expect(kindOf(drawEvent(game({ found: ["f1", "f2", "f3", "f4"] }), cat, r).id)).not.toBe("horizon");
  });
  it("최근에 만난 것은 빼고, 남는 것이 없으면 다시 쓴다", () => {
    const r = rng(5);
    for (let i = 0; i < 500; i++) {
      const id = drawEvent(game({ met: ["h1", "h2", "w1", "w2", "w3", "d1"] }), cat, r).id;
      expect(["h3", "d2", "d3", "s1", "s2", "s3"]).toContain(id);
    }
    // 수평선 묶음을 모두 최근에 만났으면 만난 지 가장 오래된 것만 나온다
    const ids = new Set(Array.from({ length: 300 }, () => drawEvent(game({ met: ["h1", "h2", "h3", "h1"] }), cat, r).id));
    expect([...ids].filter((id) => id.startsWith("h"))).toEqual(["h2"]);
  });
  it("안개 해역에 오래 머물러도 사건이 늘 같은 순서로 나오지 않고, 만나자마자 또 나오지도 않는다", () => {
    const r = rng(11), all: string[] = [];
    let met: string[] = [];
    for (let i = 0; i < 400; i++) {
      const { id } = drawEvent(game({ met }), CATALOG, r, { region: "fog", slot: 0, taken: [] });
      all.push(id); met = [...met, id].slice(-RULES.repeatGap);
    }
    const follows = new Map<string, Set<string>>();
    for (let i = 40; i < all.length; i++) follows.set(all[i - 1], (follows.get(all[i - 1]) ?? new Set()).add(all[i]));
    for (const [id, next] of follows) expect(next.size, id).toBeGreaterThan(1);
    for (let i = 1; i < all.length; i++) expect(all.slice(Math.max(0, i - 3), i), `${i}번째`).not.toContain(all[i]);
  });
});

describe("선택의 작은 글", () => {
  const c = (cost: Choice["cost"], ...outcomes: Partial<Outcome>[]): Choice =>
    ({ label: "", cost, outcomes: outcomes.map((o) => ({ chance: 1, text: "", ...o })) });
  it("비용, 위험, 이득 차례로 붙이고 둘레 살피기는 마지막에 둔다", () => {
    expect(choiceNotes(T.tag, c({ ms: "s", supply: 1, money: "s" },
      { chance: 0.5, hurt: "m", lose: "s", look: true }, { chance: 0.3, money: "s" }, { chance: 0.2, rumor: true }))).toEqual([
      { k: "cost", text: "2분 더 걸림" },
      { k: "cost", text: "보급품 1" },
      { k: "cost", text: "25G" },
      { k: "risk", text: "파손 위험" },
      { k: "risk", text: "짐 잃을 위험" },
      { k: "gain", text: "돈·소문 얻을 확률 낮음" },
      { k: "gain", text: "둘레까지 살핌" },
    ]);
    expect(choiceTags(c({}, { chance: 0.3, money: "s" }, { chance: 0.3, rumor: true }, { chance: 0.4 }))).toEqual(["돈·소문 얻을 확률 높음"]);
    expect(choiceTags(c({}, {}))).toEqual([]);
  });
  it("발견만 따로 세고 발견이 남지 않았으면 돈을 센다", () => {
    const mixed = c({}, { chance: 0.5, find: true }, { chance: 0.5, rumor: true });
    expect(choiceTags(mixed)).toEqual(["새로운 곳 찾을 확률 낮음"]);
    expect(choiceTags(mixed, "near", true, false)).toEqual(["돈·소문 얻을 확률 높음"]);
    expect(choiceTags(c({}, { chance: 0.6, find: true }, { chance: 0.4, money: "s" }))).toEqual(["새로운 곳 찾을 확률 높음"]);
    expect(choiceTags(c({}, { chance: 0, find: true, look: true }, { chance: 1, goods: { good: "any", size: "s" } }), "far")).toEqual(["물건 얻을 확률 높음"]);
  });
  it("이득 표시명이 겹쳐도 종류와 확률은 그대로다", () => {
    const { gold, rumor } = T.tag;
    Reflect.set(T.tag, "gold", "§");
    Reflect.set(T.tag, "rumor", "§");
    try {
      expect(choiceTags(c({}, { chance: 0.3, money: "s" }, { chance: 0.3, rumor: true }, { chance: 0.4 }))).toEqual(["§·§ 얻을 확률 높음"]);
      expect(choiceTags(c({}, { chance: 0.5, find: true }, { chance: 0.5, rumor: true }))).toEqual(["새로운 곳 찾을 확률 낮음"]);
    } finally {
      Reflect.set(T.tag, "gold", gold);
      Reflect.set(T.tag, "rumor", rumor);
    }
  });
  it("조각마다 치를 것, 위험, 얻을 것 가운데 무엇인지 안다", () => {
    const kinds = (x: Choice) => choiceNotes(T.tag, x).map((n) => n.k);
    expect(kinds(c({ ms: "s", supply: 1, money: "s" }, { chance: 0.5, hurt: "m", lose: "s" }, { chance: 0.5, money: "s" }))).toEqual(["cost", "cost", "cost", "risk", "risk", "gain"]);
    expect(kinds({ label: "", cost: {}, outcomes: [], fight: "red" })).toEqual(["risk"]); expect(kinds(c({}, { look: true }))).toEqual(["gain"]);
  });
  it("치를 수 있는지", () => {
    expect(canChoose(game({ money: 24 }), c({ money: "s" }))).toBe(false);
    expect(canChoose(game({ money: 25 }), c({ money: "s" }))).toBe(true);
    expect(canChoose(game({ supply: 0 }), c({ supply: 1 }))).toBe(false);
    expect(canChoose(game({ supply: 0, money: 0 }), c({ ms: "m" }))).toBe(true);
  });
});

describe("고르기", () => {
  it("시간을 치르고 발견물을 찾는다", () => {
    const g = choose(open("h1"), cat, 0, 0, 99, seq(0, 0));
    expect(v(g)).toMatchObject({ lengthMs: 15 * MIN, events: [{ state: "done", choice: 0, outcome: 0 }] });
    expect(g.found).toEqual(["f1"]);
    expect(g.log).toEqual([{ k: "found", id: "f1", n: 0, at: 99 }]);
    expect(g.parts.owned).toContain("sail-moon");
    expect(g.parts.sail).toBe("sail-plain");
  });
  it("확률대로 결과가 갈린다", () => {
    const g = choose(open("h1"), cat, 0, 0, 0, seq(0.8));
    expect(v(g).events[0].outcome).toBe(1);
    expect(g.found).toEqual([]);
  });
  it("이미 찾은 것은 다시 찾지 않고, 다 찾았으면 돈을 얻는다", () => {
    for (let s = 0; s < 50; s++) {
      expect(choose(open("x", { found: ["f1", "f2", "f4"] }), only({ find: true }), 0, 0, 0, rng(s)).found).toEqual(["f1", "f2", "f4", "f3"]);
    }
    const all = choose(open("x", { found: ["f1", "f2", "f3", "f4"] }), only({ find: true }), 0, 0, 0, seq(0));
    expect(all.found).toHaveLength(4);
    expect(all.money).toBe(180);
  });
  it("두 번 고르거나, 열리지 않았거나, 없는 것을 고르면 그대로다", () => {
    const once = choose(open("w1"), cat, 0, 1, 0, seq(0));
    expect(choose(once, cat, 0, 0, 0, seq(0))).toBe(once);
    const ahead = atSea();
    expect(choose(ahead, cat, 0, 0, 0, seq(0))).toBe(ahead);
    const g = open("h1");
    expect(choose(g, cat, 1, 0, 0, seq(0))).toBe(g);
    expect(choose(g, cat, 0, 9, 0, seq(0))).toBe(g);
    const port = game();
    expect(choose(port, cat, 0, 0, 0, seq(0))).toBe(port);
  });
  it("글이 없어진 사건은 오류 없이 그대로다", () => {
    const g = open("사라진 사건");
    expect(choose(g, cat, 0, 0, 0, seq(0))).toBe(g);
  });
  it("값을 치른다. 모자라면 그대로다", () => {
    const paid = choose(open("x"), only({ money: "l" }, { money: "m", supply: 2 }), 0, 0, 0, seq(0));
    expect(paid).toMatchObject({ money: 120 - 60 + 130, supply: 0 });
    const poor = open("s1", { money: 24 });
    expect(choose(poor, cat, 0, 0, 0, seq(0))).toBe(poor);
  });
  it("항구 앞에서 골라도 되고, 시간이 걸리면 다시 바다로 나간다", () => {
    const g = choose(open("h1", {}, { sailedMs: 10 * MIN }), cat, 0, 0, 0, seq(0.9));
    expect(v(g)).toMatchObject({ lengthMs: 15 * MIN, sailedMs: 10 * MIN });
  });
  it("다치고, 싼 짐부터 잃는다. 맡은 짐은 잃지 않는다", () => {
    const g = choose(open("x", { goods: { oil: 2, salt: 1, fish: 1 }, hull: 1 }), only({ hurt: "l", lose: "m" }), 0, 0, 0, seq(0));
    expect(g.hull).toBe(1);
    expect(g.goods).toEqual({ oil: 1 });
    expect(choose(open("x", { goods: { salt: 1 } }), only({ lose: "m" }), 0, 0, 0, seq(0)).goods).toEqual({});
  });
  it("소문을 들으면 들은 소문이 하나 는다", () => {
    const made = choose(open("s1"), cat, 0, 0, 0, rng(1));
    expect(made.rumors.filter((x) => x.heard)).toHaveLength(1);
    const waiting = { id: "p2-0-0", from: "p2", port: "p3", good: "oil" as const, dir: "up" as const, real: true, left: 3, teller: "t1", heard: false };
    const heard = choose(open("s1", { rumors: [waiting] }), cat, 0, 0, 0, rng(1));
    // 들어가며 하나 줄어도 주점에서 볼 수 있고, 다섯 번이 남는다.
    expect(heard.rumors).toEqual([{ ...waiting, heard: true, left: RULES.rumor.arrivals + 1 }]);
  });
  it("참인 소문이 이미 많아도 새 소문을 듣는다", () => {
    const old = (["salt", "fish", "rope", "glass"] as const).flatMap((good) => ["p2", "p3", "p4"].map((port) =>
      ({ id: `${port}${good}`, from: "p1", port, good, dir: "up" as const, real: true, left: 3, teller: "t1", heard: true })));
    for (let seed = 1; seed <= 50; seed++) expect(choose(open("s1", { rumors: old }), cat, 0, 0, 0, rng(seed)).rumors, `씨앗 ${seed}`).toHaveLength(old.length + 1);
  });
  it("인자를 고치지 않는다", () => {
    const g = open("h1");
    choose(g, cat, 0, 0, 0, seq(0));
    expect(g).toEqual(open("h1"));
  });
});

describe("얻기", () => {
  it("창고에 들어가는 만큼만 얻는다", () => {
    expect(gainGoods(game({ goods: { salt: 9 } }), "oil", 3).goods).toEqual({ salt: 9, oil: 1 });
    const full = game({ goods: { salt: 10 } });
    expect(gainGoods(full, "oil", 3)).toBe(full);
    expect(choose(open("x", { goods: { salt: 9 } }), only({ goods: { good: "tea", size: "m" } }), 0, 0, 0, seq(0)).goods).toEqual({ salt: 9, tea: 1 });
  });
  it("선물", () => {
    expect(giveGift(game(), { kind: "money", size: "m" }).money).toBe(180);
    expect(giveGift(game(), { kind: "goods", good: "tea", size: "l" }).goods).toEqual({ tea: 5 });
    const once = giveGift(game(), { kind: "part", part: "hold-whale" });
    expect(once.parts).toEqual({ sail: "sail-plain", hold: "hold-plain", plate: "plate-plain", gun: "gun-plain", owned: ["sail-plain", "hold-plain", "plate-plain", "gun-plain", "hold-whale"] });
    expect(giveGift(once, { kind: "part", part: "hold-whale" }).money).toBe(250);
  });
});

describe("실제로 얻고 잃은 것", () => {
  const got = (o: Partial<Outcome>, over: Partial<Game> = {}) => v(choose(open("x", over), only(o), 0, 0, 1, seq(0))).events[0].got;
  it("돈, 창고에 들어간 만큼, 잃은 수, 상한 만큼을 적는다", () => {
    expect(got({ money: "m" })).toEqual({ money: 60 });
    expect(got({ goods: { good: "fish", size: "m" } })).toEqual({ goods: { good: "fish", n: 3, of: 3 } });
    expect(got({ goods: { good: "fish", size: "m" } }, { goods: { tea: 9 } })).toEqual({ goods: { good: "fish", n: 1, of: 3 } });
    expect(got({ goods: { good: "fish", size: "m" } }, { goods: { tea: 10 } })).toEqual({ goods: { good: "fish", n: 0, of: 3 } });
    expect(got({ lose: "s", hurt: "m" })).toEqual({ lost: 0, hurt: 2 });
    expect(got({ hurt: "m" }, { hull: 1 })).toEqual({ hurt: 0 });
    expect(got({})).toBeUndefined();
  });
  it("고르며 낸 돈도 적는다", () => {
    const after = (o: Partial<Outcome>) => v(choose(open("x", { money: 100 }), only(o, { money: "m" }), 0, 0, 1, seq(0))).events[0].got;
    expect(after({ money: "l" })).toEqual({ paid: 60, money: RULES.event.money.l });
    expect(after({})).toEqual({ paid: 60 });
  });
  it("소문은 무엇인지만 적고 참인지는 적지 않는다", () => {
    expect(Object.keys(got({ rumor: true })!.rumor!).sort()).toEqual(["dir", "good", "port"]);
  });
});
