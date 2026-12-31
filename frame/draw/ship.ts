import type { PartId, PortId, ShipId, View } from "../../shared/schema";
import { RULES } from "../../shared/game/rules";
import { DYES, dyeCloth, lumps } from "./dye";
import { drawGun, drawPlate, type Gear } from "./gear";
import { noise } from "./life";
import type { Art } from "./sea";
import { cachePicture, isRestoring, rememberFailure, retryPicture, type Failure } from "./screen";

/** 내 배의 모습. 산 돛과 물감과 창고와 선체 보강과 포, 배의 크기, 상한 정도, 발견한 수가 그대로 보인다. */
export type ShipLook = { grade: number; ship: ShipId; sail: PartId; hold: PartId; plate: PartId; gun: PartId; hull: number; found: number; fog: boolean; dye: PortId | null };
export const lookOf = (v: View): ShipLook => ({ grade: v.grade, ship: v.ship, sail: v.parts.sail, hold: v.parts.hold, plate: v.parts.plate, gun: v.parts.gun, hull: v.hull, found: v.found.length, fog: v.fog !== "no", dye: v.dyes.on });

type G = CanvasRenderingContext2D;
type Box = [x: number, y: number, w: number, h: number];
/** 모든 겹은 같은 좌표를 쓴다. cut부터 아래가 선체, keel이 물에 닿는 줄. still은 돛 겹에 든 고물처럼 바람에 움직이지 않는 자리. */
type Frame = { name: string; w: number; h: number; cut: number; keel: number; left: number; right: number; flags: Box[]; top: [number, number]; stern: [number, number]; bow: [number, number]; gear: Gear; still?: Box[] };
const SMALL: Frame = { name: "ship", w: 158, h: 140, cut: 115, keel: 138, left: 23, right: 127, flags: [[81, 17, 13, 7]], top: [80, 20], stern: [21, 108], bow: [139, 104], gear: { left: 20, right: 130, belt: [122, 132], gun: [89, 118] } };
const LARGE: Frame = { name: "ship2", w: 174, h: 139, cut: 105, keel: 136, left: 8, right: 154, flags: [[54, 6, 7, 6], [113, 7, 7, 7], [1, 66, 11, 10]], top: [112, 10], stern: [53, 9], bow: [172, 82], gear: { left: 8, right: 156, belt: [120, 132], gun: [64, 114] }, still: [[0, 88, 50, 51]] };
const TRADE: Frame = { name: "trade", w: 172, h: 149, cut: 103, keel: 146, left: 8, right: 146, flags: [[57, 9, 15, 9], [110, 9, 18, 9]], top: [109, 12], stern: [56, 12], bow: [170, 97], gear: { left: 9, right: 142, belt: [125, 139], gun: [84, 109] }, still: [[0, 84, 40, 19], [54, 88, 8, 61], [120, 94, 14, 20]] };
const SWIFT: Frame = { name: "swift", w: 172, h: 148, cut: 116, keel: 138, left: 14, right: 150, flags: [[88, 9, 15, 8]], top: [87, 12], stern: [56, 30], bow: [163, 118], gear: { left: 14, right: 150, belt: [126, 136], gun: [94, 118] } };
const WAR: Frame = { name: "war", w: 175, h: 152, cut: 114, keel: 147, left: 8, right: 148, flags: [[59, 9, 15, 9], [113, 9, 14, 9]], top: [112, 12], stern: [58, 12], bow: [172, 98], gear: { left: 12, right: 142, belt: [129, 143], gun: [70, 115] }, still: [[0, 84, 52, 30], [140, 100, 35, 14], [106, 6, 8, 14], [48, 55, 10, 8], [105, 55, 10, 8]] };
const KINDS: Record<ShipId, Frame> = { plain: LARGE, trade: TRADE, swift: SWIFT, war: WAR };
export const frameOf = (look: Pick<ShipLook, "grade" | "ship">): Frame => (look.grade > 1 ? KINDS[look.ship] : SMALL);

