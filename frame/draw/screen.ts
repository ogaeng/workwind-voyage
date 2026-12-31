/** 그림을 다시 그리는 간격. 일하는 컴퓨터에 오래 떠 있는 게임이라 1초에 10장이다. */
const FRAME_MS = 100;
const WATCH_MS = 250; // 그릴 때가 지나고도 이만큼 rAF가 조용하면 타이머로 그린다

let saver = false;
const loops = new Set<() => void>();
/** 절전 모드를 켜고 끈다. 그리고 있는 화면에도 바로 먹는다. */
export function setSaver(on: boolean): void {
  if (saver === on) return;
  saver = on;
  repaint();
}
export const isSaver = (): boolean => saver;
/** 보여 줄 것이 바뀌었다. 멈춰 있는 그림도 바로 한 장 다시 그린다. */
export function repaint(): void { for (const wake of [...loops]) wake(); }

/** 중간 그림판 중 하나라도 지워지면 같은 시각의 완성본도 다시 만들어야 한다. */
export function cachePicture<K, V>(
  cache: { get(key: K): V | undefined; set(key: K, value: V): unknown; delete(key: K): boolean },
  key: K, value: V, boards: HTMLCanvasElement[],
): void {
  const invalidate = () => { if (cache.get(key) === value) cache.delete(key); };
  const restore = () => {
    invalidate();
    // 새 판이 컨텍스트를 아예 못 얻었다면 자체 복구 신호가 오지 않는다.
    // 옛 판의 신호로 같은 키의 실패만 다시 열고, 새로 완성된 그림은 보존한다.
    const current = cache.get(key);
    if (current && typeof current === "object" && "boards" in current) cache.delete(key);
    scheduleRestore(cache.get(key) === undefined);
  };
  let lost = false;
  for (const board of boards) {
    board.addEventListener("contextlost", invalidate, { once: true });
    board.addEventListener("contextrestored", restore, { once: true });
    if (board.getContext("2d")?.isContextLost?.()) lost = true;
  }
  if (!lost) cache.set(key, value);
}

/** 합성 실패의 세대 표시. 실패한 판들을 담아 두어, 그 판의 복구 신호가 제 세대에서 왔을 때만 실패를 지운다. */
let displayGeneration = 0;
export type Failure = { boards: HTMLCanvasElement[]; generation: number };
/** 중간 판을 처음부터 만들 수 없었으면 표시판이 돌아온 뒤 한 번 더 시도한다. */
export function retryPicture(failure: Failure): boolean {
  return failure.generation !== displayGeneration;
}

/** 합성 실패를 캐시에 남긴다. 실패한 판이 돌아오기 전에는 다시 합성하지 않는다.
 * 그 판의 복구 신호가 오면 캐시에 같은 실패가 있을 때만 지우고 장면을 한 번 깨운다. 늦은 신호는 새 실패나 성공한 그림을 건드리지 않는다. */
export function rememberFailure<K>(
  cache: { get(key: K): unknown; set(key: K, value: Failure): unknown; delete(key: K): boolean },
  key: K, boards: HTMLCanvasElement[],
): void {
  const failure: Failure = { boards, generation: displayGeneration };
  cache.set(key, failure);
  for (const board of boards) board.addEventListener("contextrestored", () => {
    if (cache.get(key) !== failure) return;
    cache.delete(key);
    scheduleRestore(true);
  }, { once: true });
}

/** 한 번 그린 뒤 멈추는 그림판. 같은 칸을 다시 썼으면 마지막 그림만 복원한다. */
const pictures = new WeakMap<HTMLCanvasElement, () => boolean>();
function restorePicture(el: HTMLCanvasElement): boolean {
  const drawn = pictures.get(el)?.() ?? true;
  el.toggleAttribute("data-restore-picture", !drawn);
  return drawn;
}

// 마지막 복구 신호를 처리하는 동안에도 새 그림판을 못 얻을 수 있다.
// 여러 겹의 신호를 다음 한 장에 모은다. 계속 실패해도 절전 중에 반복 예약하지 않는다.
let scheduled = false, redrawScene = false, restoring = false;
/** 지금 복구 신호를 처리 중인가. 이 동안에만 실패한 판의 상태를 한번 확인하고 다시 합성할 수 있다. */
export const isRestoring = (): boolean => restoring;
/** 합성 실패처럼 장면이 새로 그려져야 하면 참으로 불러 한 번 깨운다. 예약은 하나뿐이라 반복하지 않는다. */
export function scheduleRestore(scene: boolean): void {
  redrawScene ||= scene;
  if (scheduled) return;
  scheduled = true;
  const raf = requestAnimationFrame(restore);
  const timer = setTimeout(restore, WATCH_MS);
  function restore(): void {
    cancelAnimationFrame(raf);
    clearTimeout(timer);
    scheduled = false;
    restoring = true;
    try {
      if (redrawScene) {
        redrawScene = false;
        repaint();
      }
      for (const el of document.querySelectorAll<HTMLCanvasElement>("canvas[data-restore-picture]")) restorePicture(el);
    } finally {
      restoring = false;
    }
  }
}

export function rememberPicture(el: HTMLCanvasElement, draw: () => boolean, drawn = draw()): void {
  if (!pictures.has(el)) el.addEventListener("contextrestored", () => {
    ++displayGeneration;
    if (!restorePicture(el)) scheduleRestore(false);
  });
  // 실패했어도 그사이 바뀐 모습은 기억한다. 닫힌 화면은 다시 그릴 목록에 남기지 않는다.
  pictures.set(el, draw);
  el.toggleAttribute("data-restore-picture", !drawn);
}

