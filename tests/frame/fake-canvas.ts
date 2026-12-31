import { vi } from "vitest";

/** 시험 화면에는 그림판이 없다. 무엇을 그렸는지만 적는 가짜 그림판을 끼운다. 천은 고른 회색이다. */
export function fakeCanvas() {
  const drawn = new Map<HTMLCanvasElement, unknown[]>(), put = new Map<HTMLCanvasElement, Uint8ClampedArray[]>();
  let blocked = false;
  const spy = vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(function (this: HTMLCanvasElement) {
    if (blocked && !this.isConnected) return null;
    const el = this, note = (what: unknown): void => { drawn.set(el, [...(drawn.get(el) ?? []), what]); };
    const known: Record<string, unknown> = {
      canvas: el,
      drawImage: (im: unknown) => note(im),
      getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4).fill(200) }),
      createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      putImageData: (im: { data: Uint8ClampedArray }) => { put.set(el, [...(put.get(el) ?? []), im.data.slice()]); },
    };
    return new Proxy(known, { get: (o, k) => (k in o ? o[k as string] : () => {}), set: () => true }) as never;
  });
  return { drawn, put, blockLayers: (on: boolean) => { blocked = on; }, restore: () => spy.mockRestore() };
}
export const nextFrame = () => new Promise<number>(requestAnimationFrame);
/** 어떤 크기의 그림 한 장. */
export const picture = (): HTMLImageElement => new Image();
