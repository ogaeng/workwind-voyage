// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fitScreen, fitWide, rememberPicture, repaint, setSaver, startLoop } from "../../frame/draw/screen";
import { rollNumber } from "../../frame/scenes/motion";

describe("fitWide: 넓은 창의 두 칸", () => {
  it("580×360 배율 1에서는 그림이 240px이고 옆 글 칸은 340px이다", () => {
    expect(fitWide(580, 360, 1)).toEqual({ w: 240, scale: 1, pic: 240, side: 340 });
  });
  it.each([[1280, 800, 1, 360, 2], [1440, 900, 2, 360, 5], [1920, 1080, 1, 360, 3], [1024, 768, 1, 342, 2], [852, 393, 3, 360, 3], [667, 375, 2, 327, 2], [1280, 420, 1, 360, 2]])("%i×%i 배율 %f은 두 칸이다", (w, h, dpr, pic, scale) => {
    const fit = fitWide(w, h, dpr); expect(fit).toMatchObject({ w: pic, scale });
    expect(fit!.pic + fit!.side).toBeLessThanOrEqual(w); expect(fit!.side).toBeGreaterThanOrEqual(340); expect(fit!.side).toBeLessThanOrEqual(440);
    expect((h * dpr) / fit!.scale).toBeLessThanOrEqual(405); // 그림을 어중간한 배수로 늘리지 않는다
  });
  it.each([[393, 659, 3], [520, 860, 2], [900, 1000, 1], [768, 1024, 2], [320, 568, 2], [560, 420, 1], [600, 500, 1], [1000, 1000, 2]])("%i×%i 배율 %f은 한 줄이다", (w, h, dpr) => expect(fitWide(w, h, dpr)).toBeNull());
});

describe("fitScreen: 세로형 한 줄", () => {
  it.each([
    [1280, 900, 1, 360, 2], [390, 844, 3, 292, 4], [440, 900, 2, 293, 3], [360, 640, 3, 270, 4],
  ])("%i×%i 배율 %i", (w, h, dpr, width, scale) => {
    expect(fitScreen(w, h, dpr)).toEqual({ w: width, scale });
  });
  it("아주 좁아도 너비는 270 아래로, 배율은 1 아래로 내려가지 않는다", () => {
    expect(fitScreen(200, 300, 1)).toEqual({ w: 270, scale: 1 });
    expect(fitScreen(0, 0, 1)).toEqual({ w: 270, scale: 1 });
  });
  it("소수 배율에서도 정수로 준다", () => {
    const s = fitScreen(500, 900, 1.25);
    expect(Number.isInteger(s.w) && Number.isInteger(s.scale)).toBe(true);
  });
});

