import { describe, expect, it } from "vitest";
import { applyAction } from "../../shared/game/act";
import { canMove, guess, readMove, startFight, strike } from "../../shared/game/fight";
import { rng } from "../../shared/game/rng";
import { CREW, FOES, MOVES, RULES, SKILLS } from "../../shared/game/rules";
import type { Kit } from "../../shared/game/ship";
import { fightSchema, type CrewId, type Fight, type FoeId, type FoeMove, type Side, type Skill } from "../../shared/schema";
import { testCatalog as cat } from "../helpers/catalog";
import { event, fogGame, game, mate } from "../helpers/game";

const kit: Kit = { ship: "plain", parts: game().parts };
const S = RULES.fight.skill;
const side = ([hull, sail, crew]: number[]): Side => ({ hull, sail, crew });
const even = (): number => 0.5;
const fight = (o: Partial<Fight> = {}): Fight => ({
  foe: "red", event: 0, me: side([10, 4, 4]), them: side([8, 4, 8]), range: 1, wind: 0, turn: 0, mends: 2, aids: [...SKILLS],
  mine: null, last: null, next: "mend", shown: "mend", hits: null, end: null, ...o,
});
const use = (skill: Skill, o: Partial<Fight> = {}, next: FoeMove = "iron", k = kit) => strike(fight({ next, shown: next, ...o }), skill, k, even);

describe("재주를 들고 싸운다", () => {
  it("탄 선원 가운데 사기가 있는 사람의 재주만, 탄 순서로 든다", () => {
    const g = fogGame({ crew: [mate("ladle"), mate("star", { mood: 0 }), mate("scope", { mood: 1 }), mate("coin", { aboard: false })] });
    const f = startFight(g, "raider", 0, rng(1));
    expect(f.aids).toEqual(["soup", "aim"]);
    expect(fightSchema.parse(f)).toEqual(f);
    expect(startFight(game(), "raider", 0, rng(1)).aids).toEqual([]);
  });
  it("여덟 행동 뒤에 남은 재주가 붙고, 거리와 돛을 가리지 않는다", () => {
    expect(canMove(fight({ range: 0, me: side([10, 0, 4]) }))).toEqual(["iron", "dodge", "mend", ...SKILLS]);
    expect(canMove(fight({ aids: ["aim"] })).slice(-1)).toEqual(["aim"]);
    expect(canMove(fight({ end: "win" }))).toEqual([]);
    expect(canMove(fight({ aids: [] })).every((m) => (MOVES as readonly string[]).includes(m))).toBe(true);
  });
  it("쓰면 그 재주만 사라지고 한 수가 지나간다", () => {
    const f = fight({ aids: ["aim", "soup"] }), n = strike(f, "aim", kit, even);
    expect(n).toMatchObject({ aids: ["soup"], turn: 1, mine: "aim" });
    expect(f.aids).toEqual(["aim", "soup"]);
    expect(strike(n, "aim", kit, even)).toBe(n);
    expect(strike(fight({ aids: [] }), "aim", kit, even).turn).toBe(0);
  });
  it("재주를 쓰는 동안에도 상대는 제 수를 한다", () => {
    for (const skill of ["aim", "salvo", "soup", "stitch", "haul"] as const) expect(use(skill, {}, "iron").hits?.me.hull, skill).toBe(RULES.fight.iron);
  });
});

