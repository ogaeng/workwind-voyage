// @vitest-environment happy-dom
import { readdirSync } from "node:fs";
import { expect, it } from "vitest";
import { drawGun, drawPlate } from "../../frame/draw/gear";
import { drawShip } from "../../frame/draw/sea";
import { drawable, frameOf, lookOf, scars, shipOf } from "../../frame/draw/ship";
import { artCrew } from "../../server/generated/art-crew";
import { artFar } from "../../server/generated/art-far";
import { artFog } from "../../server/generated/art-fog";
import { artNear } from "../../server/generated/art-near"; import { artOff } from "../../server/generated/art-off";
import { CATALOG } from "../../shared/content/index";
import { CREW, PARTS, RULES, SHIPS } from "../../shared/game/rules";
import type { PartId, ShipId } from "../../shared/schema";
import { fakeCanvas } from "./fake-canvas";
import { portView } from "../helpers/view";

const files = new Map([artNear, artFog, artCrew, artFar, artOff].flatMap((pack) => (JSON.parse(pack) as { files: { name: string; w: number; h: number }[] }).files).map((f) => [f.name, f]));

const kinds = Object.keys(SHIPS) as ShipId[];
it("돛과 창고마다 배 다섯의 그림이 있고, 틀이 모두 같다", () => {
  for (const look of [{ grade: 1, ship: "plain" as const }, ...kinds.map((ship) => ({ grade: 2, ship }))]) for (const [part, { slot }] of Object.entries(PARTS)) {
    if (slot === "plate" || slot === "gun") continue; // 그림 파일 없이 코드로 그린다(gear.ts)
    const f = frameOf(look), file = files.get(`${f.name}-${part}`);
    expect([file?.w, file?.h], `${f.name}-${part}`).toEqual([f.w, f.h]);
  }
});
it("코드로 그리는 판과 포도 저마다 다르게 그려진다", () => {
  const at = { left: 0, right: 60, belt: [20, 40] as [number, number], gun: [10, 20] as [number, number] }, seen = new Map<string, string>();
  for (const [id, { slot }] of Object.entries(PARTS)) {
    if (slot !== "plate" && slot !== "gun") continue;
    const marks: string[] = [], g = new Proxy({}, { get: () => (...a: unknown[]) => { marks.push(a.join()); }, set: (_, k, v) => { marks.push(`${String(k)}=${v}`); return true; } }) as CanvasRenderingContext2D;
    if (slot === "plate") drawPlate(g, at, id as PartId); else drawGun(g, at, id as PartId, true);
    if (id !== "plate-plain") expect(marks.length, id).toBeGreaterThan(5);
    const drawn = marks.join("|"); expect(seen.get(drawn), id).toBeUndefined(); seen.set(drawn, id);
  }
});
it("항구마다 단골 그림 두 장이 바탕과 같은 크기로 있다", () => {
  for (const { id } of CATALOG.ports) for (const step of ["", "-2", "-3"]) expect([files.get(`port-${id}${step}`)?.w, files.get(`port-${id}${step}`)?.h], id + step).toEqual([360, 405]);
  for (const id of Object.keys(CREW)) expect(files.has(`face-${id}`), id).toBe(true);
  for (const pack of ["near", "fog", "crew", "far", "off", "dream"]) expect(readdirSync(`art/${pack}`).filter((f) => !f.endsWith(".webp"))).toEqual([]);
});
it("배의 모습은 산 것과 상한 만큼, 발견을 따른다", () => {
  const v = portView({ grade: 2, hull: 4, found: ["f1", "f2"], fog: "seen", parts: { sail: "sail-moon", hold: "hold-whale", plate: "plate-plain", gun: "gun-plain", owned: ["sail-moon", "hold-whale"] } });
  expect(lookOf(v)).toEqual({ grade: 2, ship: "plain", sail: "sail-moon", hold: "hold-whale", plate: "plate-plain", gun: "gun-plain", hull: 4, found: 2, fog: true, dye: null });
  expect(scars(RULES.hullMax)).toBe(0); expect(scars(4)).toBeGreaterThan(scars(7)); // 고치면 말끔하다
});
it("돛 그림 한 장이 깨져도 그 돛만 처음 것으로 그린다", () => {
  const look = lookOf(portView({ grade: 1, parts: { sail: "sail-moon", hold: "hold-whale", plate: "plate-plain", gun: "gun-plain", owned: ["sail-moon", "hold-whale"] } })), whole = new Image();
  expect(drawable(() => whole, look)).toEqual(look);
  expect(drawable((name) => (name === "ship-sail-moon" ? null : whole), look)).toEqual({ ...look, sail: "sail-plain" });
  // 새 배의 그림이 아직 안 왔으면 두돛배로 그린다
  const war = { ...look, grade: 2, ship: "war" as const };
  expect(drawable(() => whole, war)).toEqual(war); expect(drawable((name) => (name.startsWith("war-") ? null : whole), war)).toEqual({ ...war, ship: "plain" });
});
it("부두의 배를 확대해도 기울어진 선체의 모든 칸을 제자리에 옮기고 소수 배율의 이음매를 보존한다", () => {
  const fake = fakeCanvas(), whole = new Image();
  try {
    const look = lookOf(portView()), ship = shipOf(() => whole, look)!;
    const columns = (scale: number) => {
      const dest: number[][] = [];
      const drawImage = (_im: CanvasImageSource, ...a: number[]) => {
        const [sx, , w, h, x, y, dw, dh] = a;
        if (h === 1) return; // 수면에 비친 배
        if (!Number.isInteger(scale)) expect(w).toBe(1);
        for (let i = 0; i < w; i++) dest.push([sx + i, x + i, y, h, dw - w, dh - h]);
      };
      const g = { drawImage, save() {}, restore() {}, fillRect() {} } as unknown as CanvasRenderingContext2D;
      drawShip(g, ship, look, 120, 0, 0, 200, 0.12, scale);
      return dest;
    };
    const unbatched = columns(1.25);
    expect(unbatched.map(([x]) => x)).toEqual(Array.from({ length: ship.frame.w }, (_, i) => i));
    expect(columns(1)).toEqual(unbatched);
    expect(columns(2)).toEqual(unbatched);
  } finally { fake.restore(); }
});
it("산 물감이 배에 칠해지고, 물감만 다른 배는 따로 맞춘다", () => {
  const fake = fakeCanvas(), whole = new Image(), art = () => whole;
  try {
    const look = (on: string | null) => lookOf(portView({ grade: 2, dyes: { on, owned: ["tea", "lamp"] } }));
    expect([look("tea").dye, look(null).dye]).toEqual(["tea", null]);
    const [plain, tea, lamp] = [null, "tea", "lamp"].map((on) => shipOf(art, look(on))!), cloth = (s: typeof tea) => fake.put.get(s.sail)![0].join();
    expect(new Set([cloth(plain), cloth(tea), cloth(lamp)]).size).toBe(3);
    // 통째 그림에도, 깃발을 뺀 그림에도 물든 천이 얹힌다
    for (const s of [tea, lamp]) for (const part of [s.whole, s.bare]) expect(fake.drawn.get(part)).toContain(s.sail);
    expect(fake.drawn.get(plain.whole)).not.toContain(plain.sail);
    expect(shipOf(art, look("tea"))).toBe(tea);
  } finally { fake.restore(); }
});
