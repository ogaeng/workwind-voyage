// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import type { Env, Scene } from "../../frame/app";
import { retireScene } from "../../frame/scenes/retire";
import { NAMES } from "../../shared/content/captain";
import { storyOf } from "../../shared/game/story";
import type { Action, CrewId, Past, View } from "../../shared/schema";
import { T } from "../../shared/text";
import { testCatalog as cat } from "../helpers/catalog";
import { portView, seaView } from "../helpers/view";
import { testEnv } from "./env";

let sent: [Action, number | undefined][]; let backs: number; let ok: boolean; let scene: Scene;
let env: Env;
beforeEach(() => {
  sent = []; backs = 0; ok = true;
  env = testEnv({ act: (a, at) => { if (ok) sent.push([a, at]); return ok; }, back: () => { backs += 1; } }, cat);
  scene = retireScene()(env); document.body.replaceChildren(scene.el);
});
const me: Past = { n: 1, name: "파도", dream: "trade", done: { choice: 0 }, since: 0, until: 86_400_000 * 9, arrivals: 70, start: "p1", tone: 3, look: { ship: "plain", sail: "sail-plain", dye: null, grade: 2 }, crew: [{ id: "star", sailed: 30, tale: 2 }], heir: null, found: ["f1"], names: [], best: 12_000, grown: ["p1"], beaten: [], fought: false };
const mates = (...ids: CrewId[]): View["crew"] => ids.map((id) => ({ id, aboard: true, mood: 5, sailed: 9, tale: 2 }));
const view = (o: Partial<View> = {}, base = portView()): View => ({ ...base, revision: 7, crew: mates("star"), money: 4321, codex: ["f1", "f2"], captain: { ...base.captain, name: "파도", dream: "trade", ask: "seen", me }, ...o });
const q = <E extends HTMLElement = HTMLElement>(sel: string) => [...scene.el.querySelectorAll<E>(sel)].filter((e) => !e.closest("[hidden]"));
const btn = (act: string) => q<HTMLButtonElement>(`[data-act="${act}"]`)[0];
const head = () => q("h3")[0].textContent!;
const text = () => scene.el.querySelector(".body")!.textContent!;
const toLast = () => { btn("next").click(); q('[data-heir="star"]')[0].click(); btn("next").click(); q('[data-act="name"]')[0].click(); btn("next").click(); };

