// @vitest-environment happy-dom
import type { Region } from "../../shared/schema";
import { readdirSync, readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mountApp } from "../../frame/app";
import { liveScene, ropeCells } from "../../frame/draw/live";
import { setSaver, startLoop } from "../../frame/draw/screen";
import { fakeCanvas, nextFrame } from "./fake-canvas";
import { drawInvest, PLACES } from "../../frame/draw/invest";
import { LIFE } from "../../frame/draw/lives";
import { blow, drawSea, newWind } from "../../frame/draw/sea";
import { lookOf } from "../../frame/draw/ship";
import { createScenes } from "../../frame/scenes";
import { portScene } from "../../frame/scenes/port";
import { play, rollNumber, wipe } from "../../frame/scenes/motion";
import { CATALOG } from "../../shared/content";
import { testCatalog } from "../helpers/catalog";
import { portView, seaView } from "../helpers/view";
import { testCopy } from "./copy";
import { testEnv } from "./env";

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe("살아 있는 그림", () => {
  const scenes = ["near", "fog", "far", "off", "dream"].flatMap((pack) => readdirSync(`art/${pack}`)).map((f) => f.replace(/\.webp$/, "")).filter((n) => /^(port|find|last)-[a-z]+$/.test(n));
  it("항구와 발견물과 마지막 장면의 그림에는 빠짐없이 움직일 자리가 있다", () => { expect(Object.keys(LIFE).sort()).toEqual(scenes.sort()); });
  it("같은 시각에도 지워진 중간 그림을 다시 나누고, 복구 전 만든 새 그림은 지우지 않는다", async () => {
    const fake = fakeCanvas(), im = Object.assign(new Image(), { width: 360, height: 405 });
    const canvas = document.createElement("canvas"), frames: HTMLCanvasElement[] = [];
    Object.defineProperty(canvas, "clientWidth", { value: 300 });
    setSaver(true);
    const paint = () => liveScene("port-salt", im, 1) as HTMLCanvasElement;
    const stop = startLoop(canvas, () => frames.push(paint()));
    try {
      const first = frames[0];
      expect(paint()).toBe(first);
      expect(fake.put.get(first)).toHaveLength(1);
      const firstLand = fake.drawn.get(first)![0] as HTMLCanvasElement;
      first.dispatchEvent(new Event("contextlost"));
      firstLand.dispatchEvent(new Event("contextlost"));
      first.dispatchEvent(new Event("contextrestored"));
      firstLand.dispatchEvent(new Event("contextrestored"));
      await nextFrame();
      const next = frames[1];
      expect(next).not.toBe(first);
      expect(fake.put.get(next)?.[0]).toEqual(fake.put.get(first)?.[0]);
      const land = fake.drawn.get(next)![0] as HTMLCanvasElement;
      land.dispatchEvent(new Event("contextlost"));
      const fresh = paint();
      expect(fresh).not.toBe(next);
      land.dispatchEvent(new Event("contextrestored"));
      await nextFrame();
      expect(paint()).toBe(fresh);
      expect(fake.put.get(fresh)).toHaveLength(1);
      expect(frames).toEqual([first, next]);
    } finally { stop(); setSaver(false); fake.restore(); }
  });
  it("모든 그림에 움직이는 물이 있다", () => { for (const n of scenes) expect(LIFE[n].water, n).toBeDefined(); });
  it("모르는 그림은 그대로 돌려준다", () => { const im = new Image(); expect(liveScene("port-none", im, 1)).toBe(im); });
  it("절전 중 첫 합성이 실패해도 복구 신호만으로 한 번 다시 그린다", async () => {
    const fake = fakeCanvas();
    const im = Object.assign(new Image(), { width: 360, height: 405 });
    const canvas = document.body.appendChild(document.createElement("canvas"));
    Object.defineProperty(canvas, "clientWidth", { value: 300 });
    const frames: (HTMLImageElement | HTMLCanvasElement)[] = [];
    setSaver(true);
    fake.blockLayers(true);
    const stop = startLoop(canvas, t => frames.push(liveScene("port-salt", im, t)));
    try {
      expect(frames).toEqual([im]);
      const failed = vi.mocked(HTMLCanvasElement.prototype.getContext).mock.contexts.find(c => c !== canvas);
      if (!(failed instanceof HTMLCanvasElement)) throw new Error("합성 그림판이 없습니다.");
      fake.blockLayers(false);
      failed.dispatchEvent(new Event("contextrestored"));
      await nextFrame();
      await nextFrame();
      expect(frames).toEqual([im, expect.any(HTMLCanvasElement)]);
    } finally { stop(); canvas.remove(); setSaver(false); fake.restore(); }
  });
  it("합성 실패가 계속되면 매 장 그림판을 다시 만들지 않고 복구 신호 뒤에만 다시 나눈다", () => {
    const fake = fakeCanvas();
    const im = Object.assign(new Image(), { width: 360, height: 405 });
    try {
      fake.blockLayers(true);
      const contexts = vi.mocked(HTMLCanvasElement.prototype.getContext);
      expect(liveScene("port-salt", im, 0)).toBe(im);
      const attempts = contexts.mock.calls.length;
      const failed = contexts.mock.contexts[0];
      if (!(failed instanceof HTMLCanvasElement)) throw new Error("합성 그림판이 없습니다.");
      for (let t = 1; t <= 30; t++) expect(liveScene("port-salt", im, t)).toBe(im);
      expect(contexts.mock.calls.length).toBe(attempts);
      fake.blockLayers(false);
      failed.dispatchEvent(new Event("contextrestored"));
      expect(liveScene("port-salt", im, 31)).not.toBe(im);
    } finally { fake.restore(); }
  });
  it("기기의 동작 줄이기를 보지 않는다", () => {
    const files = readdirSync("frame", { recursive: true, encoding: "utf8" }).filter((f) => /\.(ts|css)$/.test(f));
    for (const f of files) expect(readFileSync(`frame/${f}`, "utf8"), f).not.toContain("prefers-reduced-motion");
  });
});

