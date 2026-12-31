import { fitWindow, isSaver, repaint, startLoop } from "./screen";

/** 그림은 글 상자의 위 테두리 아래로 이만큼 들어간다(style.css의 .panel과 같다). */
const OVERLAP = 26;
/** 지금 글 상자가 그림의 아래를 덮는 만큼. 두 칸으로 나뉜 넓은 창에서는 덮지 않는다. */
export const overlap = (): number => (fitWindow().wide === null ? OVERLAP : 0);
const TOP_SHARE = 0.4;

/**
 * 그림판을 한 줄의 너비와 정수 배율에 맞추고 이어 그린다.
 * 게임이라 기기의 "동작 줄이기"를 켜도 움직인다.
 * "top"은 위에서 40%, "rest"는 글 상자를 뺀 나머지 전부다. 두 칸으로 나뉜 넓은 창에서는 둘 다 왼쪽 칸 전부다. 돌려준 함수가 멈춘다.
 */
export function mountStage(
  canvas: HTMLCanvasElement, host: HTMLElement, panel: HTMLElement, mode: "top" | "rest",
  draw: (g: CanvasRenderingContext2D, ms: number) => void,
): () => void {
  canvas.setAttribute("aria-hidden", "true"); // 뜻은 모두 글로도 있다
  let lastHeight = -1, lastRatio = 0;
  const height = (wide: boolean): number => wide ? host.clientHeight : mode === "top" ? host.clientHeight * TOP_SHARE : host.clientHeight - panel.offsetHeight + OVERLAP;
  function fit(): void {
    const dpr = window.devicePixelRatio || 1;
    const { w, scale, wide } = fitWindow();
    lastHeight = height(wide !== null);
    const h = Math.min(900, Math.max(100, Math.ceil((lastHeight * dpr) / scale)));
    if (canvas.width === w && canvas.height === h && lastRatio === scale / dpr) return;
    lastRatio = scale / dpr;
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    canvas.style.width = `${(w * scale) / dpr}px`;
    canvas.style.height = `${(h * scale) / dpr}px`;
  }
  // 절전 중에는 다음 장이 없다. 글이 접히거나 늦게 도착한 글꼴로 높이가 바뀌면 그때 맞춘다.
  const resize = new ResizeObserver(() => {
    if (!isSaver() || lastHeight < 0) return;
    const { w, scale, wide } = fitWindow();
    if (canvas.width !== w || lastRatio !== scale / (window.devicePixelRatio || 1) || height(wide !== null) !== lastHeight) repaint();
  });
  resize.observe(host);
  if (mode === "rest") resize.observe(panel);
  const stop = startLoop(canvas, (ms) => {
    fit();
    const g = canvas.getContext("2d");
    if (g === null) return;
    g.imageSmoothingEnabled = false;
    draw(g, ms);
  });
  return () => {
    lastHeight = -1;
    resize.disconnect();
    stop();
  };
}