/** 창 크기가 같아도 다른 배율의 화면으로 옮길 수 있다. 바뀐 배율로 다음 변화를 감시한다. */
export function watchResolution(resize: () => void): () => void {
  let query: MediaQueryList;
  function listen(): void {
    query = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
    query.addEventListener("change", change);
  }
  function change(): void {
    stop();
    listen();
    resize();
  }
  function stop(): void { query.removeEventListener("change", change); }
  listen();
  return stop;
}

/** 세로형 한 줄. 기기 픽셀을 270~360 넓이에 정수 배로 크게 한다. */
export function fitScreen(cssW: number, cssH: number, dpr: number): { w: number; scale: number } {
  const scale = Math.max(1, Math.min(Math.floor((cssW * dpr) / 270), Math.floor((cssH * dpr * 0.62) / 270)));
  const w = Math.min(360, Math.max(270, Math.floor((cssW * dpr) / scale)));
  return { w, scale };
}

const SIDE_MIN = 340, SIDE_MAX = 440; // 오른쪽 글 칸의 너비(CSS 픽셀)
const PIC_W = 360, PIC_H = 405, PIC_MIN = 240; // 항구와 발견물 그림의 크기와, 이보다 좁으면 나누지 않는 너비(게임 픽셀)
/** 옆으로 넓은 창의 두 칸: 왼쪽은 그림, 오른쪽은 글. 그림이 잘리지 않는 가장 작은 정수 배로 키운다. 나눌 만큼 넓지 않으면 null이고 한 줄로 보인다. */
export function fitWide(cssW: number, cssH: number, dpr: number): { w: number; scale: number; pic: number; side: number } | null {
  if (cssW < cssH * 1.2) return null;
  const scale = Math.max(1, Math.ceil((cssH * dpr) / PIC_H));
  const w = Math.min(PIC_W, Math.floor(((cssW - SIDE_MIN) * dpr) / scale));
  if (w < PIC_MIN) return null;
  const pic = (w * scale) / dpr;
  return { w, scale, pic, side: Math.min(SIDE_MAX, Math.floor(cssW - pic)) };
}
/** 지금 창의 맞춤. app은 게임 전체의 너비(CSS 픽셀)다. */
export function fitWindow(): { w: number; scale: number; app: number; wide: { pic: number; side: number } | null } {
  const dpr = window.devicePixelRatio || 1, wide = fitWide(window.innerWidth, window.innerHeight, dpr);
  if (wide !== null) return { w: wide.w, scale: wide.scale, app: wide.pic + wide.side, wide };
  const one = fitScreen(window.innerWidth, window.innerHeight, dpr);
  return { ...one, app: (one.w * one.scale) / dpr, wide: null };
}

/**
 * 화면을 이어 그린다. 바로 한 장 그리고 1초 10장까지. 절전 모드에서는 시각이 멈춰 같은 그림이고, repaint 때만 바뀐 내용을 그린다.
 * 다음 장까지는 rAF도 부르지 않고 쉰다. rAF가 불리지 않는 환경에서는 타이머가 대신 그린다.
 * 문서가 숨으면 예약도 멈추고 다시 보일 때 바로 그린다.
 * 그림판의 너비가 0이면(가려진 탭) 그리지 않는다. 돌려준 함수를 부르면 모두 멈춘다.
 * draw가 받는 시각은 한 장에 많아야 0.1초씩 간다. 가려졌다 돌아와도 건너뛰지 않는다.
 */
export function startLoop(canvas: HTMLCanvasElement, draw: (tMs: number) => void): () => void {
  let raf = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let last = performance.now();
  let clock = last; // 그림 속의 시각
  let quiet = false; // rAF가 조용한 환경이면 매번 오래 기다리지 않는다
  let stopped = false;
  let lost = false;
  let waiting: ResizeObserver | undefined;

  function paint(): void {
    if (canvas.clientWidth === 0) {
      // 가려진 탭은 너비가 돌아올 때까지 타이머 없이 기다린다.
      if (!waiting) {
        waiting = new ResizeObserver(() => {
          if (waiting && canvas.clientWidth > 0) wake();
        });
        waiting.observe(canvas);
      }
      return;
    }
    waiting?.disconnect();
    waiting = undefined;
    const now = performance.now();
    if (!saver) clock += Math.min(FRAME_MS, now - last);
    last = now;
    // 한 장이 던져도 다음 장은 계속 그린다.
    try {
      draw(clock);
    } catch (e) {
      console.error(e);
    }
  }

  function rest(): void {
    if (stopped || lost || saver || document.hidden || waiting) return;
    timer = setTimeout(() => {
      const turn = (byTimer: boolean): void => {
        cancelAnimationFrame(raf);
        clearTimeout(timer);
        if (stopped || lost) return;
        quiet = byTimer;
        if (!document.hidden) paint();
        rest();
      };
      raf = requestAnimationFrame(() => turn(false));
      timer = setTimeout(() => turn(true), quiet ? 20 : WATCH_MS);
    }, FRAME_MS - 8); // rAF를 기다리는 만큼 일찍 깬다
  }

  function wake(): void {
    cancelAnimationFrame(raf);
    clearTimeout(timer);
    if (document.hidden || stopped || lost) return;
    paint();
    rest();
  }

  function lose(): void { lost = true; wake(); }
  function restore(): void { ++displayGeneration; lost = false; wake(); }
  canvas.addEventListener("contextlost", lose);
  canvas.addEventListener("contextrestored", restore);
  document.addEventListener("visibilitychange", wake);
  loops.add(wake);
  wake();
  return () => {
    stopped = true;
    waiting?.disconnect();
    waiting = undefined;
    loops.delete(wake);
    document.removeEventListener("visibilitychange", wake);
    canvas.removeEventListener("contextlost", lose);
    canvas.removeEventListener("contextrestored", restore);
    cancelAnimationFrame(raf);
    clearTimeout(timer);
  };
}