describe("투자한 항구의 장식", () => {
  it("모든 항구에 자리가 있고, 그림 안의 물가다", () => {
    // 지도 밖의 항구에는 투자할 수 없다
    expect(Object.keys(PLACES).sort()).toEqual(CATALOG.ports.filter((p) => p.region !== "off").map((p) => p.id).sort());
    for (const [id, p] of Object.entries(PLACES)) for (const [x, y] of [...p.flags, p.raft, p.boat]) { expect(x, id).toBeGreaterThan(0); expect(x, id).toBeLessThan(345); expect(y, id).toBeGreaterThan(240); expect(y, id).toBeLessThan(385); }
  });
  it("단계마다 하나씩 는다: 깃발 줄, 짐 뗏목, 등불 배", () => {
    const seen = (step: number) => {
      const asked: string[] = []; let marks = 0;
      const g = new Proxy({} as Record<string, unknown>, { get: (o, k) => (k in o ? o[k as string] : () => { marks++; }), set: (o, k, v) => { o[k as string] = v; return true; } });
      drawInvest(g as unknown as CanvasRenderingContext2D, (n) => { asked.push(n); return null; }, "salt", step, 1); return [marks > 0, asked.sort()];
    };
    expect(seen(0)).toEqual([false, []]); expect(seen(1)).toEqual([true, []]); expect(seen(2)).toEqual([true, ["inv-raft"]]); expect(seen(3)).toEqual([true, ["inv-boat", "inv-raft"]]);
  });
});

describe("물 앞의 밧줄", () => {
  it("가는 어두운 줄만 물에서 빼고, 넓게 어두운 물은 그대로 둔다", () => {
    const W = 30, H = 2, d = new Uint8ClampedArray(W * H * 4), kind = new Uint8Array(W * H).fill(2);
    for (let i = 0; i < W * H; i++) { const x = i % W, dark = i < W ? x === 12 : x >= 10 && x < 22; d.set(dark ? [10, 30, 110, 255] : [30, 140, 240, 255], i * 4); }
    expect(ropeCells(d, kind, W)).toEqual([12]);
  });
});