/** 다 맞춘 배. 돛천과 깃발은 따로 움직이게 떼어 둔다. */
export type Ship = { frame: Frame; whole: HTMLCanvasElement; bare: HTMLCanvasElement; sail: HTMLCanvasElement; light: HTMLCanvasElement; deck: HTMLCanvasElement; glow: number };

function board(w: number, h: number, boards: HTMLCanvasElement[]): [HTMLCanvasElement, G] | null {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const g = c.getContext("2d");
  if (g !== null && !g.isContextLost?.()) return [c, g];
  boards.push(c); // 실패한 판만 실패 표시에 남긴다
  return null;
}

/** 상한 자리의 수. 조금 긁힌 것은 티가 나지 않고, 다 고치면 말끔하다. */
export const scars = (hull: number): number => Math.max(0, RULES.hullMax - hull - 1);

/** 선체의 금과 구멍. 선체가 있는 칸에만 그려지고, 자리는 늘 같아 고칠 때마다 하나씩 사라진다. */
function drawScars(g: G, f: Frame, n: number): void {
  g.save();
  g.globalCompositeOperation = "source-atop";
  for (let i = 0; i < n; i++) {
    const x = Math.round(f.left + 10 + ((i * 0.38 + 0.12) % 1) * (f.right - f.left - 26)), y = Math.round(f.cut + 5 + noise(i, 61) * (f.keel - f.cut - 16));
    if (i % 3 === 1) { // 구멍: 부서진 널 가장자리와 검은 속
      g.fillStyle = "#d9a867"; g.fillRect(x - 1, y - 1, 9, 7); g.fillRect(x + 1, y - 2, 3, 9);
      g.fillStyle = "#120a0c"; g.fillRect(x, y, 7, 5); g.fillRect(x + 2, y - 1, 3, 7);
      g.fillStyle = "#8a5a30"; g.fillRect(x + 1, y + 2, 4, 1);
      continue;
    }
    for (let k = 0, X = x, Y = y - 3; k < 11; k++) { // 금: 들쭉날쭉한 검은 줄과 밝은 속살
      g.fillStyle = "#e2b679"; g.fillRect(X + 1, Y, 1, 1);
      g.fillStyle = "#160c0c"; g.fillRect(X, Y, noise(i, k) > 0.7 ? 2 : 1, 1);
      Y += 1; X += noise(i * 7, k) > 0.45 ? 1 : noise(i * 7, k) < 0.2 ? -1 : 0;
    }
  }
  g.restore();
}

/** 가장 큰 배의 금빛 띠와 불 켜진 창. 선체가 있는 칸에만 그려진다. */
function drawGilt(g: G, f: Frame): void {
  const mid = (f.left + f.right) / 2, half = (f.right - f.left) / 2, y0 = f.gear.belt[0] - 4;
  g.save();
  g.globalCompositeOperation = "source-atop";
  for (let x = f.left; x < f.right; x++) {
    const y = Math.round(y0 - ((x - mid) / half) ** 2 * 5); // 뱃전을 따라 양 끝이 들린다
    g.fillStyle = "#6b3c0c"; g.fillRect(x, y + 2, 1, 1);
    g.fillStyle = x % 9 === 0 ? "#fff6c8" : "#ffd23f"; g.fillRect(x, y, 1, 2);
  }
  for (let i = 0; i < 4; i++) { const x = f.left + 7 + i * 7; g.fillStyle = "#3a1c0c"; g.fillRect(x - 1, y0 - 13 + i, 5, 6); g.fillStyle = "#ffe08a"; g.fillRect(x, y0 - 12 + i, 3, 4); g.fillStyle = "#fffbe0"; g.fillRect(x, y0 - 12 + i, 1, 2); }
  g.restore();
}

