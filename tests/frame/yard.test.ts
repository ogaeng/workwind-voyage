// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it } from "vitest";
import { testEnv } from "./env";
import { frameOf } from "../../frame/draw/ship";
import { yardTab } from "../../frame/scenes/port/yard";
import type { View } from "../../shared/schema";
import { fakeCanvas, nextFrame, picture } from "./fake-canvas";
import { testCatalog as cat } from "../helpers/catalog";
import { portView } from "../helpers/view";

let fake: ReturnType<typeof fakeCanvas>, ready: (name: string) => boolean;
beforeEach(() => { fake = fakeCanvas(); });
afterEach(() => { fake.restore(); document.body.replaceChildren(); });
const im = picture(), env = testEnv({ art: (name) => (ready(name) ? im : null) }, cat);
const dock = (o: Partial<View>) => { const v = portView({ grade: 2, ...o }); return { ...v, port: { ...v.port!, id: "tea", yard: [], dye: 1200 } }; };

it("새 배의 그림이 늦게 오면, 오는 대로 미리보기가 그 배로 바뀐다", () => {
  const tab = yardTab(env, () => false), v = dock({ ship: "trade", dyes: { on: null, owned: [] } });
  const show = (): number => { tab.update(v, v.port, true); return tab.el.querySelector<HTMLCanvasElement>('[data-dye="tea"] canvas')!.width; };
  ready = (name) => !name.startsWith("trade-"); expect(show()).toBe(frameOf({ grade: 2, ship: "plain" }).w);
  ready = () => true; expect(show()).toBe(frameOf({ grade: 2, ship: "trade" }).w);
});
it("접힌 동안 원본 배가 도착하고 그림판이 복구되면 원본의 너비로 다시 펼친다", () => {
  const tab = yardTab(env, () => false), v = dock({ ship: "war" });
  const toggle = tab.el.querySelector<HTMLButtonElement>('[data-slot="dye"]')!;
  const preview = () => tab.el.querySelector<HTMLCanvasElement>('[data-dye="tea"] canvas');
  ready = name => !name.startsWith("war-");
  tab.update(v, v.port, true);
  const canvas = preview()!;
  expect(canvas.width).toBe(frameOf({ grade: 2, ship: "plain" }).w);
  canvas.dispatchEvent(new Event("contextlost"));
  toggle.click();
  expect(preview()).toBeNull();
  ready = () => true;
  tab.update(v, v.port, true);
  canvas.dispatchEvent(new Event("contextrestored"));
  toggle.click();
  expect(preview()!.width).toBe(frameOf({ grade: 2, ship: "war" }).w);
});
it("복구 도중 조선소 상태가 바뀌면 새 모습으로 미리보기를 다시 연다", async () => {
  ready = () => true;
  const tab = yardTab({ ...env, art: () => im }, () => false), v = dock({ ship: "plain" });
  document.body.replaceChildren(tab.el);
  tab.update(v, v.port, true);
  const box = tab.el.querySelector<HTMLElement>('[data-dye="tea"] .look')!;
  const canvas = box.querySelector("canvas")!;
  const layer = fake.drawn.get(canvas)![0] as HTMLCanvasElement;
  layer.dispatchEvent(new Event("contextlost"));
  fake.blockLayers(true);
  canvas.dispatchEvent(new Event("contextrestored"));
  const next = dock({ ship: "war" });
  tab.update(next, next.port, true);
  expect(box.hidden).toBe(true);
  fake.blockLayers(false);
  layer.dispatchEvent(new Event("contextrestored"));
  await nextFrame();
  expect(box.hidden).toBe(false);
  expect(canvas.width).toBe(frameOf(next).w);
  expect(fake.drawn.get(canvas)!.at(-1)).not.toBe(layer);
});
it("승급한 뒤 그림판이 복구돼도 팔지 않는 다음 배를 다시 내걸지 않는다", () => {
  ready = () => true;
  const tab = yardTab(env, () => false), before = portView(), after = portView({ grade: 2 });
  tab.update(before, before.port!, true);
  const box = tab.el.querySelector<HTMLElement>("[data-goal] .look")!;
  const canvas = box.querySelector("canvas")!;
  expect(box.hidden).toBe(false);
  canvas.dispatchEvent(new Event("contextlost"));
  tab.update(after, after.port!, true);
  canvas.dispatchEvent(new Event("contextrestored"));
  expect(box.hidden).toBe(true);
});
it("물감 줄마다 그 물감을 칠한 배가 보이고, 같은 모습이면 다시 그리지 않는다", () => {
  ready = () => true;
  const tab = yardTab(env, () => false), v = dock({ dyes: { on: "lamp", owned: ["salt", "lamp"] } }); tab.update(v, v.port, true);
  const seen = () => ["tea", "lamp", "salt", ""].map((id) => fake.drawn.get(tab.el.querySelector<HTMLCanvasElement>(`[data-dye="${id}"] canvas`)!)!);
  expect(new Set(seen().map((x) => x[0])).size).toBe(4);
  tab.update({ ...v, revision: 2, money: 5 }, v.port, true); expect(seen().map((x) => x.length)).toEqual([1, 1, 1, 1]);
  tab.el.querySelector('[data-dye="lamp"] canvas')!.dispatchEvent(new Event("contextrestored"));
  const restored = seen();
  expect(restored.map((x) => x.length)).toEqual([1, 2, 1, 1]);
  expect(restored[1][1]).toBe(restored[1][0]);
});

it("펼친 물감 칸에서 언어를 바꿔도 단추와 미리보기는 그대로다", () => {
  ready = () => true;
  let copy = env.copy, revision = 0;
  const tab = yardTab({ ...env, get copy() { return copy; }, get copyRevision() { return revision; } }, () => false);
  const v = dock({ dyes: { on: null, owned: [] }, money: 1_200 });
  document.body.append(tab.el);
  try {
    tab.update(v, v.port, true);
    const fold = tab.el.querySelector('button[data-slot="dye"]')!;
    const row = tab.el.querySelector('[data-dye="tea"]')!, button = row.querySelector("button")!;
    const canvas = row.querySelector("canvas")!;
    const original = fake.drawn.get(canvas)!.length;
    button.focus();
    expect(document.activeElement).toBe(button);
    copy = { ...copy, DYE_TEXT: { ...copy.DYE_TEXT, tea: { name: "A very long localized sail dye name", line: "DYE-LINE" } } };
    revision++;
    tab.update(v, v.port, true);
    expect(fold.getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement).toBe(button);
    expect(row.querySelector(".name")?.textContent).toBe("A very long localized sail dye name");
    expect(button.querySelector(".sr")?.textContent?.trim()).toBe("A very long localized sail dye name");
    expect(row.querySelector(".line")?.textContent).toBe("DYE-LINE");
    expect(fake.drawn.get(canvas)).toHaveLength(original);
  } finally {
    tab.el.remove();
  }
});
