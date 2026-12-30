// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { mountStage, overlap } from "../../frame/draw/stage";
import { setSaver } from "../../frame/draw/screen";
import { fakeCanvas } from "./fake-canvas";

const was = [window.innerWidth, window.innerHeight], size = (w: number, h: number) => { Object.assign(window, { innerWidth: w, innerHeight: h }); };
let fake: ReturnType<typeof fakeCanvas>;
beforeEach(() => { vi.useFakeTimers(); fake = fakeCanvas(); });
afterEach(() => { fake.restore(); vi.useRealTimers(); size(was[0], was[1]); });

/** 글 상자가 200인 화면에서 그림이 차지하는 높이. */
const tall = (mode: "top" | "rest"): number => {
  const canvas = document.createElement("canvas"), host = document.createElement("div"), panel = document.createElement("div");
  Object.defineProperty(host, "clientHeight", { value: window.innerHeight }); Object.defineProperty(panel, "offsetHeight", { value: 200 }); Object.defineProperty(canvas, "clientWidth", { value: 100 }); // 숨은 그림판은 그리지 않는다
  const stop = mountStage(canvas, host, panel, mode, () => {}); vi.advanceTimersByTime(200); stop();
  return parseFloat(canvas.style.height);
};
it("한 줄이면 그림이 글 상자의 나머지를, 두 칸이면 높이를 다 쓴다", () => {
  size(393, 660); expect(tall("top")).toBeCloseTo(264, -1); expect(tall("rest")).toBeCloseTo(486, -1);
  size(1280, 800); for (const mode of ["top", "rest"] as const) expect(tall(mode)).toBeGreaterThanOrEqual(800);
});
it("글 상자가 그림을 덮는 것은 한 줄일 때뿐이다", () => { size(393, 660); expect(overlap()).toBeGreaterThan(0); size(1280, 800); expect(overlap()).toBe(0); });

it("절전 중 글이 늘면 멈춘 시각에 남은 높이만큼 다시 그리고, 같은 높이나 닫힌 화면은 건드리지 않는다", () => {
  size(393, 660);
  const canvas = document.createElement("canvas"), host = document.createElement("div"), panel = document.createElement("div");
  let height = 200;
  Object.defineProperty(host, "clientHeight", { value: 660 });
  Object.defineProperty(panel, "offsetHeight", { get: () => height });
  Object.defineProperty(canvas, "clientWidth", { value: 300 });
  let notify!: () => void;
  vi.stubGlobal("ResizeObserver", class {
    constructor(fn: () => void) { notify = fn; }
    observe() {}
    disconnect() {}
  });
  const frames: [number, number][] = [];
  setSaver(true);
  const stop = mountStage(canvas, host, panel, "rest", (_, t) => frames.push([canvas.height, t]));
  try {
    notify();
    vi.advanceTimersByTime(5000);
    height = 280;
    notify();
    expect(frames).toEqual([[486, frames[0][1]], [406, frames[0][1]]]);
    stop();
    height = 300;
    notify();
    expect(frames).toHaveLength(2);
  } finally { stop(); setSaver(false); vi.unstubAllGlobals(); }
});