describe("바람", () => {
  it("처음 볼 때부터 그때의 바람이다", () => { const w = newWind(); blow(w, true, 1000); expect(w.now).toBe(1); const c = newWind(); blow(c, false, 1000); expect(c.now).toBeLessThan(0.1); });
  it("일이 시작되고 멈추면 조금씩 바뀌고, 간 만큼은 줄지 않는다", () => {
    const w = newWind(); let gone = 0;
    for (let ms = 1000; ms <= 5000; ms += 33) blow(w, true, ms);
    expect(w.now).toBeGreaterThan(0.95);
    blow(w, false, 5033); expect(w.now).toBeGreaterThan(0.8);
    for (let ms = 5066; ms <= 10_000; ms += 33) { gone = w.gone; blow(w, false, ms); expect(w.gone).toBeGreaterThanOrEqual(gone); }
    expect(w.now).toBeLessThan(0.1);
  });
  it("멈춘 그림에서는 바람이 바로 바뀐다", () => { const w = newWind(); blow(w, true, 1000, true); blow(w, false, 1000, true); expect(w.now).toBeLessThan(0.1); });
  it("오래 가려졌다 돌아와도 한꺼번에 건너뛰지 않는다", () => {
    const w = newWind(); blow(w, true, 1000); const before = w.gone; blow(w, true, 600_000);
    expect(w.gone - before).toBeLessThanOrEqual(0.25);
  });
});

describe("글과 단추의 움직임", () => {
  it("돈은 처음에는 바로, 바뀌면 앞의 값에서 굴러 새 값에서 멈춘다", async () => {
    const seen: number[] = []; const roll = rollNumber((n) => { seen.push(n); });
    roll(120); expect(seen).toEqual([120]);
    roll(200); expect(seen.at(-1)).toBe(200); // 글은 바로 새 값이다
    await vi.waitFor(() => { expect(seen.length).toBeGreaterThan(4); expect(seen.at(-1)).toBe(200); expect(seen.slice(2).some((n) => n > 120 && n < 200)).toBe(true); }, 2000);
  });
  it("절전 모드에서는 돈이 구르지 않고 바로 바뀐다", async () => {
    setSaver(true); const seen: number[] = []; const roll = rollNumber((n) => { seen.push(n); }); roll(1); roll(90);
    await new Promise((r) => setTimeout(r, 100)); setSaver(false); expect(seen).toEqual([1, 90]);
  });
  it("구르는 중에 다른 값이 오면 보이던 값에서 이어 구른다", async () => {
    let last = 0; const roll = rollNumber((n) => { last = n; });
    roll(0); roll(1000); await new Promise((r) => setTimeout(r, 100)); roll(500);
    await vi.waitFor(() => expect(last).toBe(500), 2000);
    await new Promise((r) => setTimeout(r, 700)); expect(last).toBe(500);
  });
  it("걷히는 물결은 하나만 있고 스스로 사라진다", () => {
    vi.useFakeTimers(); const host = document.createElement("div"); wipe(host); wipe(host);
    expect(host.querySelectorAll(".wipe")).toHaveLength(1); vi.advanceTimersByTime(1600); expect(host.children).toHaveLength(0);
  });
  it("움직임은 하나만 걸리고 끝나면 이름이 남지 않는다", () => {
    vi.useFakeTimers(); const el = document.createElement("i"); el.className = "icon";
    play(el, "hopIn"); play(el, "hopOut"); expect(el.className).toBe("icon hopOut");
    vi.advanceTimersByTime(1000); play(el, "hopIn"); vi.advanceTimersByTime(1000); expect(el.className).toBe("icon hopIn");
    vi.advanceTimersByTime(400); expect(el.className).toBe("icon");
  });
  it("rAF가 한 번도 불리지 않아도 돈은 맞는 값으로 끝난다", () => {
    vi.useFakeTimers(); vi.stubGlobal("requestAnimationFrame", () => 1);
    let last = 0; const roll = rollNumber((n) => { last = n; });
    roll(100); roll(1000); last = 578; vi.advanceTimersByTime(800); expect(last).toBe(1000);
  });
  it("사고, 팔고, 다시 사도 그때마다 물건이 튄다", () => {
    const scene = portScene()(testEnv({ act: () => true, art: () => new Image() }, testCatalog)); document.body.replaceChildren(scene.el);
    const icon = () => scene.el.querySelector("[data-good=salt] .icon")!.className;
    const have = (salt: number) => { scene.update(portView({}, { goods: { salt } }), true); return icon(); };
    expect(have(0)).toBe("icon"); expect(have(2)).toBe("icon hopIn"); expect(have(1)).toBe("icon hopOut"); expect(have(3)).toBe("icon hopIn");
    scene.destroy();
  });
  it("출항과 입항에만 물결이 걷힌다", () => {
    vi.useFakeTimers(); // 앱은 치우는 길이 없다. 시험이 끝난 뒤에 그리지 않게 한다
    const root = document.createElement("div"); document.body.replaceChildren(root);
    const app = mountApp(root, () => {}, createScenes(), { initialCopy: testCopy() }), wipes = () => root.querySelectorAll(".wipe").length;
    app.receive({ type: "state", view: portView(), online: true }); expect(wipes()).toBe(0);
    root.querySelector<HTMLButtonElement>("[data-open=log]")!.click(); expect(wipes()).toBe(0);
    root.querySelector<HTMLButtonElement>("[data-open=log]")!.click(); expect(wipes()).toBe(0);
    app.receive({ type: "state", view: seaView({ revision: 1 }), online: true }); expect(wipes()).toBe(1);
  });
});