/** 돛 그림에서 천이 아닌 칸을 비운다. 돛대와 줄은 색으로, 깃발은 자리로, 선체의 난간과 짐은 덩이가 통째로 still 안에 있는지로 가른다. */
export function onlyCloth(d: Uint8ClampedArray, w: number, h: number, frame: Pick<Frame, "flags" | "still">): void {
  const within = (box: Box, x: number, y: number): boolean => x >= box[0] && x < box[0] + box[2] && y >= box[1] && y < box[1] + box[3];
  for (let i = 0; i < w * h; i++) {
    const o = i * 4, r = d[o], gr = d[o + 1], bl = d[o + 2];
    const wood = r < 150 && gr < 100 && r > bl * 1.5 && r > gr * 1.3, dark = Math.max(r, gr, bl) < 46 && !(bl >= 28 && bl > r * 1.4); // 폭풍 돛의 남색 그늘은 천이다
    if (wood || dark || frame.flags.some((b) => within(b, i % w, (i / w) | 0))) d[o + 3] = 0;
  }
  // 이어진 덩이마다 본다. 돛 자락은 고물 위로 내려와도 바깥의 천과 이어져 있어 남는다.
  for (const lump of lumps(w, h, (i) => d[i * 4 + 3] !== 0)) if ((frame.still ?? []).some((b) => lump.every((i) => within(b, i % w, (i / w) | 0)))) for (const i of lump) d[i * 4 + 3] = 0;
}

/** 배를 돛 겹과 선체 겹으로 맞춘다. 그림이 아직 없으면 null. boards는 합성 실패 때 중간 판들을 모아 실패 표시에 쓴다. */
function build(art: Art, look: ShipLook, boards: HTMLCanvasElement[]): Ship | null {
  const frame = frameOf(look), { w, h, name } = frame;
  const cloth = art(`${name}-${look.sail}`), body = art(`${name}-${look.hold}`);
  if (cloth === null || body === null) return null;
  const [whole, bare, sail, light, deck, hull] = Array.from({ length: 6 }, () => board(w, h, boards));
  if (!whole || !bare || !sail || !light || !deck || !hull) return null;
  hull[1].drawImage(body, 0, 0);
  drawPlate(hull[1], frame.gear, look.plate);
  if (look.grade > 2) drawGilt(hull[1], frame);
  drawScars(hull[1], frame, scars(look.hull));
  // 돛대와 줄을 뺀 천만 물들고 바람에 움직인다.
  sail[1].drawImage(cloth, 0, 0);
  const a = sail[1].getImageData(0, 0, w, h), b = light[1].createImageData(w, h);
  onlyCloth(a.data, w, h, frame);
  for (let o = 0; o < a.data.length; o += 4) if (a.data[o + 3] !== 0) { b.data[o] = b.data[o + 1] = 255; b.data[o + 2] = 235; b.data[o + 3] = 255; }
  const dye = look.dye === null ? undefined : DYES[look.dye];
  if (dye !== undefined) dyeCloth(a, w, h, dye, look.sail === "sail-moon");
  sail[1].putImageData(a, 0, 0); light[1].putImageData(b, 0, 0);
  // 물들인 천은 처음 천 위에 덮는다.
  for (const [, g] of [whole, bare]) { g.drawImage(cloth, 0, 0); if (dye !== undefined) g.drawImage(sail[0], 0, 0); drawGun(g, frame.gear, look.gun, look.grade > 1); g.drawImage(hull[0], 0, 0); }
  for (const [x, y, fw, fh] of frame.flags) bare[1].clearRect(x, y, fw, fh);
  return { frame, whole: whole[0], bare: bare[0], sail: sail[0], light: light[0], deck: deck[0], glow: look.sail === "sail-storm" ? 0.14 : look.sail === "sail-plain" ? 0.25 : 0.45 };
}

/** 그림 한 장이 깨졌으면 그 자리만 처음 것으로 바꾼다. 배가 통째로 사라지지는 않는다. */
export function drawable(art: Art, want: ShipLook): ShipLook {
  // 새 배의 그림 묶음이 아직 안 왔으면 두돛배로 보인다.
  const look = art(`${frameOf(want).name}-sail-plain`) === null || art(`${frameOf(want).name}-hold-plain`) === null ? { ...want, ship: "plain" as const } : want;
  const { name } = frameOf(look), has = (part: PartId): boolean => art(`${name}-${part}`) !== null;
  return { ...look, sail: has(look.sail) ? look.sail : "sail-plain", hold: has(look.hold) ? look.hold : "hold-plain" };
}

