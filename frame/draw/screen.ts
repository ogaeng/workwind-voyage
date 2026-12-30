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
    if (stopped || saver || document.hidden || waiting) return;
    timer = setTimeout(() => {
      const turn = (byTimer: boolean): void => {
        cancelAnimationFrame(raf);
        clearTimeout(timer);
        if (stopped) return;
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
    if (document.hidden || stopped) return;
    paint();
    rest();
  }

  document.addEventListener("visibilitychange", wake);
  loops.add(wake);
  wake();
  return () => {
    stopped = true;
    waiting?.disconnect();
    waiting = undefined;
    loops.delete(wake);
    document.removeEventListener("visibilitychange", wake);
    cancelAnimationFrame(raf);
    clearTimeout(timer);
  };
}