describe("재주마다", () => {
  it("aim: 거리와 막기에 상관없이 선체를 크게 친다", () => {
    for (const range of [0, 1, 2] as const) for (const next of ["iron", "brace"] as const) expect(use("aim", { range }, next).them.hull, `${range} ${next}`).toBe(8 - S.aim);
    expect(use("aim", {}, "iron", { ...kit, parts: { ...kit.parts, gun: "gun-red" } }).them.hull).toBe(8 - S.aim - 1);
  });
  it("salvo: 어느 거리에서든 선체와 돛과 선원을 함께 치고, 막으면 절반이다", () => {
    for (const range of [0, 1, 2] as const) expect(use("salvo", { range }).hits?.them).toEqual(side([S.salvo, S.salvo, S.salvo]));
    expect(use("salvo", {}, "brace").hits?.them).toEqual(side([1, 1, 1]));
  });
  it("soup: 맞은 뒤에 선원이 기운을 차리되 처음 수를 넘지 않는다", () => {
    expect(use("soup", { me: side([10, 4, 1]) }, "mend").me.crew).toBe(Math.min(RULES.fight.crew, 1 + S.soup));
    expect(use("soup", { me: side([10, 4, 3]) }, "mend").me.crew).toBe(RULES.fight.crew);
    expect(use("soup", { me: side([10, 4, 2]), range: 2 }, "grape")).toMatchObject({ end: "lose", me: { crew: 0 } });
  });
  it("stitch: 맞은 뒤에 선체와 돛을 고치고, 고치기 횟수는 그대로다", () => {
    expect(use("stitch", { me: side([5, 1, 4]) }, "iron")).toMatchObject({ me: { hull: 5 - 2 + S.stitch.hull, sail: 1 + S.stitch.sail }, mends: 2 });
    expect(use("stitch", { me: side([9, 4, 4]) }, "mend").me).toEqual(side([RULES.hullMax, RULES.fight.sail, 4]));
    expect(use("stitch", { me: side([2, 4, 4]) }, "iron").end).toBe("lose");
  });
  it("tack: 바람이 우리 편이 되고, 받는 포격이 줄어든다", () => {
    for (const wind of [-1, 0, 1] as const) expect(use("tack", { wind }, "close").wind, `바람 ${wind}`).toBe(1);
    expect(use("tack", {}, "heavy").hits?.me.hull).toBe(Math.round(RULES.fight.heavy * S.tack));
    expect(use("tack", { me: side([10, 0, 4]) }, "iron").wind).toBe(-1); // 돛이 없으면 바람을 못 잡는다
  });
  it("slip: 아무것도 맞지 않는다. 바람은 피하기와 같고, 우리는 자리를 지킨다", () => {
    for (const next of ["iron", "chain", "grape", "board", "heavy", "close"] as const) expect(use("slip", { range: 2 }, next), next).toMatchObject({ range: 2, hits: { me: side([0, 0, 0]), them: side([0, 0, 0]) } });
    expect(use("slip", {}, "heavy").wind).toBe(1); expect(use("slip", {}, "iron").wind).toBe(0); expect(use("slip", { range: 1 }, "open").range).toBe(0);
  });
  it("bribe: 상대는 아무것도 못 하고 선원이 준다", () => {
    for (const next of ["iron", "heavy", "board", "mend", "close", "brace"] as const) {
      const n = use("bribe", { range: 1, them: side([5, 4, 8]) }, next);
      expect(n, next).toMatchObject({ range: 1, them: { hull: 5, crew: 8 - S.bribe }, last: next, hits: { me: side([0, 0, 0]) } });
    }
    expect(use("bribe", { them: side([5, 4, 2]) }).end).toBe("win");
  });
  it("haul: 다치게 하지 않고, 이기면 전리품 돈이 는다", () => {
    const n = use("haul");
    expect(n).toMatchObject({ haul: true, hits: { them: side([0, 0, 0]) } });
    expect(strike(n, "iron", kit, even).haul).toBe(true);
    expect(fight()).not.toHaveProperty("haul");
    const win = (haul: boolean) => {
      const f = fight({ foe: "raider", them: side([1, 3, 6]), aids: [], ...(haul ? { haul: true as const } : {}) });
      const g = fogGame({ place: { at: "sea", voyage: { from: "q1", to: "q2", lengthMs: 9, sailedMs: 5, short: false, events: [event({ state: "done" })], fight: f } } });
      return applyAction(g, { type: "fight", move: "iron" }, g.revision, { cat, now: 1 }).money - g.money;
    };
    expect(win(false)).toBe(FOES.raider.loot);
    expect(win(true)).toBe(Math.round(FOES.raider.loot * S.haul));
  });
});

describe("예상과 부선장", () => {
  it("예상은 재주도 숨은 다음 행동을 읽지 않고 셈한다", () => {
    const f = fight({ next: "heavy", shown: "brace" }), honest = { ...f, next: "brace" as const };
    for (const m of canMove(f)) expect(guess(f, m, kit), m).toEqual(guess(honest, m, kit));
    expect(guess(fight({ shown: "iron" }), "aim", kit)).toEqual({ them: side([S.aim, 0, 0]), me: side([2, 0, 0]) });
  });
  it("고치는 재주에는 나아질 양이 붙는다", () => {
    expect(guess(fight({ me: side([5, 1, 4]), shown: "iron" }), "stitch", kit).mend).toEqual({ hull: S.stitch.hull, sail: S.stitch.sail });
    expect(guess(fight({ me: side([10, 4, 2]), shown: "iron" }), "soup", kit).mend).toEqual({ hull: 0, sail: 0, crew: 2 });
    expect(guess(fight(), "aim", kit)).not.toHaveProperty("mend");
  });
  it("선원이 있으면 예고를 읽는 선장이 더 이기거나 덜 진다(이긴 비율에서 진 비율을 뺀다)", () => {
    const rate = (crew: CrewId[]) => {
      let won = 0;
      for (const foe of ["smuggler", "raider", "gunner", "ghost", "red"] as FoeId[]) for (let i = 0; i < 400; i++) {
        const g = game({ crew: crew.map((id) => mate(id)) }), r = rng(i * 31 + 7);
        let f = startFight(g, foe, 0, r);
        while (f.end === null) f = strike(f, readMove(f, g), g, r);
        if (f.end === "win") won++; else if (f.end === "lose") won--;
      }
      return won / 20;
    };
    const none = rate([]);
    for (const id of (Object.keys(CREW) as CrewId[]).filter((x) => x !== "ledger")) expect(rate([id]), id).toBeGreaterThanOrEqual(none);
    expect(rate(["star", "scope", "ladle", "coin"])).toBeGreaterThan(none + 5);
  });
});