/** 컨텍스트가 죽었던 판이 지금 살아 있는지. 복구 신호를 처리하는 동안에만 부른다. */
const alive = (b: HTMLCanvasElement): boolean => { const g = b.getContext("2d"); return g !== null && !g.isContextLost?.(); };

/** 조선소에서는 여러 모습을 함께 보인다. 합성 실패도 기억해 같은 배를 매 프레임 다시 만들지 않는다. */
const docks = new WeakMap<Art, Map<string, Ship | Failure>>();
export function shipOf(art: Art, want: ShipLook): Ship | null {
  const look = drawable(art, want);
  let dock = docks.get(art);
  if (dock === undefined) docks.set(art, (dock = new Map()));
  const key = [frameOf(look).name, look.sail, look.hold, look.plate, look.gun, scars(look.hull), look.grade > 2, look.dye].join();
  const old = dock.get(key);
  if (old !== undefined) {
    if (!("boards" in old)) return old;
    if (!retryPicture(old) && (!isRestoring() || !old.boards.every(alive))) return null;
    dock.delete(key);
  }
  const boards: HTMLCanvasElement[] = [];
  const ship = build(art, look, boards);
  if (ship === null && boards.length === 0) return null; // 아직 도착하지 않은 그림은 캐시하지 않는다.
  if (dock.size >= 24) dock.delete(dock.keys().next().value ?? "");
  if (ship === null) rememberFailure(dock, key, boards);
  else cachePicture(dock, key, ship, [ship.whole, ship.bare, ship.sail, ship.light, ship.deck]);
  return ship;
}

const COLORS = ["#ffd23f", "#4fd0e0", "#ff7a59", "#9be36b", "#ff9ecb", "#c7a4ff", "#ffffff", "#ff4d4d"];
/** 발견할 때마다 돛대 줄에 하나씩 걸리는 기념 깃발. */
function drawPennants(g: G, f: Frame, n: number, t: number, wind: number): void {
  const side = Math.ceil(n / 2);
  g.fillStyle = "#3a2418"; // 깃발을 매단 줄
  for (const [ex, ey] of n > 1 ? [f.stern, f.bow] : [f.stern]) {
    const long = Math.max(Math.abs(ex - f.top[0]), Math.abs(ey - f.top[1]));
    for (let i = 0; i <= long; i++) { const k = i / long; g.fillRect(Math.round(f.top[0] + (ex - f.top[0]) * k), Math.round(f.top[1] + (ey - f.top[1]) * k + Math.sin(k * Math.PI) * 4), 1, 1); }
  }
  for (let i = 0; i < Math.min(n, COLORS.length); i++) {
    const front = i % 2 === 1, end = front ? f.bow : f.stern, k = (Math.floor(i / 2) + 1) / (Math.max(side, 3) + 1);
    // 줄은 가운데가 조금 처진다
    const x = Math.round(f.top[0] + (end[0] - f.top[0]) * k), y = Math.round(f.top[1] + (end[1] - f.top[1]) * k + Math.sin(k * Math.PI) * 4), o = Math.round(Math.sin(t * 5 + i * 1.7) * wind);
    g.fillStyle = "#1a1016"; g.fillRect(x - 1, y - 1, 9, 5); g.fillRect(x + o, y + 3, 7, 3); g.fillRect(x + 1 + o, y + 5, 5, 3);
    g.fillStyle = COLORS[i];
    g.fillRect(x, y, 7, 3); g.fillRect(x + 1 + o, y + 3, 5, 2); g.fillRect(x + 2 + o, y + 5, 3, 2);
  }
}
/** 안개 앞까지 가 본 배의 긴 금빛 깃발. */
function drawStreamer(g: G, f: Frame, t: number, wind: number): void {
  const [x, y] = f.top;
  for (let q = 0; q < 30; q++) {
    const u = q / 30, X = x + 1 + Math.round(q * (0.3 + 0.7 * wind)), Y = Math.max(1, Math.round(y - 9 + Math.sin(q * 0.4 - t * 7) * 2.4 * u * wind + (1 - wind) * q * 0.8)), h = Math.max(1, Math.round(6 * (1 - u)));
    g.fillStyle = "#3a2208"; g.fillRect(X, Y - 1, 1, h + 2);
    g.fillStyle = q % 9 < 6 ? "#ffd23f" : "#fff6d0"; g.fillRect(X, Y, 1, h);
  }
}