it("네 장을 차례로 넘긴다. 이야기, 사람, 이름, 떠나기", () => {
  scene.update(view(), true);
  expect(head()).toBe("1/4 · 이야기"); for (const s of storyOf(me, env.copy).slice(0, -1)) expect(text()).toContain(s);
  btn("next").click(); expect(head()).toBe("2/4 · 함께 갈 사람"); expect(document.activeElement).toBe(q("h3")[0]); expect(btn("next").disabled).toBe(true);
  q('[data-heir="star"]')[0].click(); btn("next").click(); expect(head()).toBe("3/4 · 다음 선장"); expect(btn("next").disabled).toBe(true);
  const name = q('[data-act="name"]')[2]; expect(NAMES).toContain(name.textContent); name.click(); btn("next").click(); expect(head()).toBe("4/4 · 새 바다로");
  for (const s of [T.retire.codex(2), "돈 4,321G", T.retire.noBack, `${name.textContent}${T.captain.nth(2)}`]) expect(text()).toContain(s);
  expect(sent).toEqual([]); btn("retire").click(); expect(sent).toEqual([[{ type: "retire", captain: 1, heir: "star", name: name.textContent }, 7]]);
  expect(btn("retire").disabled).toBe(true); expect(btn("retire").textContent).toBe(T.retire.going);
});
it("혼자 갈 수 있고, 탄 선원이 없으면 그대로 넘어간다", () => {
  scene.update(view(), true); btn("next").click(); btn("alone").click(); expect(btn("next").disabled).toBe(false);
  scene = retireScene()(env); document.body.replaceChildren(scene.el); scene.update(view({ crew: [] }), true); btn("next").click(); expect(text()).toContain(T.retire.noCrew); expect(btn("next").disabled).toBe(false);
  btn("next").click(); q('[data-act="name"]')[0].click(); btn("next").click(); btn("retire").click(); expect(sent[0][0]).toMatchObject({ heir: null });
});
it("그만두기는 아무것도 보내지 않고, 이전으로 돌아가도 고른 것이 남는다", () => {
  scene.update(view(), true); toLast(); btn("prev").click(); expect(q('[data-act="name"][aria-pressed="true"]')).toHaveLength(1); btn("prev").click(); expect(q('[data-heir="star"]')[0].getAttribute("aria-pressed")).toBe("true"); btn("back").click(); expect([sent, backs]).toEqual([[], 1]);
});
it("이름은 여덟 글자까지이고 빈칸만으로는 못 넘어간다. 쓰던 글은 고치지 않는다", () => {
  scene.update(view(), true); btn("next").click(); btn("alone").click(); btn("next").click();
  const input = q<HTMLInputElement>("input")[0], type = (s: string) => { input.value = s; input.dispatchEvent(new Event("input")); return btn("next").disabled; };
  expect(["   ", "아홉글자가넘는이름", "여덟글자의이름임", " 파 도 "].map(type)).toEqual([true, true, false, false]);
  input.value = "하"; input.dispatchEvent(new Event("input")); scene.update(view({ revision: 8 }), true); expect(input.value).toBe("하"); expect(q("input")[0]).toBe(input); // 새 상태가 와도 조합 중인 칸이 그대로다
});
it("답이 오지 않아도 닫을 수 있다. 취소가 아니므로 그만두기라고 하지 않고, 초점을 막힌 단추에 두지 않는다", () => {
  scene.update(view(), true); toLast(); expect(btn("back").textContent).toBe(T.retire.quit); btn("retire").focus(); btn("retire").click();
  expect(btn("back").textContent).toBe(T.retire.close); expect(document.activeElement).toBe(q("h3")[0]); scene.update(view(), true);
  expect([btn("retire").disabled, btn("prev").disabled, btn("back").disabled]).toEqual([true, true, false]); btn("back").click(); expect(backs).toBe(1);
});
it("언어 변경은 은퇴 마지막 장과 제출 대기를 건드리지 않는다", () => {
  const v = view(); scene.update(v, true); toLast();
  btn("retire").click();
  const headNode = q("h3")[0], title = head();
  Object.assign(env, { copyRevision: env.copyRevision + 1, copy: {
    ...env.copy, locale: "en", T: { ...env.copy.T, retire: { ...env.copy.T.retire, page: (n: number) => `P${n}`, going: "Pending" } },
  } });
  scene.update(v, true);
  expect(head()).not.toBe(title); expect(head()).toBe("P4");
  expect(document.activeElement).toBe(headNode); expect(btn("retire").disabled).toBe(true); expect(btn("retire").textContent).toBe("Pending");
  expect(sent).toHaveLength(1);
});
describe("답이 왔는데 선장이 그대로일 때", () => {
  it("저장하지 못했으면 그 까닭을 말하고 다시 누를 수 있다", () => {
    scene.update(view(), true); toLast(); btn("retire").click(); scene.update(view(), true); expect(btn("retire").disabled).toBe(true); // 시계만 흐른 상태가 와도 기다린다
    scene.update(view({ problem: { kind: "retire" } as View["problem"] }), true); expect(q('[role="alert"]')[0].textContent).toBe(T.problem.retire); expect(btn("retire").disabled).toBe(false);
    btn("retire").click(); expect(sent).toHaveLength(2);
  });
  it("그사이 달라졌으면 넷째 장을 새로 보이고 새 번호로 보낸다", () => {
    scene.update(view(), true); toLast(); scene.update(view({ revision: 9, money: 11 }), true); expect(q('[role="alert"]')[0].textContent).toBe(T.retire.stale); expect(text()).toContain(T.port.won(11)); btn("retire").click(); expect(sent[0][1]).toBe(9);
  });
  it("데려갈 사람이 내렸으면 둘째 장으로 간다", () => {
    scene.update(view(), true); toLast(); scene.update(view({ revision: 9, crew: mates("gull") }), true); expect(head()).toContain(T.retire.steps[1]); expect(q('[role="alert"]')[0].textContent).toBe(T.retire.heirLeft); expect(btn("next").disabled).toBe(true);
  });
  it("다른 창에서 출항했거나 끊기면 떠나지 못한다", () => {
    scene.update(view(), true); toLast(); scene.update(view({}, seaView()), true); expect(btn("retire").disabled).toBe(true); expect(q('[role="alert"]')[0].textContent).toBe(T.captain.atPort);
    scene.update(view(), false); expect(btn("retire").disabled).toBe(true); scene.update(view(), true); expect(btn("retire").disabled).toBe(false);
  });
});

it("이름을 적은 선장이 떠날 때는 남는 이름을 말한다. 적지 않았으면 말하지 않는다", () => {
  scene.update(view(), true); toLast(); expect(text()).not.toContain(T.retire.names("").trim());
  const named = { ...me, names: [{ id: "rapids", cell: [4, 0] as [number, number], name: "늦잠여울" }, { id: "last", cell: null, name: "<i>끝섬</i>" }] }, v = view();
  scene = retireScene()(env); document.body.replaceChildren(scene.el); scene.update({ ...v, captain: { ...v.captain, me: named } }, true); toLast(); expect(text()).toContain(T.retire.names("늦잠여울, <i>끝섬</i>")); expect(scene.el.querySelector("i")).toBeNull();
});
