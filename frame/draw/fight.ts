import type { CrewId, FoeId, FoeMove, Move, Region, Side } from "../../shared/schema";
import { foeArt } from "./foe";
import { dot, noise } from "./life";
import type { Light } from "./light";
import { drawFightSea, drawRawShip, drawShip, float, type Art, type Wind } from "./sea";
import { shipOf, type ShipLook } from "./ship";
import { cachePicture, rememberFailure, retryPicture, type Failure } from "./screen";

type G = CanvasRenderingContext2D;
/** 방금 벌어진 한 수. from은 그 전의 거리, crew는 재주를 쓴 선원이다. */
export type Blow = {
  mine: Move; crew?: CrewId; theirs: FoeMove; hits: { me: Side; them: Side }; from: 0 | 1 | 2;
  losses: { me: string[]; them: string[] };
};
export type FightArt = { foe: FoeId; ship: ShipLook; range: 0 | 1 | 2; wind: -1 | 0 | 1; region: Region; light: Light; foeHull: number; end: "win" | "lose" | "part" | null };

/** 거리마다 상대 배의 크기, 가로 자리, 물에 닿는 줄(우리 배까지의 몫). */
const NEARNESS = [{ size: 0.52, x: 0.83, base: 0.2 }, { size: 0.78, x: 0.78, base: 0.45 }, { size: 1, x: 0.74, base: 0.72 }] as const;

/** 줄인 상대 배. 거리마다 한 번만 줄인다. 합성에 실패하면 같은 원본과 크기로 매 프레임 다시 줄이지 않고, 그 판이 돌아올 때까지 원본을 보여 준다. */
const small = new WeakMap<HTMLImageElement | HTMLCanvasElement, Map<number, HTMLCanvasElement | Failure>>();
function sized(im: HTMLImageElement | HTMLCanvasElement, size: number): HTMLImageElement | HTMLCanvasElement {
  if (size === 1) return im;
  let bySize = small.get(im);
  if (bySize === undefined) small.set(im, (bySize = new Map()));
  const old = bySize.get(size);
  if (old !== undefined) {
    if (!("boards" in old)) return old;
    if (!retryPicture(old)) return im;
  }
  const c = document.createElement("canvas"), g = c.getContext("2d");
  if (g === null || g.isContextLost?.()) {
    // 합성 실패: 배를 다시 줄이지 않고 원본을 보여 준다. 그 판이 돌아온 신호에만 다시 줄인다.
    rememberFailure(bySize, size, [c]);
    return im;
  }
  c.width = Math.round(im.width * size); c.height = Math.round(im.height * size);
  g.imageSmoothingQuality = "high";
  g.drawImage(im, 0, 0, c.width, c.height);
  cachePicture(bySize, size, c, [c]);
  return c;
}

/** 두 배 사이의 물에 뜬 부표와 바람 깃발. 우리 편이면 상대 쪽으로, 상대 편이면 우리 쪽으로 날리고, 잔잔하면 처진다. water는 물에 닿는 줄이다. */
function drawFlag(g: G, x: number, water: number, wind: -1 | 0 | 1, t: number): void {
  const y = water - 34 + Math.round(Math.sin(t * 1.7));
  for (const [i, w] of [5, 9, 11, 11, 9].entries()) { dot(g, "#0b1330", x + 1 - (w >> 1) - 1, y + 28 + i * 2, w + 2, 2); dot(g, i === 2 ? "#f4ead2" : i < 2 ? "#e0564a" : "#a8362f", x + 1 - (w >> 1), y + 28 + i * 2, w, 2); }
  dot(g, "#ffffffb0", x - 8, water + 3, 18, 1); dot(g, "#ffffff60", x - 4, water + 6, 11, 1);
  dot(g, "#0b1330", x - 1, y - 1, 4, 32); dot(g, "#c98b3c", x, y, 2, 30); dot(g, "#ffd27a", x - 1, y - 3, 4, 3);
  for (let q = 0; q < 20; q++) {
    const u = q / 20, h = Math.max(2, Math.round(10 * (1 - u * 0.7)));
    const X = wind === 0 ? x + 2 + Math.round(q * 0.25) : wind > 0 ? x + 2 + q : x - 1 - q;
    const Y = wind === 0 ? y + Math.round(q * 0.9) : y + Math.round(Math.sin(q * 0.5 - t * 8) * 2 * u + (10 - h) / 2);
    dot(g, "#0b1330", X, Y - 1, 1, h + 2);
    dot(g, wind > 0 ? "#ffd23f" : wind < 0 ? "#ff8a6a" : "#b9c6ea", X, Y, 1, h);
  }
}

