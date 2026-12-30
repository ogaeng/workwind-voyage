// @vitest-environment happy-dom
import { existsSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EVENT_LIGHT, lightOf, type Light } from "../../frame/draw/light";
import { drawFightSea, drawSea, newWind, skyOf } from "../../frame/draw/sea";
import { lookOf } from "../../frame/draw/ship";
import { setSaver } from "../../frame/draw/screen";
import { fightScene } from "../../frame/scenes/fight";
import { seaScene } from "../../frame/scenes/sea";
import { CATALOG } from "../../shared/content/index";
import type { Fight, Region, View } from "../../shared/schema";
import { MIN } from "../helpers/game";
import { seaView } from "../helpers/view";
import { testEnv } from "./env";

type Draw = (g: CanvasRenderingContext2D, ms: number) => void;
const stage = vi.hoisted(() => ({ draw: null as unknown }));
vi.mock("../../frame/draw/stage", () => ({ overlap: () => 26, mountStage: (...a: unknown[]) => { stage.draw = a[4]; return () => {}; } }));

const H = 600;
/** 칠한 색과 붙인 그림을 적기만 하는 그림판. */
function paper(fillRect?: CanvasRenderingContext2D["fillRect"]) {
  const colors = new Set<string>(), sizes: number[] = [], captions: Parameters<CanvasRenderingContext2D["fillText"]>[] = [];
  const own: Record<string, unknown> = {
    canvas: { width: 300, height: H, offsetHeight: H }, fillRect,
    drawImage: (...a: unknown[]) => { sizes.push(a.length); },
    fillText: (...a: Parameters<CanvasRenderingContext2D["fillText"]>) => { captions.push(a); },
  };
  const g = new Proxy(own, { get: (o, k: string) => o[k] ?? (() => ({ addColorStop: () => {} })), set: (_o, k, v) => { if (k === "fillStyle") colors.add(String(v)); return true; } });
  return { g: g as unknown as CanvasRenderingContext2D, colors, sizes, captions };
}
let destroy = () => {};
afterEach(() => destroy());
/** 화면 하나를 띄워 v를 차례로 보이고, 마지막 그림에서 부른 하늘과 칠한 색을 돌려준다. */
function paint(make: typeof seaScene | typeof fightScene, views: View[], im: HTMLImageElement | null = null) {
  destroy();
  const asked: string[] = [], env = testEnv({ art: (name) => { asked.push(name); return name.startsWith("sky-") ? im : null; } });
  const scene = make()(env); destroy = () => scene.destroy();
  for (const v of views) scene.update(v, true);
  const p = paper(); asked.length = 0; (stage.draw as Draw)(p.g, 1000);
  return { ...p, sky: asked.filter((n) => n.startsWith("sky-")) };
}
type SeaEvent = NonNullable<View["sea"]>["events"][number];
/** 그 해역을 arrivals번째로 지나는 화면. 진짜 글의 사건을 쓰므로 사건은 화면에 바로 넣는다. */
const sail = (region: Region, arrivals: number, events: SeaEvent[] = [], sailedMs = 5 * MIN): View => {
  const v = seaView({ arrivals }, { sailedMs });
  return { ...v, sea: { ...v.sea!, events }, ports: v.ports.map((p) => ({ ...p, region })) };
};
const at = (id: string, over: Partial<SeaEvent> = {}): SeaEvent => ({ index: 0, id, atMs: 3 * MIN, state: "open", choice: null, outcome: null, can: [true, true, true, true], ...over });
const turn = (region: Region, n: number) => Array.from({ length: n }, (_, i) => lightOf(region, i));
const MOON = "#fff3c9", GLOW = "#ffe9ae";

