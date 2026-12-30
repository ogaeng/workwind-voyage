// @vitest-environment happy-dom
import { expect, it } from "vitest";
import { goalLines } from "../../frame/scenes/bits";
import { hintLines } from "../../frame/scenes/jobs";
import { RULES } from "../../shared/game/rules";
import { makeView } from "../../shared/game/view";
import type { Captain, DreamId, Game, View } from "../../shared/schema";
import { T } from "../../shared/text";
import { captain } from "../helpers/game";
import { atOff, offCatalog as cat } from "../helpers/off";
import { testEnv } from "./env";

// 지도 밖의 목표와 귀띔이 실제로 어떤 글이 되는지
const c = (dream: DreamId | null, over: Partial<Captain> = {}): Captain => captain({ ask: "seen", dream, ...over });
const view = (port: string, over: Partial<Game>): View => makeView(atOff(port, over), { cat, blowing: false, codex: [], notices: [], problem: null });
const env = testEnv({}, cat);
const goal = (v: View): string => { const g = goalLines(env); g.update(v); return g.el.textContent!; };
const THREE = ["y1", "y2", "x1"], G = T.goal, H = T.port.hint;

it("이름 적기의 꿈: 조각이 셋이고 배가 없으면 이름이 아니라 배와 그 값을 말한다", () => {
  const s = goal(view("z1", { grade: 3, found: THREE, captain: c("chart") }));
  expect(s).toContain(G.ship4(T.port.won(RULES.grade4Price))); expect(s).toContain("16,000G"); for (const step of G.dream.chart.steps) expect(s).not.toContain(step);
});
it("이름 적기의 꿈: 먼 바다의 배가 없으면 그 배부터, 찾은 곳에 이름이 없으면 이름 짓기를 함께 말한다", () => {
  const big = goal(view("q1", { grade: 2, captain: c("chart") })); expect(big).toContain(G.big); expect(big).toContain(G.dream.chart.steps[0]);
  const name = goal(view("z1", { found: [...THREE, "rapids"], captain: c("chart") })); expect(name).toContain(G.toName); expect(name).toContain(G.dream.chart.steps[1]);
  expect(goal(view("z1", { found: THREE, captain: c("chart") }))).not.toContain(G.toName);
});
it("꿈이 없는 선장: 조각, 배, 찾기", () => {
  const six = ["y1", "y2", "y3", "y4", "y5", "y6"], at = (grade: number, found: string[]) => goal(view("z1", { grade, found }));
  expect(at(3, six)).toContain(G.shards(2, 3)); expect(at(3, [...six, "x1"])).toContain(G.ship4(T.port.won(RULES.grade4Price))); expect(at(3, [...six, "x1"])).toContain(G.ship4Note);
  expect(at(4, [...six, "x1", "rapids"])).toContain(G.off(1, 4));
});
it("귀띔: 배를 바꿀 수 있는 곳, 지도 밖으로 가는 길. 상단에게는 투자 이야기를 하지 않는다", () => {
  expect(hintLines(view("q2", { grade: 3, found: THREE, captain: c("chart") }), env.copy, "z1")).toContain(H.ship4);
  expect(hintLines(view("z1", { captain: c("chart") }), env.copy, "starnet")).toContain(H.off);
  const s = hintLines(view("z1", { captain: c("trade"), rep: { blue: 50, lamp: 50, red: 50 } }), env.copy, "starnet"); expect(s).not.toContain(H.off); for (const step of [1, 2, 3]) expect(s).not.toContain(H.grow(step));
});
