import { describe, expect, it } from "vitest";
import { canMove, guess, mateMove, readMove, startFight, strike } from "../../shared/game/fight";
import { rng } from "../../shared/game/rng";
import { FOES, MOVES, RULES, SKILLS } from "../../shared/game/rules";
import type { Kit } from "../../shared/game/ship";
import { fightSchema, type Fight, type FoeId, type FoeMove, type Game, type Move, type PartId, type Side } from "../../shared/schema";
import gold from "../helpers/fight-gold.json";
import { game, mate, seq } from "../helpers/game";

const kit: Kit = { ship: "plain", parts: game().parts };
const fit = (o: Partial<Record<"sail" | "hold" | "plate" | "gun", PartId>>): Kit => ({ ...kit, parts: { ...kit.parts, ...o } });
const side = ([hull, sail, crew]: number[]): Side => ({ hull, sail, crew });
/** 운이 없는 난수. */
const even = (): number => 0.5;
const fight = (o: Partial<Fight> = {}): Fight => ({
  foe: "red", event: 0, me: side([10, 4, 4]), them: side([7, 4, 7]), range: 1, wind: 0, turn: 0, mends: 2, aids: [],
  mine: null, last: null, next: "mend", shown: "mend", hits: null, end: null, ...o,
});
const hit = (o: Partial<Fight>, move: Move, p = kit) => strike(fight(o), move, p, even).hits;

describe("전투 시작", () => {
  it("배의 선체로, 중간 거리에서, 바람 없이 시작한다", () => {
    for (const foe of Object.keys(FOES) as FoeId[]) {
      const f = startFight(game({ hull: 7 }), foe, 1, rng(3)), { hull, sail, crew } = FOES[foe];
      expect(f).toMatchObject({ foe, event: 1, me: { hull: 7, sail: 4, crew: 4 }, them: { hull, sail, crew }, range: 1, wind: 0, turn: 0, mends: 2, mine: null, last: null, hits: null, end: null });
      expect(fightSchema.parse(f)).toEqual(f);
    }
  });
  it("상대의 다음 행동은 가중치대로고, 할 수 없는 것은 고르지 않는다", () => {
    const n: Partial<Record<FoeMove, number>> = {};
    for (let i = 0; i < 4000; i++) { const { next } = startFight(game(), "raider", 0, rng(i)); n[next] = (n[next] ?? 0) + 1; }
    expect(Object.keys(n).sort()).toEqual(["close", "iron"]); // 산탄과 올라타기는 가까울 때만
    expect((n.close ?? 0) / 4000).toBeGreaterThan(0.46);
    expect((n.close ?? 0) / 4000).toBeLessThan(0.54);
  });
  it("속임수는 큰 포격을 막기처럼 보일 때뿐이다", () => {
    let heavy = 0, fake = 0;
    for (let i = 0; i < 4000; i++) {
      const f = startFight(game(), "ghost", 0, rng(i));
      if (f.next === "heavy") { heavy++; if (f.shown === "brace") fake++; else expect(f.shown).toBe("heavy"); }
      else expect(f.shown).toBe(f.next);
      expect(startFight(game(), "gunner", 0, rng(i))).toSatisfy((g: Fight) => g.next === g.shown);
    }
    expect(fake / heavy).toBeGreaterThan(0.25);
    expect(fake / heavy).toBeLessThan(0.35);
  });
});

describe("할 수 있는 행동", () => {
  it("거리, 돛, 고칠 횟수를 따른다", () => {
    expect(canMove(fight())).toEqual(["iron", "chain", "close", "open", "dodge", "mend"]);
    expect(canMove(fight({ range: 0 }))).toEqual(["iron", "close", "dodge", "mend"]);
    expect(canMove(fight({ range: 2 }))).toEqual(["iron", "chain", "grape", "open", "dodge", "mend", "board"]);
    expect(canMove(fight({ me: side([10, 0, 4]), mends: 0 }))).toEqual(["iron", "chain", "dodge"]);
    expect(canMove(fight({ end: "win" }))).toEqual([]);
  });
  it("못 하는 행동이거나 끝났으면 받은 것 그대로다", () => {
    for (const [f, m] of [[fight(), "grape"], [fight(), "board"], [fight({ range: 0 }), "chain"], [fight({ mends: 0 }), "mend"], [fight({ end: "part" }), "iron"]] as const) expect(strike(f, m, kit, even)).toBe(f);
  });
});

