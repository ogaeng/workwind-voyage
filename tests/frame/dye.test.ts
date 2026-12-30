import { expect, it } from "vitest";
import { DYES, dyeCloth, lumps } from "../../frame/draw/dye";
import { onlyCloth } from "../../frame/draw/ship";
import { CATALOG } from "../../shared/content/index";

const W = 60, H = 60;
/** 왼쪽 반은 밝고 오른쪽 반은 어두운 돛천. 맨 윗줄은 천이 아니다. */
const cloth = (bright: number, dim: number) => {
  const data = new Uint8ClampedArray(W * H * 4);
  for (let i = W; i < W * H; i++) { const c = i % W < W / 2 ? bright : dim; data.set([c, c, c, 255], i * 4); }
  return { data };
};
const dyed = (id: string, c = cloth(220, 120)) => { dyeCloth(c, W, H, DYES[id]); return c.data; };

it("항구마다 물감이 하나씩 있고 저마다 다르게 물든다", () => {
  expect(Object.keys(DYES).sort()).toEqual(CATALOG.ports.map((p) => p.id).sort());
  expect(new Set(Object.keys(DYES).map((id) => dyed(id).join())).size).toBe(CATALOG.ports.length);
});
it("천이 아닌 칸은 건드리지 않고, 천의 밝고 어두움은 남는다", () => {
  for (const id of Object.keys(DYES)) {
    const d = dyed(id), sum = (from: number) => { let n = 0; for (let y = 1; y < H; y++) for (let x = from; x < from + W / 2; x++) for (let c = 0; c < 3; c++) n += d[(y * W + x) * 4 + c]; return n; };
    expect(d.slice(0, W * 4).every((x) => x === 0), id).toBe(true);
    expect(sum(0), id).toBeGreaterThan(sum(W / 2) * 1.1);
  }
});
it("통째로 어두운 돛도 색이 살아나고, 천이 없으면 그대로다", () => {
  const dark = dyed("lamp", cloth(45, 30)); expect(Math.max(...dark.filter((_, i) => i % 4 === 0))).toBeGreaterThan(200);
  const none = { data: new Uint8ClampedArray(W * H * 4) }; dyeCloth(none, W, H, DYES.lamp); expect(none.data.every((x) => x === 0)).toBe(true);
});
it("달무늬 돛의 초승달은 어느 물감 위에서도 희게 남고 둘레가 어둡다", () => {
  const moonAt = (x: number, y: number) => (x - 20) ** 2 + (y - 20) ** 2 < 100 && (x - 25) ** 2 + (y - 20) ** 2 >= 90, streakAt = (x: number, y: number) => y > 35 && x === y;
  const make = () => { const c = cloth(150, 150); for (let y = 1; y < H; y++) for (let x = 0; x < W; x++) if (moonAt(x, y) || streakAt(x, y)) c.data.set([240, 255, 255, 255], (y * W + x) * 4); return c; };
  const sum = (d: Uint8ClampedArray, x: number, y: number) => d[(y * W + x) * 4] + d[(y * W + x) * 4 + 1] + d[(y * W + x) * 4 + 2];
  expect(moonAt(12, 20)).toBe(true); expect(moonAt(9, 20)).toBe(false); expect(moonAt(11, 20) && !moonAt(10, 20)).toBe(true);
  for (const id of Object.keys(DYES)) {
    const c = make(); dyeCloth(c, W, H, DYES[id], true);
    expect(sum(c.data, 12, 20), id).toBe(255 + 253 + 236); expect(sum(c.data, 10, 20), id).toBeLessThan(sum(c.data, 12, 20) * 0.8);
    expect(sum(c.data, 45, 45), `${id} 달빛 줄`).not.toBe(255 + 253 + 236);
    const flat = make(); dyeCloth(flat, W, H, DYES[id]); expect(sum(flat.data, 12, 20), id).not.toBe(255 + 253 + 236);
  }
});
it("이어진 칸끼리 덩이로 묶는다. 줄의 끝과 다음 줄의 처음은 이어지지 않는다", () => {
  const on = new Set([0, 1, 5, 9, 10]); expect(lumps(5, 3, (i) => on.has(i)).map((l) => l.sort((a, b) => a - b))).toEqual([[0, 1, 5, 10], [9]]);
});
it("돛 겹에서 천만 남긴다: 돛대와 깃발과 고물의 난간은 빼고, 고물 위로 내려온 돛 자락은 남긴다", () => {
  const d = new Uint8ClampedArray(W * H * 4), put = (x: number, y: number, w: number, h: number, c: number[]) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) d.set([...c, 255], (j * W + i) * 4); };
  const left = (x: number, y: number) => d[(y * W + x) * 4 + 3] !== 0, white = [220, 210, 190];
  put(20, 5, 20, 40, white); put(40, 0, 2, 60, [90, 50, 25]); put(42, 0, 8, 5, [220, 30, 30]); // 돛, 돛대, 깃발
  put(2, 45, 12, 2, white); put(10, 30, 10, 12, white); put(44, 20, 4, 4, [16, 18, 44]); put(50, 20, 4, 4, [20, 14, 12]); // 난간, 돛에 이어진 자락, 폭풍 돛의 남색 그늘, 검은 테
  onlyCloth(d, W, H, { flags: [[42, 0, 8, 5]], still: [[0, 28, 18, 32]] });
  expect([left(30, 20), left(12, 35), left(45, 21)]).toEqual([true, true, true]);
  expect([left(40, 20), left(45, 2), left(5, 45), left(51, 21)]).toEqual([false, false, false, false]);
});
