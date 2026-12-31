// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from "vitest";
import { foeArt } from "../../frame/draw/foe";
import { WANTED } from "../../shared/game/rules";

afterEach(() => { vi.restoreAllMocks(); });
const im = Object.assign(new Image(), { width: 150, height: 121 });
const inks = (foe: string): string => {
  const used: string[] = [];
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage() {}, fillRect() {}, set fillStyle(c: string) { used.push(c); } } as never);
  const pic = foeArt((n) => (n === "foe-red" ? Object.assign(new Image(), { width: 150, height: 121 }) : null), foe);
  expect([pic!.width, pic!.height]).toEqual([150, 121]);
  return [...new Set(used)].sort().join();
};
it("붉은 돛의 선장 셋은 붉은 돛 그림을 함께 쓰고 깃발의 색으로 가른다", () => {
  expect(new Set([...WANTED.fog, ...WANTED.far].map(inks)).size).toBe(3);
});
it("깃발 합성 판이 처음부터 손실이면 원본을 유지하고 복구 뒤에만 다시 그린다", () => {
  const source = new Image(150, 121);
  let lost = true;
  const ctx = vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    drawImage() {}, fillRect() {}, isContextLost: () => lost,
  } as never);
  const art = () => source;
  expect(foeArt(art, "redfox")).toBe(source);
  const first = ctx.mock.contexts[0], calls = ctx.mock.calls.length;
  expect(foeArt(art, "redfox")).toBe(source);
  expect(ctx).toHaveBeenCalledTimes(calls);
  lost = false;
  if (!(first instanceof HTMLCanvasElement)) throw Error("깃발 그림판이 없습니다.");
  first.dispatchEvent(new Event("contextrestored"));
  const restored = foeArt(art, "redfox");
  expect(restored).toBeInstanceOf(HTMLCanvasElement);
  expect(foeArt(art, "redfox")).toBe(restored);
});
it("대체 판을 만들 수 없었다면 이전 깃발 판의 복구 신호로 원본에 깃발을 다시 그린다", () => {
  const source = new Image(150, 121), art = () => source;
  const ctx = vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage() {}, fillRect() {} } as never);
  const first = foeArt(art, "redfox")!;
  first.dispatchEvent(new Event("contextlost"));
  ctx.mockReturnValueOnce(null);
  expect(foeArt(art, "redfox")).toBe(source);
  expect(foeArt(art, "redfox")).toBe(source);
  first.dispatchEvent(new Event("contextrestored"));
  const restored = foeArt(art, "redfox");
  expect(restored).toBeInstanceOf(HTMLCanvasElement);
  expect(restored).not.toBe(first);
});
it("상대의 깃발 그림판이 복구되면 같은 원본으로 다시 그린다", () => {
  const drawImage = vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage, fillRect() {} } as never);
  const first = foeArt(() => im, "redfox")!;
  first.dispatchEvent(new Event("contextrestored"));
  const restored = foeArt(() => im, "redfox");
  expect(restored).not.toBe(first);
  expect(drawImage.mock.calls).toEqual([[im, 0, 0], [im, 0, 0]]);
});
it("다른 상대는 제 그림을 그대로 쓰고, 그림이 아직 없으면 없다고 한다", () => {
  expect(foeArt((n) => (n === "foe-redflag" ? im : null), "redflag")).toBe(im); expect(foeArt((n) => (n === "foe-red" ? im : null), "red")).toBe(im); expect(foeArt(() => null, "redfox")).toBeNull();
});