describe("한 수", () => {
  // fight-gold.json은 규칙을 만들기 전에 숫자를 재 본 모형에서
  // "선체가 0이면 고치지 못한다"만 바꾼 결과다. 손으로 고치지 않는다.
  it.each(gold.map((g, i) => [i, g] as const))("모형과 같다 %i", (_i, g) => {
    const [foe, me, them, range, wind, turn, mends, mine, last, next, move, r, me2, them2, range2, wind2, mends2, lostMe, lostThem, end] = g as [FoeId, number[], number[], 0 | 1 | 2, -1 | 0 | 1, number, number, Move | null, FoeMove | null, FoeMove, Move, number[], number[], number[], number, number, number, number[], number[], Fight["end"]];
    const f = fight({ foe, me: side(me), them: side(them), range, wind, turn, mends, mine, last, next, shown: next }), before = JSON.stringify(f);
    const n = strike(f, move, kit, seq(...r));
    expect({ me: n.me, them: n.them, range: n.range, wind: n.wind, turn: n.turn, mends: n.mends, mine: n.mine, last: n.last, hits: n.hits, end: n.end })
      .toEqual({ me: side(me2), them: side(them2), range: range2, wind: wind2, turn: turn + 1, mends: mends2, mine: move, last: next, hits: { me: side(lostMe), them: side(lostThem) }, end });
    expect(JSON.stringify(f)).toBe(before);
    expect(fightSchema.parse(n)).toEqual(n);
  });
  it("이어서 하면 절반이다", () => {
    expect([hit({}, "iron")?.them.hull, hit({ mine: "iron" }, "iron")?.them.hull]).toEqual([2, 1]);
    expect([hit({}, "chain")?.them.sail, hit({ mine: "chain" }, "chain")?.them.sail]).toEqual([2, 1]);
  });
  it("포의 재주를 더한다", () => {
    expect(hit({}, "iron", fit({ gun: "gun-red" }))?.them.hull).toBe(3);
    expect(hit({}, "chain", fit({ gun: "gun-chain" }))?.them.sail).toBe(3);
    expect(hit({ range: 2 }, "grape", fit({ gun: "gun-swivel" }))?.them.crew).toBe(3);
    expect([hit({ range: 0 }, "iron")?.them.hull, hit({ range: 0 }, "iron", fit({ gun: "gun-long" }))?.them.hull, hit({ range: 1 }, "iron", fit({ gun: "gun-long" }))?.them.hull]).toEqual([1, 2, 2]);
  });
  it("덧댄 배는 큰 포격이 방어의 합만큼 덜 아프고, 두꺼운 판은 쇠공도 하나 덜 아프다. 그래도 하나는 아프다", () => {
    const heavy: Partial<Fight> = { next: "heavy", shown: "heavy" }, iron: Partial<Fight> = { next: "iron", shown: "iron" };
    const heavyIn = (over: Partial<Game["parts"]>) => hit(heavy, "iron", fit(over))?.me.hull;
    expect([heavyIn({}), heavyIn({ plate: "plate-oak" }), heavyIn({ plate: "plate-iron" }), heavyIn({ plate: "plate-shell" })]).toEqual([5, 4, 3, 3]);
    expect(heavyIn({ plate: "plate-iron", sail: "sail-storm", hold: "hold-tough" })).toBe(1);
    expect([hit(heavy, "dodge")?.me.hull, hit(heavy, "dodge", fit({ plate: "plate-oak" }))?.me.hull]).toEqual([1, 1]);
    const ironIn = (over: Partial<Game["parts"]>, f: Partial<Fight> = {}) => hit({ ...iron, ...f }, "iron", fit(over))?.me.hull;
    expect([ironIn({}), ironIn({ plate: "plate-oak", sail: "sail-storm", hold: "hold-tough" }), ironIn({ plate: "plate-iron" }), ironIn({ plate: "plate-shell" })]).toEqual([2, 2, 1, 1]);
    expect([ironIn({}, { range: 0 }), ironIn({ plate: "plate-iron" }, { range: 0 })]).toEqual([1, 1]);
  });
  it("돛을 잃은 배는 바람을 못 잡는다. 한쪽만 잃었으면 바람은 돛이 남은 쪽의 것이다", () => {
    expect(strike(fight({ them: side([7, 2, 7]), next: "iron" }), "chain", kit, even)).toMatchObject({ wind: 1, them: { sail: 0 } });
    expect(strike(fight({ them: side([7, 0, 7]), wind: 1, next: "iron" }), "iron", kit, even).wind).toBe(1);
    expect(strike(fight({ me: side([10, 2, 4]), wind: 1, next: "chain" }), "iron", kit, even)).toMatchObject({ wind: -1, me: { sail: 0 } });
    expect(strike(fight({ me: side([10, 0, 4]), next: "heavy" }), "dodge", kit, even).wind).toBe(-1);
    expect(strike(fight({ me: side([10, 0, 4]), them: side([7, 0, 7]), next: "iron" }), "iron", kit, even).wind).toBe(0);
  });
  it("여덟 수가 지나면 헤어진다. 함께 쓰러지면 진 것이다", () => {
    expect(strike(fight({ turn: 7 }), "iron", kit, even).end).toBe("part");
    expect(strike(fight({ turn: 6 }), "iron", kit, even).end).toBeNull();
    expect(strike(fight({ turn: 7, them: side([1, 4, 7]) }), "iron", kit, even).end).toBe("win");
    expect(strike(fight({ next: "iron", me: side([1, 4, 4]), them: side([1, 4, 7]) }), "iron", kit, even).end).toBe("lose");
  });
  it("선체가 0이 되면 같은 수에 고쳐서 되살아나지 못한다", () => {
    expect(strike(fight({ them: side([1, 4, 7]), next: "mend" }), "iron", kit, even)).toMatchObject({ end: "win", them: { hull: 0 } });
    expect(strike(fight({ me: side([2, 4, 4]), next: "heavy" }), "mend", kit, even)).toMatchObject({ end: "lose", me: { hull: 0 }, mends: 1 });
  });
  it("끝나지 않았으면 다음 행동을 새로 정한다. 큰 포격과 막기는 이어서 하지 않고, 셋 이상 상했을 때만 고친다", () => {
    for (let i = 0; i < 2000; i++) {
      const r = rng(i);
      expect(strike(fight({ foe: "gunner", them: side([7, 3, 5]), next: "heavy" }), "dodge", kit, r).next).toMatch(/^(iron|brace)$/);
      expect(strike(fight({ foe: "gunner", them: side([3, 3, 5]), next: "brace" }), "dodge", kit, r).next).not.toBe("brace");
    }
    const nexts = new Set(Array.from({ length: 300 }, (_, i) => strike(fight({ foe: "gunner", them: side([3, 3, 5]), next: "iron" }), "dodge", kit, rng(i)).next));
    expect(nexts).toContain("mend");
  });
  it("같은 씨앗과 같은 선택이면 같은 결과다", () => {
    const play = () => { const r = rng(77); let f = startFight(game(), "red", 0, r); while (f.end === null) f = strike(f, readMove(f, kit), kit, r); return f; };
    expect(play()).toEqual(play());
  });
});