/** 포문에서 피는 연기. */
function smoke(g: G, x: number, y: number, dir: 1 | -1, p: number, big: boolean): void {
  const n = big ? 22 : 13;
  if (p < 0.2) dot(g, "#fff3b0", x + dir * 2 - 4, y - 4, 9, 7);
  for (let i = 0; i < n; i++) {
    const a = Math.min(1, p * 1.5 + noise(i, 11) * 0.2), z = Math.round((big ? 11 : 7) * Math.sin(Math.min(1, a) * Math.PI) * (0.6 + noise(i, 12) * 0.6));
    if (z < 1) continue;
    dot(g, i % 3 ? "#e6ebf2" : "#aab4c4", x + dir * a * (14 + noise(i, 13) * (big ? 34 : 22)) - z / 2, y - a * noise(i, 14) * 20 + (noise(i, 15) - 0.5) * 8 - z / 2, z, z);
  }
}

/** 날아가는 포탄과 맞은 자리. 빗나가면 물기둥만 솟는다. */
function shot(g: G, kind: "iron" | "chain" | "grape" | "heavy", from: [number, number], to: [number, number], water: number, hit: boolean, p: number): void {
  const fly = p / 0.5;
  if (fly < 1) {
    const x = from[0] + (to[0] - from[0]) * fly, y = from[1] + (to[1] - from[1]) * fly - Math.sin(fly * Math.PI) * 26;
    if (kind === "grape") for (let i = 0; i < 9; i++) dot(g, "#14101a", x + (noise(i, 21) - 0.5) * 20, y + (noise(i, 22) - 0.5) * 16, 2, 2);
    else if (kind === "chain") {
      const a = p * 26, dx = Math.cos(a) * 7, dy = Math.sin(a) * 7;
      for (let k = -3; k <= 3; k++) dot(g, "#c8ccd8", x + (dx * k) / 3.5, y + (dy * k) / 3.5, 1, 1);
      for (const s of [-1, 1]) dot(g, "#14101a", x + dx * s - 2, y + dy * s - 2, 5, 5);
    } else { const r = kind === "heavy" ? 5 : 3; dot(g, "#14101a", x - r, y - r + 1, r * 2, r * 2 - 2); dot(g, "#14101a", x - r + 1, y - r, r * 2 - 2, r * 2); dot(g, "#7a8090", x - r + 1, y - r + 1, 2, 1); }
    return;
  }
  const a = (p - 0.5) / 0.5, tall = kind === "heavy" ? 46 : 30;
  if (kind !== "grape") for (let i = 0; i < 16; i++) { // 물기둥
    const v = (noise(i, 31) - 0.5) * 2, h = Math.sin(Math.min(1, a * 1.1) * Math.PI) * tall * (1 - Math.abs(v) * 0.7);
    dot(g, i % 3 ? "#d5f3f7" : "#ffffff", to[0] + v * 12 + (hit ? 16 : 0), water - h, 2, Math.max(1, h * 0.8));
  }
  if (hit) for (let i = 0; i < 18; i++) { // 튀는 조각
    const w = noise(i, 41) * Math.PI * 2, d = a * (10 + noise(i, 42) * 24), z = a < 0.4 ? 3 : 2;
    dot(g, a < 0.35 ? "#ffd23f" : i % 2 ? "#d9a867" : "#5a3214", to[0] + Math.cos(w) * d, to[1] + Math.sin(w) * d + a * a * 14, z, z);
  }
}

const SHOTS = ["iron", "chain", "grape", "heavy"] as const;
const shotOf = (m: Move | FoeMove): (typeof SHOTS)[number] | null => SHOTS.find((k) => k === m) ?? null;

/** 맞은 만큼을 배 위에 글로 띄운다. 같은 것이 글 상자에도 있다. */
function lost(g: G, lines: readonly string[], x: number, y: number, p: number): void {
  if (p < 0.4 || lines.length === 0) return;
  const width = 2 * Math.min(x, g.canvas.width - x) - 4; // 글 둘레의 테두리까지 그림 안에 둔다
  if (width <= 0) return;
  g.save();
  g.font = '700 16px "Apple SD Gothic Neo", "Pretendard", "Noto Sans KR", system-ui, sans-serif';
  g.textAlign = "center"; g.lineJoin = "round"; g.lineWidth = 4; g.strokeStyle = "#0b1330"; g.fillStyle = "#ffb38a";
  let Y = y - 8 * p;
  for (const line of lines) {
    g.strokeText(line, x, Y, width);
    g.fillText(line, x, Y, width);
    Y += 18;
  }
  g.restore();
}