describe("하늘의 때", () => {
  it("가까운 바다는 항해마다 낮, 노을, 밤으로 돌아가고 안개 바다와 먼 바다는 낮과 밤이 번갈아 온다", () => {
    expect(turn("near", 7)).toEqual(["day", "dusk", "night", "day", "dusk", "night", "day"]);
    for (const region of ["fog", "far", "off"] as const) expect(turn(region, 4)).toEqual(["day", "night", "day", "night"]);
  });
  it("바다와 때마다 하늘 그림이 있고, 한 바다의 때끼리는 서로 다르다", () => {
    for (const region of ["near", "fog", "far", "off"] as const) {
      const skies = [...new Set(turn(region, 6))].map((light: Light) => skyOf(region, light));
      expect(new Set(skies).size).toBe(skies.length);
      for (const sky of skies) expect(existsSync(join(__dirname, "../../art", region, `${sky}.webp`)), sky).toBe(true);
    }
  });
});

describe("화면에 뜬 하늘", () => {
  it("항해 화면은 그 바다의 하늘을 항해마다 바꿔 그린다", () => {
    const skies = (region: Region) => [0, 1, 2].map((n) => paint(seaScene, [sail(region, n)]).sky);
    expect(skies("near")).toEqual([["sky-day"], ["sky-dusk"], ["sky-night"]]);
    expect(skies("fog")).toEqual([["sky-mist"], ["sky-mistnight"], ["sky-mist"]]);
    expect(skies("far")).toEqual([["sky-far"], ["sky-farnight"], ["sky-far"]]);
    expect(skies("off")).toEqual([["sky-off"], ["sky-offnight"], ["sky-off"]]);
  });
  it("절전 중 끝난 포격이 절전을 끈 뒤에 뒤늦게 나오지 않는다", () => {
    const side = { hull: 7, sail: 4, crew: 5 };
    const fight: Fight = { foe: "gunner", event: 0, me: side, them: side, range: 1, wind: 0, turn: 0, mends: 2, aids: [], mine: null, last: null, shown: "heavy", next: "heavy", hits: null, end: null };
    const hit = { hull: 0, sail: 1, crew: 0 };
    const before = seaView({}, { fight });
    const after = seaView({}, { fight: { ...fight, turn: 1, mine: "chain", last: "chain", hits: { me: hit, them: hit }, me: { ...side, sail: 3 }, them: { ...side, sail: 3 } } });
    const shot = "#c8ccd8"; // 사슬
    expect(paint(fightScene, [before, after]).colors.has(shot)).toBe(true);
    destroy();
    const scene = fightScene()(testEnv());
    destroy = () => scene.destroy();
    setSaver(true);
    try {
      scene.update(before, true);
      scene.update(after, true);
    } finally { setSaver(false); }
    const p = paper();
    (stage.draw as Draw)(p.g, 1000);
    expect(p.colors.has(shot)).toBe(false);
  });
  it("진행 중인 포격의 긴 피해 자막은 글만 바뀌고 연출은 처음부터 다시 가지 않는다", () => {
    const side = { hull: 7, sail: 4, crew: 5 }, hit = { hull: 0, sail: 1, crew: 0 };
    const fight: Fight = { foe: "gunner", event: 0, me: side, them: side, range: 1, wind: 0, turn: 0, mends: 2, aids: [], mine: null, last: null, shown: "heavy", next: "heavy", hits: null, end: null };
    const before = seaView({}, { fight });
    const after = seaView({}, { fight: { ...fight, turn: 1, mine: "chain", last: "chain", hits: { me: hit, them: hit } } });
    const env = testEnv(), scene = fightScene()(env);
    destroy = () => scene.destroy();
    scene.update(before, true);
    scene.update(after, true);
    const p = paper(), draw = stage.draw as Draw;
    draw(p.g, 1000);
    draw(p.g, 1250);
    expect(p.captions.map(([line]) => line)).toEqual([env.copy.T.fight.damage(env.copy.T.fight.side.sail, 1), env.copy.T.fight.damage(env.copy.T.fight.side.sail, 1)]);
    p.captions.length = 0;
    const copy = env.copy, long = "Test label ".repeat(12);
    Object.assign(env, {
      copy: { ...copy, locale: "en", T: { ...copy.T, fight: { ...copy.T.fight, damage: (_side: string, n: number) => `${long}−${n}` } } },
      copyRevision: env.copyRevision + 1,
    });
    scene.refresh?.(after, true);
    scene.update(after, true);
    draw(p.g, 1300);
    expect(p.captions.map(([line]) => line)).toEqual([`${long}−1`, `${long}−1`]);
    for (const [, x, , width] of p.captions) {
      expect(width).toBeGreaterThan(0);
      expect(x - width! / 2).toBeGreaterThanOrEqual(0);
      expect(x + width! / 2).toBeLessThanOrEqual(p.g.canvas.width);
    }
    p.captions.length = 0;
    draw(p.g, 1600);
    expect(p.captions).toEqual([]);
  });
  it.each([200, 200.5])("전투 수평선이 칸에 걸치면 물빛이 포개지는 경계를 보존한다: %s", (low) => {
    const rows: number[] = [];
    const { g } = paper((x, y, w, h) => {
      if (x !== 0 || w !== g.canvas.width || y === 0) return;
      // 소수점에서 맞닿은 두 줄은 각각 칠해져야 한 칸에 두 색이 겹친다.
      if (!Number.isInteger(y)) expect(h).toBe(1);
      for (let i = 0; i < h; i++) rows.push(y + i);
    });
    const hz = drawFightSea(g, () => null, 1, newWind(), "near", "day", low);
    expect(rows).toEqual(Array.from({ length: Math.ceil(H - hz) }, (_, i) => hz + i));
  });
  it("전투 화면의 하늘은 그 항해의 하늘과 같다", () => {
    const side = { hull: 7, sail: 4, crew: 5 };
    const fight: Fight = { foe: "gunner", event: 0, me: side, them: side, range: 1, wind: 0, turn: 0, mends: 2, aids: [], mine: null, last: null, shown: "heavy", next: "heavy", hits: null, end: null };
    for (const region of ["fog", "far"] as const) for (const n of [0, 1]) {
      const v = seaView({ arrivals: n }, { fight }), there = { ...v, ports: v.ports.map((p) => ({ ...p, region })) };
      expect(paint(fightScene, [there]).sky, `${region} ${n}`).toEqual(paint(seaScene, [sail(region, n)]).sky);
    }
  });
  it("달과 물에 비친 달빛은 가까운 바다의 밤에만 있다. 다른 밤하늘에는 그림에 달이나 은하수가 있다", () => {
    for (const region of ["near", "fog", "far", "off"] as const) for (const n of [0, 1, 2]) {
      const { colors, sky } = paint(seaScene, [sail(region, n)]), night = sky[0] === "sky-night";
      expect([colors.has(MOON), colors.has(GLOW)], sky[0]).toEqual([night, night]);
    }
  });
  it("물빛과 다가오는 섬의 색도 때를 따라간다", () => {
    const seen = [0, 1, 2].map((n) => paint(seaScene, [sail("near", n, [], 9.5 * MIN)]).colors);
    const water = ["#2f9fcf", "#3a3f9c", "#2a4c98"], isle = ["#5f8fae", "#3a1f5e", "#131c47"];
    seen.forEach((colors, n) => { expect(water.map((c) => colors.has(c))).toEqual(water.map((_, i) => i === n)); expect(isle.map((c) => colors.has(c))).toEqual(isle.map((_, i) => i === n)); });
  });
  it("그림보다 높은 하늘에서 별이 박힌 것은 늘이지 않고 별을 그려 잇는다", () => {
    const im = { width: 360, height: 255 } as HTMLImageElement, stretched = (region: Region, n: number) => paint(seaScene, [sail(region, n)], im).sizes.includes(9);
    expect([0, 1, 2].map((n) => stretched("near", n))).toEqual([true, true, false]); expect(stretched("far", 1)).toBe(false); expect([stretched("off", 0), stretched("off", 1)]).toEqual([true, false]);
  });
  it("해나 달이 그려진 하늘은 흐르지 않는다. 흐르면 이어 붙인 그림의 달까지 둘이 보인다", () => {
    const im = { width: 360, height: 255 } as HTMLImageElement, wind = newWind(); wind.gone = 30; // 흐르는 하늘이면 이어 붙인 둘째 장이 화면에 들어온다
    const tiles = (region: Region, light: Light) => { const p = paper(); drawFightSea(p.g, (n) => (n === skyOf(region, light) ? im : null), 1, wind, region, light, 200); return p.sizes.filter((n) => n === 3).length; };
    expect([tiles("fog", "day"), tiles("fog", "night")]).toEqual([1, 1]); expect(tiles("far", "night")).toBe(2);
  });
  it("달은 낮은 화면에서도 위쪽 막대에 걸리지 않는다", () => {
    for (const h of [228, 300, 600, 860]) { const rows: number[] = []; const g = new Proxy({ canvas: { width: 300, height: h } } as Record<string, unknown>, { get: (o, k: string) => (k === "fillRect" ? (_x: number, y: number) => { if (o.fillStyle === MOON) rows.push(y); } : o[k] ?? (() => ({ addColorStop: () => {} }))) }) as unknown as CanvasRenderingContext2D;
      drawSea(g, () => null, { share: 0.5, blowing: true, light: "night", region: "near", event: null, scene: null, ship: lookOf(seaView()), bond: 1, step: 0 }, 1000, newWind()); expect(Math.min(...rows), String(h)).toBeGreaterThan(46); expect(Math.max(...rows), String(h)).toBeLessThan(h * 0.64); }
  });
  it("전투의 바탕도 해역과 때의 하늘을 그린다", () => {
    const asked: string[] = []; for (const light of ["day", "night"] as const) drawFightSea(paper().g, (n) => { asked.push(n); return null; }, 1, newWind(), "far", light, 200);
    expect(asked).toEqual(["sky-far", "sky-farnight"]);
  });
});

