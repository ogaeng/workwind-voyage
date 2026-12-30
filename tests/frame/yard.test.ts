// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it } from "vitest";
import { testEnv } from "./env";
import { frameOf } from "../../frame/draw/ship";
import { yardTab } from "../../frame/scenes/port/yard";
import type { View } from "../../shared/schema";
import { fakeCanvas, picture } from "./fake-canvas";
import { testCatalog as cat } from "../helpers/catalog";
import { portView } from "../helpers/view";

let fake: ReturnType<typeof fakeCanvas>, ready: (name: string) => boolean;
beforeEach(() => { fake = fakeCanvas(); });
afterEach(() => { fake.restore(); });
const im = picture(), env = testEnv({ art: (name) => (ready(name) ? im : null) }, cat);
const dock = (o: Partial<View>) => { const v = portView({ grade: 2, ...o }); return { ...v, port: { ...v.port!, id: "tea", yard: [], dye: 1200 } }; };

it("새 배의 그림이 늦게 오면, 오는 대로 미리보기가 그 배로 바뀐다", () => {
  const tab = yardTab(env, () => false), v = dock({ ship: "trade", dyes: { on: null, owned: [] } });
  const show = (): number => { tab.update(v, v.port, true); return tab.el.querySelector<HTMLCanvasElement>('[data-dye="tea"] canvas')!.width; };
  ready = (name) => !name.startsWith("trade-"); expect(show()).toBe(frameOf({ grade: 2, ship: "plain" }).w);
  ready = () => true; expect(show()).toBe(frameOf({ grade: 2, ship: "trade" }).w);
});
it("물감 줄마다 그 물감을 칠한 배가 보이고, 같은 모습이면 다시 그리지 않는다", () => {
  ready = () => true;
  const tab = yardTab(env, () => false), v = dock({ dyes: { on: "lamp", owned: ["salt", "lamp"] } }); tab.update(v, v.port, true);
  const seen = () => ["tea", "lamp", "salt", ""].map((id) => fake.drawn.get(tab.el.querySelector<HTMLCanvasElement>(`[data-dye="${id}"] canvas`)!)!);
  expect(new Set(seen().map((x) => x[0])).size).toBe(4);
  tab.update({ ...v, revision: 2, money: 5 }, v.port, true); expect(seen().map((x) => x.length)).toEqual([1, 1, 1, 1]);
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
