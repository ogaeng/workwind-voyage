// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it } from "vitest";
import { readBundle } from "../../shared/copy/bundle";
import { locales } from "../../server/generated/locales";
import { createCopy } from "../../frame/copy";
import type { Scene } from "../../frame/app";
import { inLast, lastScene } from "../../frame/scenes/last";
import { CATALOG } from "../../shared/content/index";
import { DREAM_TEXT } from "../../shared/content/captain";
import { LINES } from "../../shared/content/lines";
import type { Action, DreamId, View } from "../../shared/schema";
import { T } from "../../shared/text";
import { seaView } from "../helpers/view";
import { testEnv } from "./env";

let sent: Action[]; let scene: Scene;
const env = testEnv({ act: (a) => { sent.push(a); return true; } }, CATALOG);
beforeEach(() => { sent = []; scene = lastScene()(env); document.body.replaceChildren(scene.el); });
afterEach(() => scene.destroy());
const at = (dream: DreamId, sc: "ahead" | "open" | "name" | "result" | "seen", o: { arrived?: boolean; choice?: number } = {}): View => {
  const v = seaView();
  const choice = o.choice ?? null;
  return {
    ...v, ...(sc === "name" && (choice === 0 || choice === 1 || choice === 2) ? { naming: [{ at: "last", choice, order: [6, 1, 0], kept: null }] } : {}),
    sea: { ...v.sea!, to: v.sea!.from, arrived: o.arrived === true, last: { dream, scene: sc }, events: sc === "ahead" ? [] : [{ index: 0, id: `last-${dream}`, atMs: 1, state: sc === "open" ? "open" : "done", choice, outcome: o.choice === undefined ? null : 0, can: [true, true, true] }] },
  };
};
const event = (dream: DreamId) => CATALOG.events.find((e) => e.id === `last-${dream}`)!;
const seen = () => [...scene.el.querySelectorAll<HTMLButtonElement>("button")].filter((b) => !b.closest("[hidden]"));
const btns = () => seen().map((b) => b.textContent);
const press = (s: string) => seen().find((b) => b.textContent === s)!.click();

it("장면이 열렸거나 결과를 볼 때만 바다를 덮는다", () => {
  expect((["ahead", "open", "result", "seen"] as const).map((s) => inLast(at("trade", s)))).toEqual([false, true, true, false]); expect(inLast(at("chart", "name", { choice: 0 }))).toBe(true); expect(inLast(seaView())).toBe(false);
});
it("상단과 약속은 셋 가운데 고른다. 도착했으면 입항하기도 있다", () => {
  for (const d of ["trade", "promise"] as const) {
    scene.update(at(d, "open"), true); expect(scene.el.textContent).toContain(event(d).text); expect(scene.el.querySelector("h2")!.textContent).toBe(DREAM_TEXT[d].last); expect(btns()).toEqual(event(d).choices.map((c) => c.label));
    scene.update(at(d, "open", { arrived: true }), true); expect(btns()).toEqual([...event(d).choices.map((c) => c.label), T.last.enter]);
  }
  press(event("promise").choices[2].label); press(T.last.enter); expect(sent).toEqual([{ type: "choose", event: 0, choice: 2 }, { type: "enter" }]);
});
it("기함은 맞서기뿐이다. 도착했어도 지나칠 수 없다", () => {
  scene.update(at("fleet", "open", { arrived: true }), true); expect(btns()).toEqual([event("fleet").choices[0].label]); press(btns()[0]!); expect(sent).toEqual([{ type: "choose", event: 0, choice: 0 }]);
});
it("고른 결과를 보이고 계속을 누른다. 기함을 이긴 결말은 하나다", () => {
  scene.update(at("trade", "result", { choice: 1 }), true); expect(scene.el.textContent).toContain(event("trade").choices[1].outcomes[0].text); expect(btns()).toEqual([T.last.next]);
  scene.update(at("fleet", "result", { choice: 0, arrived: true }), true); expect(scene.el.textContent).toContain(LINES.fleetWon); expect(btns()).toEqual([T.last.next]); press(T.last.next); expect(sent).toEqual([{ type: "lastSeen" }]);
});
it("고르는 중에 도착해도 단추와 초점이 그대로다", () => {
  scene.update(at("trade", "open"), true); const b = seen()[2]; b.focus();
  scene.update(at("trade", "open", { arrived: true }), true); expect(document.activeElement).toBe(b); expect(btns()).toHaveLength(4);
  scene.update(at("trade", "result", { choice: 0, arrived: true }), true); expect(btns()).toEqual([T.last.next]);
});
it("같은 장면이면 단추와 초점이 남고, 결과로 넘어가면 계속에 초점이 간다. 끊기면 막힌다", () => {
  scene.update(at("trade", "open"), true); const b = seen()[0]; b.focus(); scene.update(at("trade", "open"), true); expect(document.activeElement).toBe(b);
  scene.update(at("trade", "result", { choice: 0 }), true); expect(document.activeElement?.textContent).toBe(T.last.next); scene.update(at("trade", "result", { choice: 0 }), false); expect(seen()[0].disabled).toBe(true);
});

it("마지막 섬의 직접 쓰기는 검수된 약칭을 쓰고 단추의 읽기 이름은 전체 문구다", () => {
  const english = createCopy(readBundle(locales.en, "en"));
  const v = at("chart", "name", { choice: 1, arrived: true });
  const words = testEnv({ copy: english });
  scene.destroy(); scene = lastScene()(words); document.body.replaceChildren(scene.el);
  scene.update(v, true);
  const write = scene.el.querySelector<HTMLButtonElement>('[data-act="nameWrite"]')!;
  expect(write.querySelector(".name-write-short")?.textContent).toBe("Custom");
  expect(write.querySelector(".name-write-full")?.textContent).toBe("Type a name");
  expect(write.getAttribute("aria-label")).toBe("Type a name");
  expect(write.querySelectorAll('[aria-hidden="true"]')).toHaveLength(2);
  write.click();
  expect(document.activeElement).toBe(scene.el.querySelector("[data-nameplace] input"));
  expect(sent).toEqual([]);
});
it("이름을 지을 차례에는 고른 결과가 보이고 '계속'이 없다. 도착했으면 입항하기가 있다", () => {
  scene.update(at("chart", "name", { choice: 1 }), true); expect(scene.el.textContent).toContain(event("chart").choices[1].outcomes[0].text); expect(btns()).not.toContain(T.last.next);
  scene.update(at("chart", "name", { choice: 1, arrived: true }), true); press(T.last.enter); expect(sent).toEqual([{ type: "enter", lastName: "손뼉 끝섬" }]);
  scene.update(at("chart", "result", { choice: 1, arrived: true }), true); expect(btns()).toEqual([T.last.next]);
});