/** 재주를 쓴 선원의 얼굴이 왼쪽에서 잠깐 튀어나온다. */
function cutIn(g: G, im: HTMLImageElement, p: number): void {
  const slide = p < 0.15 ? p / 0.15 : p > 0.75 ? Math.max(0, 1 - (p - 0.75) / 0.2) : 1, x = Math.round(-96 + 96 * slide), h = 74;
  if (slide <= 0) return;
  dot(g, "#0b1330", x - 4, 100, 100, h + 8); dot(g, "#ffd23f", x - 4, 102, 98, h + 4); dot(g, "#3f6fb0", x - 4, 104, 96, h);
  for (let i = 0; i < 7; i++) dot(g, "#6fa8d8", x + ((i * 17 + Math.round(p * 160)) % 92), 108 + i * 10, 14, 2);
  g.drawImage(im, 0, 0, im.width, Math.min(im.height, h), x + Math.round((92 - im.width) / 2), 104, im.width, Math.min(im.height, h));
}
/** 포탄 말고 다른 재주의 모습. x와 base는 우리 배, to는 상대 배의 가운데. */
function trick(g: G, m: Move, x: number, base: number, to: [number, number], p: number): void {
  for (let i = 0; i < 22; i++) {
    const n = noise(i, 71), k = noise(i, 72), a = Math.min(1, Math.max(0, p * 1.5 - n * 0.4));
    if (a <= 0 || a >= 1) continue;
    if (m === "soup") { const z = 3 + Math.round(a * 6); g.save(); g.globalAlpha = 0.9 * (1 - a); dot(g, i % 3 ? "#ffffff" : "#ffd9a0", x - 24 + k * 56 + Math.sin(a * 6 + i) * 4, base - 24 - a * 62, z, z); g.restore(); }
    if (m === "stitch") { const X = x - 54 + k * 104, Y = base - 6 - noise(i, 73) * 30, z = a < 0.5 ? 3 : 2; dot(g, "#fff3b0", X - z, Y, z * 2 + 1, 1); dot(g, "#fff3b0", X, Y - z, 1, z * 2 + 1); dot(g, "#ffd23f", X, Y); }
    if (m === "tack") dot(g, i % 2 ? "#ffffff" : "#bfe6ff", x - 110 + a * 200, base - 24 - k * 100, 16 + n * 18, 1);
    if (m === "slip") { const z = Math.round(Math.sin(a * Math.PI) * 26); g.save(); g.globalAlpha = 0.85; dot(g, i % 2 ? "#dfe6f0" : "#b9c4d6", x - 76 + k * 146 - z / 2, base - 8 - noise(i, 73) * 78 - z / 2, z, z); g.restore(); }
    if (m === "bribe" || m === "haul") { // 날아가는 금화, 배 위에서 반짝이는 금화
      const far = m === "bribe", X = far ? x + 20 + (to[0] - x - 20) * a : x - 36 + k * 78, Y = far ? base - 40 + (to[1] - base + 40) * a - Math.sin(a * Math.PI) * (30 + k * 36) : base - 34 - Math.sin(a * Math.PI) * (26 + n * 44);
      dot(g, "#6b3c1a", X - 1, Y - 1, 6, 6); dot(g, "#ffd23f", X, Y, 4, 4); dot(g, "#fff6d0", X, Y, 2, 1);
    }
  }
}

