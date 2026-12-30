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
it("다른 상대는 제 그림을 그대로 쓰고, 그림이 아직 없으면 없다고 한다", () => {
  expect(foeArt((n) => (n === "foe-redflag" ? im : null), "redflag")).toBe(im); expect(foeArt((n) => (n === "foe-red" ? im : null), "red")).toBe(im); expect(foeArt(() => null, "redfox")).toBeNull();
});