describe("예상 피해", () => {
  it("보이는 행동대로, 운 없이 셈한다", () => {
    expect(guess(fight({ next: "iron", shown: "iron" }), "iron", kit)).toEqual({ them: side([2, 0, 0]), me: side([2, 0, 0]) });
    expect(guess(fight({ next: "heavy", shown: "heavy" }), "dodge", kit)).toEqual({ them: side([0, 0, 0]), me: side([1, 0, 0]) });
  });
  it("고치기는 맞은 뒤에 실제로 나아질 자리와 양을 말한다", () => {
    for (const shown of ["brace", "heavy", "iron", "chain"] as const) for (let hull = 1; hull <= 10; hull++) for (let sail = 0; sail <= 4; sail++) {
      const f = fight({ me: side([hull, sail, 4]), next: shown, shown }), n = strike(f, "mend", kit, even), g = guess(f, "mend", kit);
      expect(n.me).toEqual({ hull: hull - g.me.hull + g.mend!.hull, sail: sail - g.me.sail + g.mend!.sail, crew: 4 - g.me.crew });
      expect(Math.min(g.mend!.hull, g.mend!.sail)).toBe(0);
    }
    expect(guess(fight(), "iron", kit)).not.toHaveProperty("mend");
  });
  it("부선장은 선원의 재주를 쓰지 않는다. 재주는 선장이 시켜야 쓴다", () => {
    const all = [...SKILLS], moves = (pick: (f: Fight) => Move) => Array.from({ length: 200 }, (_, i) => pick(fight({ aids: all, me: side([3 + (i % 7), 2, 2]), range: (i % 3) as 0 | 1 | 2, next: "heavy", shown: "heavy" })));
    expect(moves((f) => readMove(f, kit)).some((m) => all.some((s) => s === m))).toBe(true);
    let i = 0; expect(moves((f) => mateMove(f, kit, rng(++i))).filter((m) => all.some((s) => s === m))).toEqual([]);
  });
  it("숨은 행동은 예상에도 부선장의 고르기에도 새지 않는다", () => {
    for (const range of [0, 1, 2] as const) for (const next of ["heavy", "brace", "iron"] as const) {
      const f = fight({ range, next, shown: "brace" }), honest = { ...f, next: "brace" as const };
      for (const m of canMove(f)) expect(guess(f, m, kit)).toEqual(guess(honest, m, kit));
      expect(readMove(f, kit)).toBe(readMove(honest, kit));
      expect(mateMove(f, kit, rng(4))).toBe(mateMove(honest, kit, rng(4)));
    }
  });
});