/** 전투 한 장. low는 글 상자와 형편 칸에 덮이는 아래쪽 높이다. p는 방금 한 수가 벌어진 만큼(0~1)이고, 다 벌어졌거나 멈춘 그림이면 blow가 null이다. */
export function drawFight(g: G, art: Art, s: FightArt, ms: number, air: Wind, blow: Blow | null, p: number, low: number): void {
  const W = g.canvas.width, H = g.canvas.height, t = ms / 1000, hz = drawFightSea(g, art, t, air, s.region, s.light, low), drop = Math.min(40, (H - hz) * 0.46);
  const at = NEARNESS[s.range], was = NEARNESS[blow?.from ?? s.range], k = blow === null ? 1 : Math.min(1, p * 1.6);
  const foeX = W * (was.x + (at.x - was.x) * k), foeBase = Math.round(hz + drop * at.base), myBase = Math.round(hz + drop);
  const lunge = blow?.mine === "board" ? Math.sin(p * Math.PI) * 22 : 0, rush = blow?.theirs === "board" ? Math.sin(p * Math.PI) * 22 : 0;
  const myX = W * 0.3 + lunge, foe = foeArt(art, s.foe);
  if (s.end === null) drawFlag(g, Math.round(W * 0.56), Math.round(hz + drop * 0.18), s.wind, t);
  let foeTop = foeBase - 60;
  if (foe !== null) {
    const im = sized(foe, at.size), scale = im === foe ? at.size : 1;
    const height = Math.round(im.height * scale), sink = s.end === "win" ? Math.round(height * 0.3) : 0;
    foeTop = foeBase - height + sink;
    const swing = s.end === "win" ? 0.5 : 1.5;
    if (scale === 1) float(g, im, foeX - rush, foeBase, t, 3 + sink, swing);
    else {
      g.save();
      g.translate(foeX - rush, foeBase);
      g.scale(scale, scale);
      float(g, im, 0, 0, t, (3 + sink) / scale, swing / scale);
      g.restore();
    }
    if (s.foeHull <= 3 || s.end === "win") for (let i = 0; i < 16; i++) { // 많이 상한 배에서 나는 연기
      const a = (t * 0.3 + i / 16) % 1, z = 2 + Math.round(a * 6);
      g.save(); g.globalAlpha = 0.6 * (1 - a); dot(g, i % 2 ? "#4a4650" : "#8a8894", foeX + Math.sin(i * 2 + t) * (3 + a * 8) + a * 12, foeBase - 24 * at.size - a * 60, z, z); g.restore();
    }
  }
  const mine = shipOf(art, s.ship);
  if (mine !== null) drawShip(g, mine, s.ship, myX, t, air.gone, myBase, air.now);
  else drawRawShip(g, art, s.ship, myX, myBase); // 합성이 실패해도 우리 배는 원본 그림으로 보인다
  if (blow === null) return;
  const gun: [number, number] = [myX + 34, myBase - 26], port: [number, number] = [foeX - 26 * at.size, foeBase - 20 * at.size];
  const aim = (kind: string, top: number, base: number): number => (kind === "chain" ? top + (base - top) * 0.35 : base - (base - top) * 0.22); // 사슬은 돛으로 간다
  // 금화에 정신이 팔린 상대는 쏘지 않는다
  const ours = blow.mine === "aim" ? "heavy" : shotOf(blow.mine), theirs = blow.mine === "bribe" ? null : shotOf(blow.theirs), any = (h: Side): boolean => h.hull + h.sail + h.crew > 0;
  if (ours !== null) { smoke(g, ...gun, 1, p, false); shot(g, ours, gun, [foeX, aim(ours, foeTop, foeBase)], foeBase + 2, any(blow.hits.them), p); }
  if (blow.mine === "salvo") for (const [i, kind] of (["iron", "chain", "grape"] as const).entries()) { // 세 발을 조금씩 어긋나게
    const q = Math.min(1, Math.max(0, p * 1.25 - i * 0.12)), from: [number, number] = [gun[0] - i * 16, gun[1]];
    if (q > 0 && q < 1) { smoke(g, ...from, 1, q, false); shot(g, kind, from, [foeX + (i - 1) * 8, aim(kind, foeTop, foeBase)], foeBase + 2, any(blow.hits.them), q); }
  }
  trick(g, blow.mine, myX, myBase, [foeX, foeBase - 24], p);
  if (theirs !== null) { smoke(g, ...port, -1, p, theirs === "heavy"); shot(g, theirs, port, [myX + 6, aim(theirs, myBase - 120, myBase)], myBase + 4, any(blow.hits.me), p); }
  lost(g, blow.losses.them, Math.min(W - 40, foeX), Math.max(70, foeTop + 24), p);
  const face = blow.crew === undefined ? null : art(`face-${blow.crew}`);
  if (face !== null) cutIn(g, face, p);
  lost(g, blow.losses.me, Math.max(face === null ? 40 : 134, myX), Math.max(74, myBase - 84), p); // 얼굴이 숫자를 가리지 않게 옆으로 비킨다
}