/** 지도 밖까지 가는 배의 뱃머리에 매단 별등. 별 하나가 숨 쉬듯 빛난다. */
function drawStarLamp(g: G, f: Frame, t: number): void {
  const x = f.bow[0] - 6, y = f.bow[1] + 9, on = 0.5 + 0.5 * Math.sin(t * 2.2);
  g.fillStyle = "#3a2418"; g.fillRect(x, y - 8, 1, 4);
  g.save(); g.globalCompositeOperation = "lighter";
  for (const [r, a] of [[10, 0.1], [7, 0.16]] as const) { g.globalAlpha = a + 0.1 * on; g.fillStyle = "#ffcf5a"; g.fillRect(x - r, y - r + 2, r * 2 + 1, r * 2 - 3); g.fillRect(x - r + 2, y - r, r * 2 - 3, r * 2 + 1); }
  g.restore();
  for (const [c, o] of [["#3a2208", 1], ["#ffd23f", 0]] as const) { g.fillStyle = c; g.fillRect(x - 5 - o, y - o, 11 + o * 2, 1 + o * 2); g.fillRect(x - o, y - 5 - o, 1 + o * 2, 11 + o * 2); g.fillRect(x - 2 - o, y - 2 - o, 5 + o * 2, 5 + o * 2); }
  g.fillStyle = on > 0.4 ? "#ffffff" : "#fff6c8"; g.fillRect(x - 1, y - 1, 3, 3); if (on > 0.7) { g.fillRect(x - 3, y, 7, 1); g.fillRect(x, y - 3, 1, 7); }
}

/** 돛에 바람결이 지나고 깃발이 나부끼는 배 한 장. 바람이 멎으면 깃발이 처지고 돛이 잠잠하다. */
export function rigged(s: Ship, look: ShipLook, t: number, wind: number): HTMLCanvasElement {
  const { frame: f, deck } = s, g = deck.getContext("2d");
  if (g === null) return s.whole;
  g.clearRect(0, 0, f.w, f.h);
  g.drawImage(s.bare, 0, 0);
  // 돛은 같은 만큼 밀리는 줄을 묶고 그 위의 빛만 한 줄씩 그린다.
  let start = 0, offset = 0;
  for (let y = 0; y <= f.cut; y++) {
    const next = y === f.cut ? 0 : Math.round((Math.sin(y * 0.13 - t * 5) * 1.3 + 1.2) * wind);
    if (next === offset && y < f.cut) continue;
    if (offset !== 0) g.drawImage(s.sail, 0, start, f.w, y - start, offset, start, f.w, y - start);
    for (let row = start; row < y; row++) {
      const a = Math.sin(row * 0.09 - t * 3.2) * s.glow * wind;
      if (a <= 0.02) continue;
      g.globalAlpha = a;
      g.drawImage(s.light, 0, row, f.w, 1, offset, row, f.w, 1);
    }
    g.globalAlpha = 1;
    start = y;
    offset = next;
  }
  if (look.found > 0) drawPennants(g, f, look.found, t, wind);
  f.flags.forEach(([fx, fy, fw, fh], n) => {
    if (look.fog && Math.abs(fx - f.top[0]) < 3) return;
    for (let q = 0; q < fw; q++) {
      const u = q / fw, x = fx + Math.round(q * (0.35 + 0.65 * wind)), y = fy + Math.round(Math.sin(q * 0.55 - t * 9 + n) * 2.2 * u * wind + (1 - wind) * q * 0.9);
      g.drawImage(s.whole, fx + q, fy, 1, fh, x, Math.max(0, y), 1, fh);
    }
  });
  if (look.fog) drawStreamer(g, f, t, wind);
  if (look.grade > 3) drawStarLamp(g, f, t);
  return deck;
}