/** 안개 해역의 다섯. 먼 바다의 상대는 좋은 장비를 갖춘 뒤라 따로 본다. */
const FOG_FOES: FoeId[] = ["smuggler", "raider", "gunner", "ghost", "red"];

describe("균형", () => {
  type Pick = (f: Fight, r: () => number) => Move;
  /** 다섯 상대에게 씨앗 600개씩, 이긴 비율(%)의 평균. */
  function rate(pick: Pick): number {
    let won = 0, n = 0;
    for (const foe of FOG_FOES) for (let i = 0; i < 600; i++) {
      const r = rng(i * 31 + 7);
      let f = startFight(game(), foe, 0, r);
      while (f.end === null) f = strike(f, pick(f, r), kit, r);
      expect(f.turn).toBeLessThanOrEqual(RULES.fight.turns);
      n++;
      if (f.end === "win") won++;
    }
    return (won / n) * 100;
  }
  const always = (m: Move): Pick => (f) => { const can = canMove(f); return can.includes(m) ? m : ["grape", "board", "chain"].includes(m) && can.includes("close") ? "close" : "iron"; };
  it("예고를 보고 고르면 70~85%", () => { const p = rate((f) => readMove(f, kit)); expect(p).toBeGreaterThanOrEqual(70); expect(p).toBeLessThanOrEqual(85); });
  it("부선장에게 맡기면 55~65%", () => { const p = rate((f, r) => mateMove(f, kit, r)); expect(p).toBeGreaterThanOrEqual(55); expect(p).toBeLessThanOrEqual(65); });
  it("아무거나 고르면 35% 미만", () => expect(rate((f, r) => { const can = canMove(f); return can[Math.floor(r() * can.length)]; })).toBeLessThan(35));
  it.each(MOVES)("%s만 되풀이하면 50% 이하", (m) => expect(rate(always(m))).toBeLessThanOrEqual(50));
  it("쇠공과 피하기만 번갈아도 50% 이하", () => expect(rate((f) => (f.mine === "iron" ? "dodge" : "iron"))).toBeLessThanOrEqual(50));
  /** 다섯 상대에게 씨앗 600개씩 싸운 결과: 이긴 비율(%)과 잃은 선체의 평균. */
  function fare(p: Kit, pick: (f: Fight) => Move): { won: number; lost: number } {
    let won = 0, lost = 0, n = 0;
    for (const foe of FOG_FOES) for (let i = 0; i < 600; i++) {
      const r = rng(i * 31 + 7);
      let f = startFight(game(p), foe, 0, r);
      while (f.end === null) f = strike(f, pick(f), p, r);
      n += 1; lost += 10 - f.me.hull;
      if (f.end === "win") won += 1;
    }
    return { won: (won / n) * 100, lost: lost / n };
  }
  it("비싼 판일수록 싸움에서 더 버틴다: 철판, 참나무판, 맨 배의 순서다", () => {
    // 판의 힘만 견주려고 셋 다 맨 배의 눈으로 수를 고른다.
    const [bare, oak, cork, iron] = (["plate-plain", "plate-oak", "plate-cork", "plate-iron"] as const).map((plate) => fare(fit({ plate }), (f) => readMove(f, kit)));
    expect(oak.won).toBeGreaterThan(bare.won + 1);
    expect(oak.lost).toBeLessThan(bare.lost);
    expect(cork).toEqual(oak);
    expect(iron.won).toBeGreaterThan(oak.won + 2);
    expect(iron.lost).toBeLessThan(oak.lost - 0.8);
  });
  it.each(["gun-long", "gun-chain", "gun-swivel"] as const)("파는 포를 달면 더 이긴다: %s", (gun) => {
    const p = fit({ gun });
    expect(fare(p, (f) => readMove(f, p)).won).toBeGreaterThan(fare(kit, (f) => readMove(f, kit)).won + 1);
  });
  it("올라타는 해적에게는 사슬포로 돛부터 꺾는 것이 통한다", () => {
    const gun = fit({ gun: "gun-chain" });
    let won = 0;
    for (let i = 0; i < 600; i++) {
      const r = rng(i * 31 + 7);
      let f = startFight(game(gun), "raider", 0, r);
      while (f.end === null) f = strike(f, f.them.sail > 0 && canMove(f).includes("chain") && f.shown !== "board" && f.me.hull > 4 ? "chain" : readMove(f, gun), gun, r);
      if (f.end === "win") won += 1;
    }
    expect(won / 6).toBeGreaterThanOrEqual(90);
  });
  /** 한 상대에게 씨앗 600개를 예고를 보고 싸운 결과(%). */
  const versus = (foe: FoeId, over: Partial<Game>): { won: number; lost: number } => {
    let won = 0, lost = 0;
    for (let i = 0; i < 600; i++) {
      const r = rng(i * 31 + 7), g = game(over);
      let f = startFight(g, foe, 0, r);
      while (f.end === null) f = strike(f, readMove(f, g), g, r);
      if (f.end === "win") won++; else if (f.end === "lose") lost++;
    }
    return { won: won / 6, lost: lost / 6 };
  };
  const four = ["star", "scope", "ladle", "coin"].map((id) => mate(id as Parameters<typeof mate>[0]));
  it("싸움배는 어느 상대에게든 처음 배보다 잘 이기지만, 늘 이기지는 못한다", () => {
    for (const foe of FOG_FOES) expect(versus(foe, { ship: "war" }).won, foe).toBeGreaterThanOrEqual(versus(foe, {}).won);
    expect(versus("red", { ...fit({ plate: "plate-iron", gun: "gun-long" }), ship: "war", crew: four }).won).toBeLessThanOrEqual(95);
  });
  it.each(["shell", "twin"] as const)("먼 바다의 상대: 맨 배에는 벅차고, 판과 포와 선원을 갖추면 해볼 만하다: %s", (foe) => {
    const bare = versus(foe, {}), gear = versus(foe, fit({ plate: "plate-iron", gun: "gun-long" })), all = versus(foe, { ...fit({ plate: "plate-iron", gun: "gun-long" }), crew: four });
    expect(bare.won).toBeLessThan(60); expect(bare.lost).toBeGreaterThan(10);
    expect(gear.won).toBeGreaterThanOrEqual(60); expect(gear.won).toBeLessThanOrEqual(85);
    expect(all.won).toBeGreaterThan(gear.won + 5); expect(all.won).toBeLessThanOrEqual(97);
  });
});