it("안개 앞은 안개 그림을 하늘에 그리고, 그림이 아직 없어도 멈추지 않는다", () => {
  const drawn: unknown[] = [];
  const g = new Proxy({ canvas: { width: 300, height: 600 }, drawImage: (im: unknown) => { drawn.push(im); } } as Record<string, unknown>, {
    get: (o, k: string) => o[k] ?? (() => ({ addColorStop: () => {} })), set: () => true,
  }) as unknown as CanvasRenderingContext2D;
  const fog = Object.assign(new Image(), { width: 200, height: 150 });
  const s = { share: 1, blowing: true, light: "day" as const, region: "near" as const, event: { id: "fog-wall", kind: "horizon" }, scene: null, ship: lookOf(portView()), bond: 1 as const, step: 0 };
  drawSea(g, (n) => (n === "sky-fog" ? fog : null), s, 1000, newWind()); expect(drawn).toContain(fog);
  drawn.length = 0;
  expect(() => drawSea(g, () => null, s, 1000, newWind())).not.toThrow(); expect(drawn).not.toContain(fog);
});

it("바다의 사건은 모두 무언가를 그린다", () => {
  const count = (event: { id: string; kind: string } | null, region: Region): number => {
    let n = 0; const im = Object.assign(new Image(), { width: 40, height: 40 });
    const g = new Proxy({ canvas: { width: 300, height: 600 } } as Record<string, unknown>, { get: (o, k: string) => o[k] ?? ((..._: unknown[]) => { if (k === "fillRect" || k === "drawImage") n += 1; return { addColorStop: () => {} }; }), set: () => true }) as unknown as CanvasRenderingContext2D;
    drawSea(g, () => im, { share: 0.5, blowing: true, light: "day" as const, region, event, scene: null, ship: lookOf(portView()), bond: 1 as const, step: 0 }, 1000, newWind()); return n;
  };
  // 모르는 사건의 바다와 그리는 수가 같으면 그 사건의 그림이 빠진 것이다(무풍은 물결이 줄어 더 적게 그린다)
  // 마지막 항해의 장면은 제 그림을 따로 그린다. 기함만 바다에서 마주 온다
  expect(count({ id: "last-fleet", kind: "ship" }, "far")).not.toBe(count({ id: "none", kind: "ship" }, "far"));
  for (const { id, kind, region = "near" } of CATALOG.events.filter((e) => e.kind !== "last")) expect(count({ id, kind }, region), id).not.toBe(count({ id: "none", kind }, region));
});