describe("때가 정해진 사건", () => {
  const nightOf = { near: 2, fog: 1, far: 1, off: 1 } as const, dayOf = { near: 0, fog: 0, far: 0, off: 0 } as const;
  const kinds = Object.entries(EVENT_LIGHT).map(([id, light]) => ({ id, light: light!, region: CATALOG.events.find((e) => e.id === id)!.region ?? ("near" as Region) }));
  it("항해의 때와 상관없이 제 하늘에서 벌어지고, 결과를 읽는 동안에도 그 하늘이다", () => {
    for (const { id, light, region } of kinds) for (const n of [nightOf[region], dayOf[region]]) {
      const own = skyOf(region, light), open = sail(region, n, [at(id)]), over = sail(region, n, [at(id, { state: "done", choice: 0, outcome: 0, got: {} })]);
      expect(paint(seaScene, [open]).sky, id).toEqual([id === "w-squall" ? "sky-storm" : own]);
      expect(paint(seaScene, [open, over]).sky, `${id} 뒤`).toEqual([own]);
    }
  });
  it("때가 없는 사건은 항해의 하늘을 그대로 둔다", () => { expect(paint(seaScene, [sail("near", 2, [at("h-gulls")])]).sky).toEqual(["sky-night"]); });
  it("글에 해나 별이 보이는 사건은 모두 때가 적혀 있다", () => {
    const told = /대낮|한낮|햇빛|햇볕|햇살|땡볕|볕|무지개|별똥별이|밤바다|밤도 아닌데|수평선에 해가/;
    const lack = CATALOG.events.filter((e) => told.test([e.text, ...e.choices.flatMap((c) => c.outcomes.map((o) => o.text))].join(" ")) && EVENT_LIGHT[e.id] === undefined).map((e) => e.id);
    expect(lack).toEqual([]);
  });
});