/** 해도와 뱃길 위의 작은 배. 지금 배를 그대로 줄인다. */
export function drawMini(canvas: HTMLCanvasElement, art: Art, look: ShipLook): boolean {
  const s = shipOf(art, look), g = canvas.getContext("2d");
  if (s === null || g === null || g.isContextLost?.()) return false;
  const k = Math.min(canvas.width / s.frame.w, canvas.height / s.frame.keel), w = s.frame.w * k, h = s.frame.h * k;
  g.clearRect(0, 0, canvas.width, canvas.height);
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = "high";
  g.drawImage(s.whole, (canvas.width - w) / 2, canvas.height - s.frame.keel * k, w, h);
  return true;
}

/** 부품 그림의 크기. 화면에는 절반으로 보여 촘촘한 화면에서도 또렷하다. */
export const PIC = { w: 192, h: 144 };
/** 단 부품 하나만 가까이 본 그림: 돛은 물들인 돛 전체, 창고는 덧댄 것 없는 선체, 보강은 뱃전의 판, 포는 갑판 위의 포. 그림이 아직 없으면 false. */
export function drawPart(canvas: HTMLCanvasElement, art: Art, want: ShipLook, slot: "sail" | "hold" | "plate" | "gun"): boolean {
  const g = canvas.getContext("2d");
  if (g === null || g.isContextLost?.()) return false;
  /** 배 그림의 한 자리를 칸에 꽉 차게, 비율을 지켜 옮긴다. base는 그 자리의 아래 끝이 놓일 줄이고, 없으면 가운데다. 키울 때는 네모가 또렷하게, 줄일 때는 부드럽게. */
  const put = (from: CanvasImageSource, [x, y, w, h]: Box, base?: number): void => {
    const k = Math.min(PIC.w / w, PIC.h / h);
    canvas.width = PIC.w; canvas.height = PIC.h;
    g.imageSmoothingEnabled = k % 1 !== 0;
    g.imageSmoothingQuality = "high";
    g.drawImage(from, x, y, w, h, (PIC.w - w * k) / 2, base === undefined ? (PIC.h - h * k) / 2 : base - h * k, w * k, h * k);
  };
  if (slot === "gun") { // 처음 배에서는 갑판에 안 보이는 낡은 포도 여기서는 보인다
    const small = board(48, 36, []);
    if (small === null) return false;
    const [deck, d] = small;
    d.fillStyle = "#5a3214"; d.fillRect(0, 26, 48, 10);
    for (let y = 26; y < 36; y += 5) { d.fillStyle = "#c98d4a"; d.fillRect(0, y, 48, 4); d.fillStyle = "#efbf78"; d.fillRect(0, y, 48, 1); }
    drawGun(d, { left: 0, right: 48, belt: [0, 0], gun: [want.gun === "gun-plain" ? 18 : want.gun === "gun-swivel" ? 11 : 10, 26] }, want.gun, true);
    put(deck, [0, 0, 48, 36]);
    return true;
  }
  const look = drawable(art, want), s = shipOf(art, { ...look, hull: RULES.hullMax }), f = frameOf(look), body = art(`${f.name}-${look.hold}`);
  if (s === null || body === null) return false;
  if (slot === "sail") put(s.whole, [0, 0, f.w, f.cut]);
  else if (slot === "hold") { // 선체만 물에 띄운다. 그림의 빈 양옆은 잘라 크게 보인다
    const x = Math.max(0, f.left - 10), w = Math.min(f.w, f.bow[0] + 12) - x;
    put(body, [x, f.cut - 26, w, f.keel - f.cut + 26], PIC.h * 0.9);
  }
  else put(s.whole, [Math.round((f.left + f.right) / 2) - 32, f.keel - 40, 64, 48]);
  return true;
}