describe("startLoop", () => {
  let frames: Map<number, (t: number) => void>;
  let next = 0;
  const canvas = (width: number) => {
    const c = document.createElement("canvas");
    Object.defineProperty(c, "clientWidth", { value: width, configurable: true });
    return c;
  };
  /** 화면이 한 장 넘어간다. */
  const flip = (ms: number) => { vi.advanceTimersByTime(ms); const now = [...frames.values()]; frames.clear(); for (const f of now) f(performance.now()); };
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date", "performance"] });
    frames = new Map();
    vi.stubGlobal("requestAnimationFrame", (f: (t: number) => void) => { frames.set(++next, f); return next; });
    vi.stubGlobal("cancelAnimationFrame", (id: number) => { frames.delete(id); });
  });
  afterEach(() => { setSaver(false); vi.unstubAllGlobals(); vi.useRealTimers(); });

  it("언어 표기만 바꾸면 구르던 수는 그 값에서 새 표기로 이어진다", () => {
    let prefix = "", painted = "";
    const roll = rollNumber((n) => { painted = `${prefix}${n}`; });
    roll(120);
    roll(200);
    flip(300);
    const mid = Number(painted);
    expect(mid).toBeGreaterThan(120);
    expect(mid).toBeLessThan(200);

    prefix = "#";
    roll.refresh();
    expect(painted).toBe(`#${mid}`);
    flip(300);
    expect(painted).toBe("#200");
  });
  it("절전 중 표기만 바꾸면 액수는 그대로이고 새 예약도 없다", () => {
    setSaver(true);
    let prefix = "", painted = "";
    const roll = rollNumber((n) => { painted = `${prefix}${n}`; });
    roll(120);
    roll(200);
    prefix = "#";
    roll.refresh();
    expect(painted).toBe("#200");
    expect(frames.size).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });
  it.each([16, 1000])("다음 장이 %i ms 뒤여도 실패한 칸만 한 번 더 시도하고 닫힌 칸과 절전 유휴 상태는 건드리지 않는다", (delay) => {
    setSaver(true);
    const keep = canvas(100), close = canvas(100), other = canvas(100);
    document.body.replaceChildren(keep, close, other);
    const draw = vi.fn(() => false), removed = vi.fn(() => false), ok = vi.fn(() => true);
    try {
      rememberPicture(keep, draw);
      rememberPicture(close, removed);
      rememberPicture(other, ok);
      for (const c of [keep, close]) c.dispatchEvent(new Event("contextrestored"));
      close.remove();
      draw.mockClear(); removed.mockClear(); ok.mockClear();
      vi.advanceTimersByTime(delay);
      if (delay === 1000) expect(draw).toHaveBeenCalledTimes(1);
      flip(0); flip(1000); flip(5000);
      expect(draw).toHaveBeenCalledTimes(1);
      expect(removed).not.toHaveBeenCalled();
      expect(ok).not.toHaveBeenCalled();
      expect(frames.size).toBe(0);
      expect(vi.getTimerCount()).toBe(0);
    } finally { document.body.replaceChildren(); }
  });
  it("절전 그림판이 복구되면 멈춘 시각으로 한 번 그린다. 닫은 뒤에는 복구를 듣지 않는다", () => {
    setSaver(true);
    const c = canvas(300), draw = vi.fn(), stop = startLoop(c, draw);
    try {
      const at = draw.mock.calls[0][0];
      c.dispatchEvent(new Event("contextlost"));
      repaint();
      flip(4000);
      expect(draw).toHaveBeenCalledTimes(1);
      c.dispatchEvent(new Event("contextrestored"));
      flip(4000);
      expect(draw.mock.calls).toEqual([[at], [at]]);
      expect(vi.getTimerCount()).toBe(0);
      stop();
      c.dispatchEvent(new Event("contextrestored"));
      expect(draw).toHaveBeenCalledTimes(2);
    } finally { stop(); }
  });
  it("문서가 숨으면 타이머로 이어 그리지 않는다", () => {
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true), draw = vi.fn();
    const stop = startLoop(canvas(100), draw);
    try {
      repaint(); flip(2000);
      expect(draw).not.toHaveBeenCalled();
      expect(vi.getTimerCount()).toBe(0);
      hidden.mockReturnValue(false); document.dispatchEvent(new Event("visibilitychange"));
      expect(draw).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(100);
      hidden.mockReturnValue(true); document.dispatchEvent(new Event("visibilitychange"));
      flip(2000);
      expect(draw).toHaveBeenCalledTimes(1);
      expect(vi.getTimerCount()).toBe(0);
    } finally { stop(); hidden.mockRestore(); }
  });
  it("절전 중 숨은 사이 바뀐 장면은 복귀할 때 멈췄던 시각으로 한 번만 그린다", () => {
    setSaver(true);
    let scene = "port";
    const painted: [string, number][] = [], stop = startLoop(canvas(300), (ms) => painted.push([scene, ms]));
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    try {
      document.dispatchEvent(new Event("visibilitychange"));
      scene = "sea"; repaint(); flip(3000);
      scene = "fight"; repaint();
      expect(painted).toHaveLength(1);
      hidden.mockReturnValue(false);
      document.dispatchEvent(new Event("visibilitychange"));
      flip(3000);
      expect(painted).toEqual([["port", painted[0][1]], ["fight", painted[0][1]]]);
      expect(vi.getTimerCount()).toBe(0);
    } finally { stop(); hidden.mockRestore(); }
  });
  it("부르자마자 첫 장면을 그린다", () => {
    const draw = vi.fn();
    const stop = startLoop(canvas(300), draw);
    expect(draw).toHaveBeenCalledTimes(1);
    stop();
  });
  it("1초에 10장쯤 그리고, 쉬는 동안에는 rAF도 부르지 않는다", () => {
    const draw = vi.fn(); let asked = 0;
    const stop = startLoop(canvas(300), draw);
    for (let i = 0; i < 120; i++) { asked += frames.size; flip(1000 / 120); }
    expect(draw.mock.calls.length).toBeGreaterThanOrEqual(8); expect(draw.mock.calls.length).toBeLessThanOrEqual(12);
    expect(asked).toBeLessThan(30);
    stop();
  });
  it("절전 모드는 같은 그림으로 멈추고, 바뀐 것이 있을 때만 바로 다시 그린다. 끄면 바로 움직인다", () => {
    const draw = vi.fn(), stop = startLoop(canvas(300), draw), go = (ms: number) => { const n = draw.mock.calls.length; for (let i = 0; i < ms / 10; i++) flip(10); return draw.mock.calls.length - n; };
    go(1000); setSaver(true); const at = draw.mock.calls.at(-1)![0] as number;
    expect(go(10_000)).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
    const n = draw.mock.calls.length; repaint(); expect(draw).toHaveBeenCalledTimes(n + 1);
    expect(draw.mock.lastCall![0]).toBe(at);
    setSaver(false); expect(go(1000)).toBeGreaterThan(7); expect(draw.mock.calls.at(-1)![0]).toBeGreaterThan(at);
    stop(); const end = draw.mock.calls.length; repaint(); expect(draw).toHaveBeenCalledTimes(end);
  });
  it("requestAnimationFrame이 멈춰도 타이머로 이어 그린다", () => {
    const draw = vi.fn();
    const stop = startLoop(canvas(300), draw);
    vi.advanceTimersByTime(3000); // 한 번도 불러 주지 않는다
    expect(draw.mock.calls.length).toBeGreaterThanOrEqual(4);
    stop();
  });
  it("너비가 0이면 예약 없이 기다리고, 돌아오면 다시 그리며, 종료 뒤에는 깨지 않는다", () => {
    const draw = vi.fn(), c = canvas(0);
    let resize: () => void;
    const disconnect = vi.fn();
    vi.stubGlobal("ResizeObserver", class {
      constructor(notify: () => void) { resize = notify; }
      observe() {}
      disconnect = disconnect;
    });
    const width = (value: number) => Object.defineProperty(c, "clientWidth", { value, configurable: true });
    const stop = startLoop(c, draw);
    repaint();
    expect(vi.getTimerCount()).toBe(0);
    expect(draw).not.toHaveBeenCalled();
    width(300);
    resize!();
    expect(draw).toHaveBeenCalledTimes(1);
    flip(110);
    expect(draw).toHaveBeenCalledTimes(2);
    width(0);
    flip(110);
    expect(vi.getTimerCount()).toBe(0);
    stop();
    expect(disconnect).toHaveBeenCalledTimes(2);
    width(300);
    resize!();
    expect(draw).toHaveBeenCalledTimes(2);
  });
  it("멈추면 더 그리지 않고 타이머도 남기지 않는다", () => {
    const draw = vi.fn();
    startLoop(canvas(300), draw)();
    const n = draw.mock.calls.length;
    vi.advanceTimersByTime(3000); flip(100);
    expect(draw).toHaveBeenCalledTimes(n);
    expect(vi.getTimerCount()).toBe(0);
  });
});
