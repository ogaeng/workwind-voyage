import { describe, expect, it } from "vitest";
import { applyAction } from "../../shared/game/act";
import { drawEvent } from "../../shared/game/events";
import { rng } from "../../shared/game/rng";
import { FOE_REP, FOES, RULES } from "../../shared/game/rules";
import type { Catalog } from "../../shared/content/types";
import type { FoeId, Rep } from "../../shared/schema";
import { testCatalog } from "../helpers/catalog";
import { MIN, atSea, event, fogGame } from "../helpers/game";

const R = RULES.rep;
const rep = (o: Partial<Rep> = {}): Rep => ({ blue: 0, lamp: 0, red: 0, ...o });
const cat: Catalog = {
  ...testCatalog,
  events: [...testCatalog.events, ...["y1", "y2"].map((id) => ({ ...testCatalog.events.find((e) => e.id === "a1")!, id, kind: "ship" as const, friend: "red" as const }))],
  jobs: [...testCatalog.jobs, { id: "side-red", region: "fog", kind: "carry", side: { up: "red", down: "blue" }, ask: "몰래 날라 주게.", thanks: "고맙네." }, { id: "side-blue", region: "fog", kind: "carry", side: { up: "blue", down: "red" }, ask: "날라 주게.", thanks: "고맙네." }],
};

// 바다와 입항에서 움직이는 평판. 규칙은 events.ts와 act.ts에 있다.
describe("항해와 평판", () => {
  it("입항할 때 풀린다", () => {
    const g = { ...atSea({ sailedMs: 10 * MIN, events: [] }), grade: 2, rep: rep({ red: -50 }) };
    expect(applyAction(g, { type: "enter" }, g.revision, { cat, now: 1 }).rep.red).toBe(-50 + R.calm);
  });
  it("이긴 상대에 따라 움직이고, 져도 움직이지 않는다", () => {
    const end = (foe: FoeId, win: boolean): Rep => {
      const side = { hull: 1, sail: 4, crew: 8 };
      const g = fogGame({ hull: 10, place: { at: "sea", voyage: { from: "q1", to: "q2", lengthMs: 9, sailedMs: 5, short: false, events: [event({ state: "done" })], fight: {
        foe, event: 0, me: win ? { hull: 10, sail: 4, crew: 4 } : side, them: win ? side : { hull: 8, sail: 4, crew: 8 }, range: 1, wind: 0, turn: 0, mends: 0, aids: [], mine: null, last: null, next: win ? "mend" : "heavy", shown: "iron", hits: null, end: null } } } });
      return applyAction(g, { type: "fight", move: "iron" }, g.revision, { cat, now: 1 }).rep;
    };
    for (const foe of Object.keys(FOES) as FoeId[]) {
      expect(end(foe, true), foe).toEqual({ ...rep(), ...FOE_REP[foe] });
      expect(end(foe, false), foe).toEqual(rep());
    }
  });
  it("발견은 등대지기회가 반긴다", () => {
    const sure: Catalog = { ...cat, events: [{ id: "x", region: "fog", kind: "horizon", pill: "시험", text: "시험.", choices: [{ label: "한다", cost: {}, outcomes: [{ chance: 1, text: "찾았다.", find: true }] }] }] };
    const g = fogGame({ place: { at: "sea", voyage: { from: "q1", to: "q2", lengthMs: 18 * MIN, sailedMs: 5 * MIN, short: false, fight: null, events: [event({ id: "x", state: "open" })] } } });
    const n = applyAction(g, { type: "choose", event: 0, choice: 0 }, g.revision, { cat: sure, now: 1 });
    expect(n.found).toHaveLength(1);
    expect(n.rep).toEqual(rep({ lamp: R.found }));
  });
  it("붉은 돛과 친하면 해적 대신 아는 배를 만난다", () => {
    const ids = (red: number): Set<string> => new Set(Array.from({ length: 400 }, (_, i) => drawEvent(fogGame({ rep: rep({ red }) }), cat, rng(i), { region: "fog", slot: 0, taken: [] }).id));
    const plain = ids(0), warm = ids(R.at.warm);
    for (const id of ["y1", "y2"]) { expect(plain).not.toContain(id); expect(warm).toContain(id); }
    for (const foe of ["raider", "gunner", "red"]) { expect(plain).toContain(`b-${foe}`); expect(warm).not.toContain(`b-${foe}`); }
    for (const foe of ["smuggler", "ghost"]) expect(warm).toContain(`b-${foe}`);
  });
});
