import { describe, expect, it } from "vitest";
import outcomes from "./helpers/outcomes.json";
import { CATALOG, GOOD_TEXT, LINES, PART_TEXT, TIPS } from "../shared/content/index";
import type { Choice } from "../shared/content/types";
import { CREW_TEXT, FACTION_TEXT, SKILL_TEXT } from "../shared/content/crew";
import { SHIP_TEXT } from "../shared/content/things";
import { TALES } from "../shared/content/tales";
import { DREAM_TEXT, NAMES } from "../shared/content/captain";
import { STORY } from "../shared/content/story";
import { storyTextKo } from "../shared/copy/story-ko";
import { storyOf } from "../shared/game/story";
import { ANY_GOODS } from "../shared/game/events";
import { placeNameSchema, type CrewId, type DreamId, type Past, type Region } from "../shared/schema";
import { T } from "../shared/text";
import { CREW, DREAMS, FACTIONS, FAR_GOODS, FLAGSHIP, FOES, FOE_MOVES, FOG_GOODS, GOODS, NEAR_GOODS, OFF_GOODS, RULES, WANTED } from "../shared/game/rules";

const { ports, discoveries, tellers, foes } = CATALOG;
/** 바다에서 뽑히는 사건과 의뢰. 꿈에서만 나오는 것(only, last)은 아래에서 따로 본다. */
const events = CATALOG.events.filter((e) => e.only === undefined && e.kind !== "last"), jobs = CATALOG.jobs.filter((j) => j.only === undefined);
const dreamEvents = CATALOG.events.filter((e) => !events.includes(e)), dreamJobs = CATALOG.jobs.filter((j) => !jobs.includes(j));
/** 바다에서 만나는 상대 일곱. */
const seaFoes = foes.slice(0, 7);
type Where = { region?: "fog" | "far" | "off" };
const near = <T extends Where>(xs: T[]) => xs.filter((x) => x.region === undefined), fog = <T extends Where>(xs: T[]) => xs.filter((x) => x.region === "fog"), far = <T extends Where>(xs: T[]) => xs.filter((x) => x.region === "far"), off = <T extends Where>(xs: T[]) => xs.filter((x) => x.region === "off");
const len = (s: string) => [...s].length;
/** 마침표, 물음표, 느낌표로 끝나는 덩어리의 수. */
const sentences = (s: string) => s.split(/[.?!…]+["”’']?(?:\s|$)/).filter((x) => x.trim()).length;

/** 자료 안의 모든 글. id 같은 영문 값은 뺀다. */
function texts(x: unknown): string[] {
  if (typeof x === "string") return /[가-힣]/.test(x) ? [x] : [];
  if (x && typeof x === "object") return Object.values(x).flatMap(texts);
  return [];
}

describe("바다의 글", () => {
  it("개수가 설계와 같다", () => {
    expect([near(ports), near(discoveries), near(events), tellers, near(jobs)].map((x) => x.length)).toEqual([6, 8, 32, 5, 24]);
    expect([fog(ports), fog(discoveries), fog(events), fog(jobs)].map((x) => x.length)).toEqual([6, 10, 21, 18]);
    expect([far(ports), far(discoveries), far(events), far(jobs), seaFoes].map((x) => x.length)).toEqual([6, 10, 19, 10, 7]);
    for (const kind of ["carry", "fetch", "ride"]) expect(jobs.filter((j) => j.kind === kind).length).toBeGreaterThan(0);
    for (const kind of ["horizon", "weather", "drift", "ship"]) expect(near(events).filter((e) => e.kind === kind).length).toBeGreaterThanOrEqual(5);
    for (const kind of ["horizon", "weather", "drift", "ship"]) expect(fog(events).filter((e) => e.kind === kind).length).toBeGreaterThanOrEqual(4);
    for (const kind of ["horizon", "weather", "drift", "ship"]) expect(far(events).filter((e) => e.kind === kind).length).toBeGreaterThanOrEqual(3);
    expect([off(ports), off(discoveries), off(events), off(jobs)].map((x) => x.length)).toEqual([3, 6, 11, 3]);
    expect(off(events).filter((e) => e.kind === "horizon")).toHaveLength(4);
    for (const kind of ["weather", "drift", "ship"]) expect(off(events).filter((e) => e.kind === kind)).toHaveLength(2);
    for (const kind of ["carry", "fetch", "ride"]) expect(off(jobs).filter((j) => j.kind === kind)).toHaveLength(1);
    for (const kind of ["carry", "fetch", "ride", "hunt"]) expect(far(jobs).filter((j) => j.kind === kind).length).toBeGreaterThanOrEqual(2);
  });

  it("id가 겹치지 않는다", () => {
    for (const list of [ports, discoveries, CATALOG.events, tellers, CATALOG.jobs, foes]) expect(new Set(list.map((x) => x.id)).size).toBe(list.length);
  });

  it("이름이 겹치지 않는다", () => {
    for (const list of [ports, discoveries, tellers, foes]) expect(new Set(list.map((x) => x.name)).size).toBe(list.length);
    expect(new Set(ports.map((p) => p.dim)).size).toBe(21);
    const tales = far(discoveries).map((d) => d.tale);
    expect(new Set(tales).size).toBe(10); for (const t of tales) expect(len(t ?? ""), t).toBeGreaterThan(0); for (const t of tales) expect(len(t ?? ""), t).toBeLessThanOrEqual(14);
    expect([...near(discoveries), ...fog(discoveries), ...off(discoveries)].some((d) => d.tale !== undefined)).toBe(false);
  });

  it("교역품마다 특산 항구가 둘이다", () => {
    const count: Record<string, number> = {};
    for (const p of near(ports)) for (const g of p.specials) count[g] = (count[g] ?? 0) + 1;
    expect(count).toEqual({ salt: 2, fish: 2, rope: 2, glass: 2, tea: 2, oil: 2 });
    for (const g of FOG_GOODS) expect(fog(ports).filter((p) => p.specials.includes(g)).length, g).toBeGreaterThanOrEqual(2);
    for (const p of near(ports)) for (const g of p.specials) expect(NEAR_GOODS).toContain(g);
    for (const g of FAR_GOODS) expect(far(ports).filter((p) => p.specials.includes(g)).length, g).toBe(3);
    for (const g of OFF_GOODS) expect(off(ports).filter((p) => p.specials.includes(g)).length, g).toBe(2);
  });

  it.each(events.filter((e) => e.kind !== "land").map((e) => [e.id, e] as const))("사건 %s: 셋 가운데 고르고, 확률의 합은 1이다", (_id, e) => {
    // 그 직책의 선원이 타면 맨 뒤에 하나가 더 있다.
    expect(e.choices.filter((c) => c.role === undefined)).toHaveLength(3); expect(e.choices.findIndex((c) => c.role !== undefined)).toSatisfy((i: number) => i === -1 || i === 3); expect(e.choices.length).toBeLessThanOrEqual(4);
    expect(new Set(e.choices.map((c) => c.label)).size).toBe(e.choices.length);
    for (const c of e.choices) {
      if (c.fight !== undefined) expect(c).toMatchObject({ cost: {}, outcomes: [] });
      else expect(c.outcomes.reduce((n, o) => n + o.chance, 0)).toBeCloseTo(1, 9);
    }
    const pass = e.choices.filter((c) => c.pass);
    for (const c of pass) { expect(c.cost).toEqual({}); for (const o of c.outcomes) expect(Object.keys(o).sort()).toEqual(["chance", "text"]); }
    // 싸움을 거는 배는 거저 보내 주지 않기도 한다. 그때도 시간만 들이면 다치거나 잃지 않고 빠져나온다.
    if (pass.length !== 1) {
      expect([pass.length, e.choices.some((c) => c.fight)]).toEqual([0, true]);
      const away = e.choices[2];
      expect(Object.keys(away.cost)).toEqual(["ms"]);
      expect(away.outcomes.map((o) => Object.keys(o).sort())).toEqual([["chance", "text"]]);
    }
    // 먼 바다의 섬은 우연히 못 찾는다. 수평선에서는 이야기를 듣는다.
    expect(e.choices.some((c) => c.outcomes.some((o) => o.find))).toBe(e.kind === "horizon" && e.region !== "far" && e.region !== "off");
    if (e.kind === "horizon" && e.region === "far") expect(e.choices.some((c) => c.outcomes.some((o) => o.clue))).toBe(true);
    if (e.region !== "far") expect(e.choices.some((c) => c.role !== undefined || c.outcomes.some((o) => o.clue || o.look))).toBe(false);
  });

  it("지도 밖에는 싸움이 없고, 세력과 친하지 않아도 두 묶음에서 셋 넘게 나온다", () => {
    expect(off(events).some((e) => e.choices.some((c) => c.fight !== undefined))).toBe(false);
    const all = off(events).filter((e) => e.friend === undefined && e.kind !== "land");
    for (const horizon of [true, false]) expect(all.filter((e) => (e.kind === "horizon") === horizon).length).toBeGreaterThanOrEqual(3);
  });

  it("발견 말고는, 거저 지나치기보다 늘 나은 선택이 없다", () => {
    // 시간이 더 걸리거나, 무엇을 내거나, 잃을 수 있어야 한다.
    for (const e of events.filter((x) => x.kind !== "horizon" && x.kind !== "land")) for (const c of e.choices.filter((x) => !x.pass && !x.fight && x.role === undefined)) {
      const paid = Object.keys(c.cost).length > 0, risky = c.outcomes.some((o) => o.hurt || o.lose);
      expect(paid || risky, `${e.id} ${c.label}`).toBe(true);
    }
  });

  it("하는 쪽 둘 가운데 하나가 모든 면에서 낫지 않다", () => {
    const { goods, hull, ms } = RULES.event;
    const mid = (xs: readonly (keyof typeof GOODS)[]) => xs.reduce((n, g) => n + GOODS[g], 0) / xs.length;
    /** 평균으로 얻는 돈, 상하는 선체, 드는 시간과 보급, 찾거나 들을 확률. 클수록 좋게 맞춘다. */
    const worth = (c: Choice, region: Region): number[] => {
      // 먼 바다에서는 돈이 더 크고, 아무 물건에 안개 물건도 든다.
      const { rich } = RULES.region[region], money = { s: RULES.event.money.s * rich, m: RULES.event.money.m * rich, l: RULES.event.money.l * rich }, any = mid(ANY_GOODS[region]);
      const mean = (f: (o: Choice["outcomes"][number]) => number) => c.outcomes.reduce((n, o) => n + o.chance * f(o), 0);
      return [
        mean((o) => (o.money ? money[o.money] : 0) + (o.goods ? goods[o.goods.size] * (o.goods.good === "any" ? any : GOODS[o.goods.good]) : 0) - (o.lose ? goods[o.lose] * any : 0)) - (c.cost.money ? money[c.cost.money] : 0),
        -mean((o) => (o.hurt ? hull[o.hurt] : 0)), -(c.cost.ms ? ms[c.cost.ms] : 0), -(c.cost.supply ?? 0),
        mean((o) => (o.find ? 1 : 0)), mean((o) => (o.clue ? 1 : 0)), mean((o) => (o.rumor ? 1 : 0)),
      ];
    };
    for (const e of events.filter((x) => x.kind !== "land")) {
      const [a, b, ...rest] = e.choices.filter((c) => !c.pass && !c.fight && c.role === undefined);
      if (a === undefined || b === undefined || e.choices.some((c) => c.fight)) continue;
      expect(rest, e.id).toEqual([]);
      const x = worth(a, e.region ?? "near"), y = worth(b, e.region ?? "near");
      const beats = (p: number[], q: number[]) => p.every((n, i) => n >= q[i] - 1e-9) && p.some((n, i) => n > q[i] + 1e-9);
      expect(beats(x, y), `${e.id} ${a.label}가 늘 낫다`).toBe(false);
      expect(beats(y, x), `${e.id} ${b.label}가 늘 낫다`).toBe(false);
    }
  });

  it("첫째 단추가 늘 정답은 아니다. 해역마다 첫째가 가장 나은 사건은 셋에 하나에서 셋에 둘 사이다", () => {
    const { goods, hull, ms } = RULES.event, HOUR = { near: 1_100, fog: 2_400, far: 4_300, off: 6_000 }; // 한 시간에 버는 돈의 어림
    const mid = (xs: readonly (keyof typeof GOODS)[]) => xs.reduce((n, g) => n + GOODS[g], 0) / xs.length;
    const value = (c: Choice, region: Region): number => {
      const { rich } = RULES.region[region], any = mid(ANY_GOODS[region]), cash = RULES.event.money;
      const got = (o: Choice["outcomes"][number]) => (o.money ? cash[o.money] * rich : 0) + (o.goods ? goods[o.goods.size] * (o.goods.good === "any" ? any : GOODS[o.goods.good]) : 0) - (o.lose ? goods[o.lose] * any : 0) - (o.hurt ? hull[o.hurt] * RULES.repairPrice : 0) + (o.find || o.clue ? 400 : 0) + (o.rumor ? 20 : 0);
      return c.outcomes.reduce((n, o) => n + o.chance * got(o), 0) - (c.cost.money ? cash[c.cost.money] * rich : 0) - (c.cost.supply ?? 0) * RULES.supplyPrice - ((c.cost.ms ? ms[c.cost.ms] : 0) / 3_600_000) * HOUR[region];
    };
    for (const region of ["near", "fog", "far", "off"] as const) {
      const mine = events.filter((e) => (e.region ?? "near") === region && e.kind !== "land" && !e.choices.some((c) => c.fight));
      const first = mine.filter((e) => { const v = e.choices.filter((c) => c.role === undefined).map((c) => value(c, region)); return v[0] >= Math.max(...v); }).length / mine.length;
      expect(first, region).toBeGreaterThan(1 / 3); expect(first, region).toBeLessThan(2 / 3);
    }
  });

  it("상대마다 싸움이 열리는 사건이 하나 있고, 돈을 주고 보낼 수 있다", () => {
    expect(foes.map((f) => f.id)).toEqual(Object.keys(FOES));
    for (const { id } of seaFoes) {
      const meet = events.filter((e) => e.choices.some((c) => c.fight === id));
      expect(meet.map((e) => e.region), id).toEqual([id === "shell" || id === "twin" ? "far" : "fog"]);
      expect(meet[0].choices.some((c) => c.cost.money !== undefined), id).toBe(true);
    }
    for (const f of foes) { expect(Object.keys(f.tell).sort()).toEqual([...FOE_MOVES].sort()); expect(new Set(Object.values(f.tell)).size).toBe(FOE_MOVES.length); }
    for (const j of jobs) expect(j.foe !== undefined, j.id).toBe(j.kind === "hunt");
    expect(jobs.filter((j) => j.kind === "hunt").map((j) => j.region)).toEqual(["fog", "fog", "fog", "fog", "far", "far"]);
  });

  it("꿈의 상대 넷은 저마다 한 사건에서만 만나고, 수배는 셋뿐이다", () => {
    const wanted = [...WANTED.fog, ...WANTED.far];
    expect(foes.slice(7).map((f) => f.id)).toEqual([...wanted, FLAGSHIP]);
    const meets = dreamEvents.filter((e) => e.only);
    expect(meets.map((e) => [e.region, e.choices[0].fight])).toEqual([["fog", "redfox"], ["fog", "redhook"], ["far", "reddrum"]]);
    for (const e of meets) {
      // 지나치면 맡은 채로 남는다: 돈을 내거나 시간을 들인다.
      expect(e.choices.map((c) => Object.keys(c.cost)), e.id).toEqual([[], ["money"], ["ms"]]);
      for (const c of e.choices.slice(1)) expect(c.outcomes.map((o) => Object.keys(o).sort())).toEqual([["chance", "text"]]);
    }
    expect(dreamJobs.map((j) => [j.kind, j.region, j.foe])).toEqual([["hunt", "fog", "redfox"], ["hunt", "fog", "redhook"], ["hunt", "far", "reddrum"]]);
  });

  it("마지막 장면은 꿈마다 하나다. 상단과 약속과 새 이름은 값없이 셋 가운데 고르고, 기함은 맞서기뿐이다", () => {
    const last = dreamEvents.filter((e) => e.kind === "last");
    expect(last.map((e) => e.id)).toEqual(DREAMS.map((d) => `last-${d}`));
    for (const e of [last[0], last[1], last[3]]) { expect(e.choices).toHaveLength(3); for (const c of e.choices) expect([c.cost, c.fight, c.outcomes.map((o) => [o.chance, Object.keys(o).length])]).toEqual([{}, undefined, [[1, 2]]]); }
    expect(last[2].choices).toEqual([{ label: expect.any(String), cost: {}, fight: FLAGSHIP, outcomes: [] }]);
  });

  it("직책마다 제 솜씨를 쓸 사건이 있고, 그 선택은 늘 쓸 만하다", () => {
    const mine = events.flatMap((e) => e.choices.filter((c) => c.role !== undefined));
    for (const role of new Set(Object.values(CREW).map((c) => c.role))) expect(mine.filter((c) => c.role === role).length, role).toBeGreaterThanOrEqual(2);
    for (const c of mine) { expect([{}, { money: "s" }], c.label).toContainEqual(c.cost); expect(c.outcomes.some((o) => o.money || o.goods || o.clue), c.label).toBe(true); }
  });

  it("탐사에서 찍은 칸의 사건은 하나고, 결과 0이 찾았을 때다", () => {
    const land = events.filter((e) => e.kind === "land");
    expect(land.map((e) => [e.id, e.region])).toEqual([["x-land", "far"], ["o-land", "off"]]);
    const [deep, round, mast] = land[0].choices;
    for (const c of land.flatMap((e) => e.choices)) { expect(c.outcomes[0]).toMatchObject({ chance: 0, find: true }); expect(c.outcomes.slice(1).some((o) => o.find)).toBe(false); expect(c.outcomes.slice(1).reduce((n, o) => n + o.chance, 0)).toBeCloseTo(1, 9); }
    expect([deep, round, mast].map((c) => c.cost)).toEqual([{ ms: "s" }, {}, {}]);
    expect([deep.outcomes[1].goods, round.outcomes[1].money, mast.outcomes[1].look]).toEqual([{ good: "any", size: "m" }, "s", true]);
    // 지도 밖도 같은 셋이다. 옆 칸에 있을 때의 말은 따로 없다: 둘레가 밝혀져 무엇이 어른거리는지 보인다
    const [a, b, d] = land[1].choices;
    expect([a, b, d].map((c) => c.cost)).toEqual([{ ms: "s" }, {}, {}]);
    for (const o of a.outcomes.slice(1)) expect(o.goods).toEqual({ good: "any", size: "s" }); for (const o of b.outcomes.slice(1)) expect(o.money).toBe("s"); for (const o of d.outcomes.slice(1)) expect(o.look).toBe(true);
    // 옆 칸에 섬이 있을 때의 말은 돛대에만 하나 있고, 뽑기로는 나오지 않는다
    expect(events.flatMap((e) => e.choices.flatMap((c) => c.outcomes.filter((o) => o.near)))).toEqual([mast.outcomes.at(-1)]); expect(mast.outcomes.at(-1)).toMatchObject({ chance: 0, look: true, near: true });
  });

  it("발견물 넷은 배의 부품을 준다", () => {
    const parts = discoveries.flatMap((d) => (d.gift.kind === "part" ? [d.gift.part] : []));
    expect(parts.sort()).toEqual(["gun-star", "hold-whale", "plate-shell", "sail-moon"]);
  });

  it("좁은 자리에 들어간다", () => {
    for (const p of ports) expect(len(p.name), p.name).toBeLessThanOrEqual(5);
    for (const f of foes) expect(len(f.name), f.name).toBeLessThanOrEqual(6);
    for (const p of ports) expect(len(p.dim), p.dim).toBeLessThanOrEqual(8);
    for (const d of discoveries) expect(len(d.name), d.name).toBeLessThanOrEqual(8);
    for (const x of [...Object.values(GOOD_TEXT), ...Object.values(PART_TEXT)]) { expect(len(x.name), x.name).toBeLessThanOrEqual(8); expect(len(x.line), x.line).toBeLessThanOrEqual(32); expect(x.line).not.toBe(""); }
    for (const f of foes) for (const t of Object.values(f.tell)) { expect(len(t), t).toBeLessThanOrEqual(40); expect(sentences(t), t).toBe(1); }
    for (const e of CATALOG.events) {
      expect(len(e.pill), e.pill).toBeLessThanOrEqual(10);
      for (const c of e.choices) expect(len(c.label), c.label).toBeLessThanOrEqual(12);
    }
  });

  it("한 번에 두 문장, 80자까지만 말한다", () => {
    const said = [
      ...ports.flatMap((p) => [p.text, p.person.hello, ...p.again]), ...discoveries.flatMap((d) => [d.text, d.again]),
      ...CATALOG.events.flatMap((e) => [e.text, ...e.choices.flatMap((c) => c.outcomes.map((o) => o.text))]),
      ...CATALOG.jobs.flatMap((j) => [j.ask, j.thanks]), ...tellers.map((t) => t.line), ...foes.flatMap((f) => [f.meet, f.hint, f.win, f.lose, f.bare, f.part]), ...texts(TIPS), ...texts(LINES),
      ...Object.values(DREAM_TEXT).flatMap((d) => [d.line, ...d.steps, d.done, d.next]),
    ];
    for (const s of said) {
      expect(sentences(s), s).toBeLessThanOrEqual(2);
      expect(len(s), s).toBeLessThanOrEqual(80);
    }
  });

  it("선원의 말은 저마다 다르고 자리에 들어간다", () => {
    const all = Object.values(CREW_TEXT);
    expect(new Set(all.map((c) => c.name)).size).toBe(all.length);
    for (const c of all) {
      expect(len(c.name), c.name).toBeLessThanOrEqual(4);
      expect(len(c.who), c.who).toBeLessThanOrEqual(28);
      expect(c.aboard).toHaveLength(3);
      for (const t of [c.hello, c.back, ...c.aboard]) { expect(sentences(t.replaceAll("…", ",")), t).toBeLessThanOrEqual(2); expect(len(t), t).toBeLessThanOrEqual(75); }
    }
    for (const s of Object.values(SKILL_TEXT)) expect(len(s), s).toBeLessThanOrEqual(22);
    for (const x of [...Object.values(SHIP_TEXT), ...Object.values(FACTION_TEXT)]) { expect(len(x.line), x.line).toBeLessThanOrEqual(44); expect(sentences(x.line), x.line).toBe(1); }
  });

  it("선원마다 사연이 네 토막이고 자리에 들어간다", () => {
    expect(Object.keys(TALES).sort()).toEqual(Object.keys(CREW).sort());
    for (const [id, tales] of Object.entries(TALES)) {
      expect(tales, id).toHaveLength(RULES.tale.at.length);
      expect(new Set(tales.map((t) => t.title)).size, id).toBe(4);
      for (const t of tales) { expect(len(t.title), t.title).toBeLessThanOrEqual(9); expect(t.said).toHaveLength(2); for (const s of t.said) { expect(len(s), s).toBeLessThanOrEqual(75); expect(sentences(s.replaceAll("…", ",")), s).toBeLessThanOrEqual(2); } }
    }
  });

  it("편드는 의뢰는 두 세력이 다르고, 세력마다 둘씩이다", () => {
    const sides = jobs.flatMap((j) => (j.side === undefined ? [] : [j.side]));
    for (const s of sides) expect(s.up).not.toBe(s.down);
    for (const f of FACTIONS) expect(sides.filter((s) => s.up === f), f).toHaveLength(2);
  });

  it("선장 이름 후보는 서른이고 여덟 글자 안이다. 서로도, 만나는 사람들과도 겹치지 않는다", () => {
    expect(NAMES).toHaveLength(30); expect(new Set(NAMES).size).toBe(30);
    const people = [...Object.values(CREW_TEXT).map((c) => c.name), ...ports.map((p) => p.person.name), ...tellers.map((t) => t.name), ...foes.map((f) => f.name)];
    for (const n of NAMES) { expect(len(n), n).toBeLessThanOrEqual(8); expect(n, n).toBe(n.trim()); expect(people.some((p) => p.split(/[ ·]/).includes(n)), n).toBe(false); }
  });

  it("꿈의 이름은 목표와 같고 저마다 걸음이 셋이다", () => {
    for (const d of DREAMS) { expect(DREAM_TEXT[d].steps).toHaveLength(3); expect(len(DREAM_TEXT[d].name)).toBeLessThanOrEqual(10); expect(len(DREAM_TEXT[d].line)).toBeLessThanOrEqual(44); for (const s of T.goal.dream[d].steps) expect(len(s), s).toBeLessThanOrEqual(14); }
  });

  it("지도 밖의 곳마다 꼬리말이 있고, 어떤 이름 후보든 여덟 글자 안이며 서로 겹치지 않는다", () => {
    const { heads, last, lastTail } = CATALOG.naming, tails = off(discoveries).map((d) => d.tail!);
    expect(heads).toHaveLength(40); expect(last.map((x) => x.length)).toEqual([12, 12, 12]); expect(lastTail).toBe("끝섬");
    expect(discoveries.filter((d) => d.tail !== undefined).map((d) => d.region)).toEqual(Array(6).fill("off"));
    expect(new Set([...heads, ...last.flat()]).size).toBe(76); expect(new Set([...tails, lastTail]).size).toBe(7);
    for (const n of [...heads.flatMap((h) => tails.map((t) => `${h} ${t}`)), ...last.flat().map((h) => `${h} ${lastTail}`)]) { expect(placeNameSchema.parse(n)).toBe(n); expect(len(n), n).toBeLessThanOrEqual(8); }
  });

  it("이야기는 여덟 자리이고, 자리마다 언제나 쓸 수 있는 문장이 있다", () => {
    expect(STORY).toHaveLength(8);
    for (const lines of STORY) { expect(lines.length).toBeGreaterThanOrEqual(3); expect(lines.some((l) => l.when === undefined)).toBe(true); }
  });

  it("어떤 선장의 이야기든 두 문장 80자를 지키고, 이름 자리가 비지 않는다", () => {
    const crewIds = Object.keys(CREW) as CrewId[], seen = new Set<string>();
    const copy = { cat: CATALOG, CREW_TEXT, SHIP_TEXT, story: storyTextKo };
    // 지은 이름은 0~3개이고, 마지막 섬은 있을 때도 없을 때도 있다. 사용자가 쓴 이름에는 한글이 아닌 것도 있다.
    const WORDS = ["늦잠 여울", "Blue Bay", "🐳", "하품 물굽이 3", "ㅋㅋ", "김밥 골짜기", "여덟글자까지된다"];
    const namesFor = (i: number): Past["names"] => [...off(discoveries).slice(0, i % 4).map((d, k) => ({ id: d.id, cell: [k, 0] as [number, number], name: WORDS[(i + k) % WORDS.length] })), ...(i % 5 < 3 ? [{ id: "last", cell: null, name: "샛별 끝섬" }] : [])];
    for (let i = 0; i < 3000; i++) {
      const pick = <X>(xs: readonly X[], k: number): X => xs[Math.floor(i / k) % xs.length];
      const dream = DREAMS[i % DREAMS.length] as DreamId, crew = crewIds.slice(i % 8, (i % 8) + (i % 9)).map((id, k) => ({ id, sailed: 30 - k, tale: (i + k) % 5 }));
      const p: Past = {
        n: 1 + (i % 3), name: null, dream, done: { choice: pick([0, 1, 2], 3), ...(dream === "fleet" ? { turns: 5, ...(i % 8 > 3 ? { mate: true as const } : {}) } : {}) },
        since: i % 4 === 0 ? null : 0, until: 86_400_000 * (i % 90), arrivals: 40 + (i % 60), start: pick(near(ports), 2).id, tone: i,
        look: { ship: pick(Object.keys(SHIP_TEXT) as Past["look"]["ship"][], 2), sail: "sail-plain", dye: i % 3 ? null : pick(ports, 5).id, grade: 3 },
        crew, heir: i % 2 ? crew[0]?.id ?? null : null, found: discoveries.slice(i % 9, (i % 9) + (i % 13)).map((d) => d.id), best: 500 * (i % 60),
        grown: ports.slice(i % 7, (i % 7) + (i % 5)).map((x) => x.id), names: namesFor(i), beaten: dream === "fleet" ? ["red", "redfox"] : i % 2 ? ["red"] : i % 3 ? ["ghost"] : [], fought: i % 5 === 0 ? null : dream === "fleet" || i % 2 === 1 || i % 3 !== 0,
      };
      for (const s of storyOf(p, copy)) seen.add(s);
    }
    for (const s of seen) { expect(s).not.toMatch(/어느 (항구|섬|선원|배)|undefined|NaN|당신|에 의해|—/); expect(sentences(s), s).toBeLessThanOrEqual(2); expect(len(s), s).toBeLessThanOrEqual(80); }
    // 마지막 섬의 이름은 넷째 꿈의 문장 셋에만 나오고, 조사가 맞다.
    expect([...seen].filter((s) => s.includes("샛별 끝섬"))).toHaveLength(3); expect([...seen].join()).not.toMatch(/끝섬(라고|라는)|여울(라고|는 )|Bay(이라고|은 )/);
    expect([...seen].filter((s) => s.includes("부선장에게 지휘"))).toEqual([expect.stringContaining("5수")]); // 부선장이 이겨도 몇 수인지 남는다
    // 준비한 문장이 거의 다 쓰인다.
    expect(seen.size).toBeGreaterThan(STORY.flat().length);
  });

  it("지도 밖은 밝은 곳이다. 어둡고 무서운 말과 달에 앉은 낚시꾼이 없다", () => {
    for (const t of texts([off(ports), off(discoveries), off(CATALOG.events), off(CATALOG.jobs), CATALOG.events.find((e) => e.id === "last-chart"), DREAM_TEXT.chart, CATALOG.naming, T.offmap, T.naming])) expect(t).not.toMatch(/미쳐|미친|심연|지옥|저주|악몽|유령|시체|죽[은어음]|핏|괴물|비명|초승달|낚싯/);
  });

  it("쓰지 않기로 한 말이 없다", () => {
    for (const s of texts([CATALOG, TIPS, LINES, GOOD_TEXT, PART_TEXT, SHIP_TEXT, CREW_TEXT, FACTION_TEXT, SKILL_TEXT, TALES, DREAM_TEXT, NAMES, T])) {
      expect(s).not.toMatch(/당신|그것은|에 의해|되어지|하는 것이 가능|—|\*\*/);
      expect(s, s).toBe(s.trim());
    }
  });
});

// 옛 일지는 선택과 결과의 번호로 글을 찾는다. 순서를 바꾸거나 사이에 끼우면 지난 일의 글이 달라진다.
// 새 결과는 늘 맨 뒤에 붙인다. 글만 다듬었을 때와 뒤에 붙였을 때만 아래 파일을 함께 고친다.
it("사건 결과의 번호가 그대로다", () => {
  const actual = Object.fromEntries(CATALOG.events.flatMap(({ id, choices }) =>
    choices.flatMap(({ outcomes }, c) => outcomes.map(({ text }, o) => [`${id}/${c}/${o}`, text]))));
  expect(actual).toStrictEqual(outcomes);
});
