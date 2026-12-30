// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { loadArt } from "../../frame/draw/art";

/** src에 "bad"가 들어 있으면 깨진 그림이다. */
class FakeImage {
  onload: (() => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  width = 0; height = 0;
  #src = "";
  get src() { return this.#src; }
  set src(v: string) { this.#src = v; queueMicrotask(() => (v.includes("bad") ? this.onerror?.(new Error("깨짐")) : this.onload?.())); }
}
beforeEach(() => { vi.stubGlobal("Image", FakeImage); });
afterEach(() => { vi.unstubAllGlobals(); });
const file = (name: string, b64 = "AAAA") => ({ name, w: 2, h: 2, b64 });

it("이름으로 그림을 찾는다", async () => {
  const m = await loadArt(JSON.stringify({ files: [file("ship"), file("sky-day")] }));
  expect([...m.keys()].sort()).toEqual(["ship", "sky-day"]);
  expect(m.get("ship")!.src).toBe("data:image/webp;base64,AAAA");
});
it("깨진 그림 하나를 빼고 나머지가 온다", async () => {
  const m = await loadArt(JSON.stringify({ files: [file("ship"), file("port-x", "bad"), file("sky-day")] }));
  expect([...m.keys()].sort()).toEqual(["ship", "sky-day"]);
});
it("묶음이 이상해도 던지지 않는다", async () => {
  for (const s of ["", "{", "null", "{}", '{"files":3}', '{"files":[null,{"name":1}]}']) expect((await loadArt(s)).size).toBe(0);
});
