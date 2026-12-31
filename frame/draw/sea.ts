import { foeArt } from "./foe";
import { liveScene } from "./live";
import type { Light } from "./light";
import type { Bond } from "../../shared/game/bond";
import type { Region } from "../../shared/schema";
import { drawPort } from "./port";
import { drawable, frameOf, rigged, shipOf, type Ship, type ShipLook } from "./ship";
import { dolphin, dot, gull, noise } from "./life";

/** 바다와 배를 그리는 순수한 그리기 함수들. 좌표는 가상 픽셀(너비 270~360)이다. */
export type Art = (name: string) => HTMLImageElement | null;
export type SeaState = {
  /** 간 만큼(0~1). 도착에 가까우면 항구가 다가온다. */
  share: number;
  /** 일바람이 부나. 멈추면 물결과 돛이 잔잔하다. */
  blowing: boolean;
  /** 하늘의 때. 항해마다 돌아간다. */
  light: Light;
  /** 가는 바다. 해역마다 하늘과 물빛이 다르고, 안개 해역에는 안개가 흐른다. */
  region: Region;
  /** 화면에 보일 사건의 종류와 id. */
  event: { id: string; kind: string } | null;
  /** 찾은 발견물의 그림 이름. 있으면 바다 대신 그 장면이다. */
  scene: string | null;
  /** 내 배의 모습. */
  ship: ShipLook;
  /** 닿은 항구와 친한 정도. */
  bond: Bond;
  /** 닿는 항구에 투자한 단계. */
  step: number;
};
/** 바람의 세기(0~1)와 그 바람으로 간 만큼(초). 바람이 바뀌어도 물결이 건너뛰지 않게 화면이 쌓아 둔다. */
export type Wind = { now: number; gone: number; at: number };
export const newWind = (): Wind => ({ now: 0.12, gone: 0, at: 0 });
/** 한 장만큼 바람을 옮긴다. 일이 시작되고 멈추면 두어 초에 걸쳐 바뀐다. */
export function blow(w: Wind, blowing: boolean, ms: number, still = false): void {
  if (w.at === 0 || still) w.now = blowing ? 1 : 0.06; // 처음 볼 때는 이미 불던 바람이다. 멈춘 그림에서는 바로 바뀐다
  const dt = w.at === 0 ? 0 : Math.min(0.25, Math.max(0, (ms - w.at) / 1000));
  w.at = ms;
  w.now += ((blowing ? 1 : 0.06) - w.now) * Math.min(1, dt * 1.4);
  w.gone += w.now * dt;
}
type G = CanvasRenderingContext2D;

const DAY = { top: "#8bbcff", high: "#eef4ff", low: "#c3dbff", water: ["#2f9fcf", "#2688be", "#1f70a8", "#1a5a90"], near: "#d5f3f7", hi: "#a5e4f0", mid: "#4ab4dc" };
const DUSK = { top: "#4b0f8c", high: "#b04aa0", low: "#7a2a98", water: ["#3a3f9c", "#2c3388", "#222872", "#191d5a"], near: "#ffb27a", hi: "#a08fe0", mid: "#5a5cc4" };
const NIGHT: typeof DAY = { top: "#02082d", high: "#33548f", low: "#1a2f66", water: ["#2a4c98", "#203c80", "#182e6a", "#112252"], near: "#cfe4ff", hi: "#8fb4ec", mid: "#3c62b4" };
const STORM = { top: "#0b1434", high: "#34456e", low: "#1c2a50", water: ["#2a4a78", "#223d68", "#1a3058", "#122346"], near: "#e8d9a0", hi: "#7f9cc8", mid: "#3f6295" };
const MIST = { top: "#3b468f", high: "#8f9ad0", low: "#5f6cb4", water: ["#2c3a92", "#22307e", "#1a2668", "#121b52"], near: "#c3cbf2", hi: "#8b98dc", mid: "#4656b0" };
const FOGDAY: typeof DAY = { top: "#cbdecc", high: "#e6f0df", low: "#b4d0bd", water: ["#4a9a94", "#36827f", "#266a6b", "#1a5157"], near: "#eef7e8", hi: "#a9d8cb", mid: "#64b0a8" };
const FOGNIGHT: typeof DAY = { top: "#212253", high: "#4a4a90", low: "#343572", water: ["#30347c", "#272b6a", "#1d2156", "#141843"], near: "#b9c8f0", hi: "#7c86cf", mid: "#4a51a4" };
const FARDAY: typeof DAY = { top: "#b2f5b3", high: "#fff6cf", low: "#dcf6ae", water: ["#35b79c", "#1f9c8b", "#147f7c", "#0d626a"], near: "#fff3c4", hi: "#b9f0cf", mid: "#5fd0b0" };
const FARNIGHT: typeof DAY = { top: "#010116", high: "#2a5a8c", low: "#152a5a", water: ["#16508a", "#113f76", "#0c2f60", "#082148"], near: "#ffd9a0", hi: "#7fc4e6", mid: "#2f7ab0" };
const OFFDAY: typeof DAY = { top: "#c2b4fc", high: "#ffe6e6", low: "#e6c8f4", water: ["#7c86ea", "#6871dc", "#545cc6", "#4349a8"], near: "#fff0f4", hi: "#c6ccff", mid: "#99a2f6" };
const OFFNIGHT: typeof DAY = { top: "#131150", high: "#5a3a9c", low: "#3a2484", water: ["#3a2490", "#2e1a7c", "#221266", "#180c50"], near: "#ffc6da", hi: "#b48ce6", mid: "#6a48b8" };
/** 해역과 때마다 하늘 그림과 물빛. 노을은 가까운 바다에만 있다. */
const AIR: Record<Region, Record<Light, [string, typeof DAY]>> = {
  near: { day: ["sky-day", DAY], dusk: ["sky-dusk", DUSK], night: ["sky-night", NIGHT] },
  fog: { day: ["sky-mist", FOGDAY], dusk: ["sky-mistnight", FOGNIGHT], night: ["sky-mistnight", FOGNIGHT] },
  far: { day: ["sky-far", FARDAY], dusk: ["sky-farnight", FARNIGHT], night: ["sky-farnight", FARNIGHT] },
  off: { day: ["sky-off", OFFDAY], dusk: ["sky-offnight", OFFNIGHT], night: ["sky-offnight", OFFNIGHT] },
};
export const skyOf = (region: Region, light: Light): string => AIR[region][light][0];
/** 별이 박힌 하늘. 그림보다 높은 자리에는 같은 촘촘함으로 별을 그려 잇는다. 수는 별 하나가 차지하는 넓이다. */
const STARS: Partial<Record<string, number>> = { "sky-night": 1_500, "sky-farnight": 190, "sky-offnight": 900 };
/** 그림에 해나 달이 있는 하늘. 흘려 보내면 이어 붙인 그림의 달까지 둘이 보이므로 세워 둔다. 안개와 물만 흐른다. */
const STILL = ["sky-mist", "sky-mistnight"];
/** 은하수가 위로 갈수록 옅어지는 정도. */
const FADE = 80;
const SKY = { w: 360, h: 255 };

/** 장면 그림으로 그림판을 채운다. 그림보다 큰 화면에서만 키운다. anchor는 위아래로 어디를 보일지(0~1). */
export function drawScene(g: G, im: HTMLImageElement | HTMLCanvasElement, W: number, H: number, anchor = 0.55): void {
  const k = Math.max(1, W / im.width, H / im.height), w = Math.round(im.width * k), h = Math.round(im.height * k);
  g.drawImage(im, Math.round((W - w) / 2), Math.round((H - h) * anchor), w, h);
}

function drawSky(g: G, art: Art, name: string, t: number, gone: number, W: number, hz: number, { top, high, low }: { top: string; high: string; low: string }): void {
  const im = art(name), stars = STARS[name];
  g.fillStyle = top;
  g.fillRect(0, 0, W, hz);
  if (im === null) return;
  // 세로로 긴 화면의 높은 하늘: 작은 구름이 천천히 지난다.
  if (stars === undefined) for (let i = 0; i < Math.floor((hz - SKY.h) / 26); i++) {
    const w = 34 + noise(i, 31) * 60, x = ((noise(i, 32) * (W + 140) - t * (1 + noise(i, 33) * 2) - gone * 9) % (W + 140) + W + 140) % (W + 140) - 110, y = 46 + i * 26 + noise(i, 34) * 10;
    for (const [c, dx, dy, k] of [[low, 0, 5, 1], [high, 5, 0, 0.72], [high, 12, -4, 0.36]] as const) { g.fillStyle = c; g.fillRect(Math.round(x + dx), Math.round(y + dy), Math.round(w * k), 5); }
  }
  const o = STILL.includes(name) ? 0 : Math.floor(t * 1.2 + gone * 6) % (SKY.w * 2);
  // 뒤집은 것과 번갈아 이어 붙여 이음매를 없앤다.
  for (const [x, flip] of [[-o, false], [SKY.w - o, true], [SKY.w * 2 - o, false]] as const) {
    if (x >= W || x + SKY.w <= 0) continue;
    g.save();
    g.translate(flip ? x + SKY.w : x, hz - SKY.h);
    g.scale(flip ? -1 : 1, 1);
    // 그림보다 높은 하늘: 맨 윗줄을 늘인다. 별이 박힌 하늘은 줄무늬가 되므로 바탕색 위에 별을 그린다.
    if (hz > SKY.h && stars === undefined) g.drawImage(im, 0, 0, SKY.w, 1, 0, SKY.h - hz, SKY.w, hz - SKY.h);
    g.drawImage(im, 0, 0);
    g.restore();
  }
  const high0 = hz - SKY.h + (name === "sky-farnight" ? FADE : 0);
  if (stars !== undefined && high0 > 0) for (let i = 0, n = Math.round((SKY.w * 2 * high0) / stars); i < n; i++) {
    const x = Math.floor((noise(i, 51) * SKY.w * 2 - o + SKY.w * 2) % (SKY.w * 2)), y = Math.floor(noise(i, 52) * high0);
    if (x >= W) continue;
    dot(g, STAR[i % STAR.length], x, y, 1, 1);
    if (i % 23 === 0) { dot(g, STAR[0], x - 1, y, 3, 1); dot(g, STAR[0], x, y - 1, 1, 3); }
  }
}
const STAR = ["#ffffff", "#c9d6f4", "#8fa3d8", "#ffe9b8", "#6f83c4"];

function drawWater(g: G, t: number, gone: number, W: number, H: number, hz: number, pal: typeof DAY, wind: number): void {
  const n = H - hz;
  for (let band = 0; band < 4; band++) {
    const top = Math.ceil((n * band) / 4), end = Math.ceil((n * (band + 1)) / 4);
    g.fillStyle = pal.water[band];
    // 전투에서 글 상자의 높이를 환산하면 수평선이 픽셀 사이에 걸리기도 한다. 이때는 줄마다 겹치는 색을 보존한다.
    if (Number.isInteger(hz)) g.fillRect(0, hz + top, W, end - top);
    else for (let y = top; y < end; y++) g.fillRect(0, hz + y, W, 1);
  }
  for (let y = 0; y < n; y += 2) {
    const f = y / n, speed = 5 + f * f * 60, N = Math.round(14 - f * 6);
    for (let i = 0; i < N; i++) {
      const r = noise(i, y), r2 = (r * 97) % 1;
      if (Math.sin(t * 1.4 + r * 30) < -0.1) continue;
      const span = W + 30, x = ((((r * W * 1.3 - gone * speed - t * 1.5) % span) + span) % span) - 15;
      g.fillStyle = y < 5 ? pal.near : r2 > 0.8 ? pal.hi : pal.mid;
      g.fillRect(Math.round(x), hz + y, Math.round((3 + f * 12) * (0.6 + r2)), 1);
    }
  }
  // 물마루. 가까울수록 크고 빠르게 지나가 배가 나아가는 느낌을 준다. 바람이 멎으면 가라앉는다.
  for (let i = 0; i < 20; i++) {
    const f = 0.1 + 0.9 * ((i + noise(i, 61)) / 20), span = W + 120, speed = 5 + f * f * 60;
    const x = ((((noise(i, 62) * span - gone * speed) % span) + span) % span) - 80, y = hz + f * n + Math.sin(t * 1.6 + i) * 1.5, w = 18 + f * 58, h = (2 + f * 10) * wind * (0.7 + 0.3 * Math.sin(t * 1.3 + i * 2));
    if (h < 1 || x + w < -1 || x > W) continue;
    // 높이와 물마루의 색·두께가 같은 이웃 칸은 한 번에 칠한다.
    const body = pal.water[Math.min(3, Math.floor(f * 4) + 1)], end = Math.ceil(w);
    let start = 0, up = 0, rim = pal.near, thick = 1;
    for (let k = 0; k <= end; k++) {
      const u = k / w, next = k === end ? 0 : Math.round(Math.sin(u * Math.PI) ** 1.4 * h);
      const color = u < 0.45 ? pal.near : pal.hi, depth = u > 0.12 && u < 0.4 && f > 0.35 ? 2 : 1;
      if (next === up && color === rim && depth === thick) continue;
      if (up > 0) {
        dot(g, body, x + start, y - up + 1, k - start, up);
        dot(g, rim, x + start, y - up, k - start, thick);
      }
      start = k; up = next; rim = color; thick = depth;
    }
  }
}

/** 물에 떠 있는 내 배. x는 선체의 가운데, base는 물에 닿는 줄이다. 항구에서는 확대 배율을 받고 물보라는 그리지 않는다. */
export function drawShip(g: G, ship: Ship, look: ShipLook, x: number, t: number, gone: number, base: number, wind: number, berthScale?: number): void {
  const still = berthScale !== undefined;
  const im = rigged(ship, look, t, wind), f = ship.frame, long = f.right - f.left, sway = 0.3 + wind * 0.7;
  const bob = Math.round((Math.sin(t * 1.7) * 2.6 + Math.sin(t * 2.9 + 1) * 1.2) * sway);
  const y = base + 2 - f.keel + bob, X = Math.round(x - (f.left + f.right) / 2), side0 = X + f.left;
  g.save();
  g.globalAlpha = 0.3; // 물에 비친 배
  for (let r = 0; r < f.keel * 0.42; r++) {
    const o = Math.round(Math.sin(t * 3 + r * 0.55) * (1 + r * 0.05));
    g.drawImage(im, 0, f.keel - 1 - Math.min(f.keel - 1, r * 2), im.width, 1, X + o, base + r, im.width, 1);
  }
  g.restore();
  // 뒤로 길게 퍼지는 물자국
  if (!still) for (let i = 0; i < 46; i++) {
    const p = (noise(i, 71) + gone * 0.42) % 1, side = i % 2 ? 1 : 0;
    if (noise(i, 72) > wind) continue;
    dot(g, i % 3 ? "#a5dcf0" : "#f4fbff", side0 + long * 0.06 - p * (side0 + long * 0.2), base + side * (2 + p * 13) + noise(i, 73) * 3, Math.max(2, Math.round((1 - p) * 9)), 1);
  }
  const tilt = (Math.sin(t * 1.7 + 1.1) * 2.6 + 0.8) * sway;
  // 같은 만큼 기울어진 줄을 묶는다. 항구에서 소수 배율로 확대할 때는 원래의 칸 경계를 지킨다.
  const batch = !still || Number.isInteger(berthScale);
  let start = 0, offset = Math.round(tilt);
  for (let q = 1; q <= im.width; q++) {
    const next = Math.round((0.5 - q / im.width) * 2 * tilt);
    if (batch && next === offset && q < im.width) continue;
    const h = f.keel - Math.max(0, Math.round(bob + offset + 1));
    g.drawImage(im, start, 0, q - start, h, X + start, y + offset, q - start, h);
    start = q;
    offset = next;
  }
  const foam = Math.round(6 + wind * 18);
  for (let i = 0; i < foam; i++) {
    const p = ((i / foam - gone * 0.3) % 1 + 1) % 1;
    g.fillStyle = i % 3 ? "#a5dcf0" : "#f4fbff";
    g.fillRect(Math.round(side0 + long * p), base - 1 + Math.round(Math.sin(t * 4 + i) * 1.2), 2 + (i % 4), 1);
  }
  if (still) return;
  // 뱃머리가 내려앉을 때 크게 튀는 물보라
  const dip = 0.55 + 0.45 * Math.sin(t * 1.7 + 2.6);
  for (let i = 0; i < 26; i++) {
    if (noise(i, 81) > wind) continue;
    const p = (noise(i, 82) + t * 1.15) % 1, v = noise(i, 83);
    dot(g, i % 3 ? "#d5f3f7" : "#ffffff", side0 + long * 0.93 + (v - 0.25) * 26 * p, base - Math.sin(p * Math.PI) * (5 + v * 15) * dip, p < 0.6 ? 2 : 1, p < 0.6 ? 2 : 1);
  }
}

/** 합성 실패로 맞춘 배를 못 구했을 때 원본 그림을 그대로 그린다. 돛 겹과 선체 겹 두 장으로, x는 선체의 가운데, base는 물에 닿는 줄이다. */
export function drawRawShip(g: G, art: Art, want: ShipLook, x: number, base: number): void {
  const look = drawable(art, want), f = frameOf(look);
  const cloth = art(`${f.name}-${look.sail}`), body = art(`${f.name}-${look.hold}`);
  if (cloth === null && body === null) return;
  const X = Math.round(x - (f.left + f.right) / 2), y = Math.round(base - f.keel);
  if (cloth !== null) g.drawImage(cloth, X, y);
  if (body !== null) g.drawImage(body, X, y);
}

/** 멀리 지나가는 섬. 뱃길의 절반쯤마다 하나씩, 배보다 훨씬 느리게 흐른다. */
function passing(g: G, W: number, hz: number, gone: number, light: Light, t: number): void {
  for (let i = 0; i < 3; i++) {
    const span = W * 2.1, x = ((((i * span) / 3 + noise(i, 91) * 60 - gone * 7) % span) + span) % span - 90;
    island(g, x, hz + 1, 0.12 + noise(i, 92) * 0.3, light, false, t);
  }
}

/** 가까운 바다의 초승달. 하늘 그림은 옆으로 이어 붙으므로, 둘로 보이지 않게 달만 따로 그린다. */
const moonAt = (W: number, hz: number): [number, number] => [Math.round(W * 0.17), Math.round(Math.max(66, Math.min(hz * 0.36, 118)))]; // 위쪽 막대(46px)에 걸리지 않게
function drawMoon(g: G, W: number, hz: number, t: number): void {
  const [cx, cy] = moonAt(W, hz), r = 13;
  g.save();
  for (const [R, a] of [[38, 0.05], [29, 0.07], [21, 0.1]] as const) { g.globalAlpha = a + 0.012 * Math.sin(t * 0.8); for (let y = -R; y <= R; y++) { const w = Math.round(Math.sqrt(R * R - y * y)); dot(g, "#9fc0ff", cx - w, cy + y, w * 2 + 1, 1); } }
  g.restore();
  for (let y = -r; y <= r; y++) {
    const w = Math.round(Math.sqrt(r * r - y * y)), k = 11, dx = 6, dy = y + 3, cut = Math.abs(dy) <= k ? Math.round(dx - Math.sqrt(k * k - dy * dy)) : w + 1; // 오른쪽 위를 베어 낸 원
    dot(g, "#16245a", cx - w, cy + y, w * 2 + 1, 1);
    const lit = Math.min(w, cut - 1) + w + 1;
    if (lit > 0) { dot(g, "#fff3c9", cx - w, cy + y, lit, 1); if (lit > 3) dot(g, "#ffe08a", cx - w + lit - 2, cy + y, 2, 1); }
  }
}
/** 물에 비친 달빛. 달 아래로 길게 깔려 흔들린다. */
function drawMoonlight(g: G, W: number, H: number, hz: number, t: number): void {
  const [cx] = moonAt(W, hz);
  g.save();
  for (let y = 2; y < (H - hz) * 0.72; y += 3) {
    const f = y / (H - hz), glow = Math.sin(t * 2.1 + y * 1.7);
    if (glow < -0.45) continue; // 조각조각 끊겨 반짝인다
    const w = 4 + f * 20 + glow * 4;
    g.globalAlpha = 0.95 - f * 0.75;
    dot(g, f < 0.3 ? "#ffe9ae" : "#d9dcf4", cx - w / 2 + Math.sin(t * 1.3 + y * 0.9) * (1 + f * 10), hz + y, Math.round(w), 1);
  }
  g.restore();
}

/** 갈매기 떼와 돌고래, 바람결. 가끔 나왔다 사라진다. */
function visitors(g: G, W: number, hz: number, t: number, wind: number): void {
  const flock = (t + 8) % 26;
  if (flock < 15) for (let i = 0; i < 4; i++) gull(g, -30 + (flock / 15) * (W + 110) - i * 15 - (i % 2) * 6, hz - 96 + (i % 3) * 12 + Math.sin(t * 1.1 + i) * 5, t + i * 0.37);
  const jump = (t + 6) % 17;
  for (const [late, dx] of [[0, 0], [0.45, -26]] as const) { const p = (jump - late) / 1.5; if (p > 0 && p < 1) dolphin(g, W * 0.62 + dx, hz + 74 + dx * 0.4, p); }
  g.save();
  for (let i = 0; i < 6; i++) { // 뒤에서 불어 가는 바람결
    const p = (t * 0.42 + noise(i, 95)) % 1, x = p * (W + 120) - 80, y = hz - 30 - noise(i, 96) * 130;
    g.globalAlpha = Math.sin(p * Math.PI) * 0.6 * Math.max(0, wind - 0.2);
    for (let k = 0; k < 44; k += 2) dot(g, "#ffffff", x + k, y + Math.sin(k * 0.09 + i) * 2.5, 2, 1);
  }
  g.restore();
}

/** 물에 떠 있는 그림 하나. sink줄은 물에 잠기고 아래에 옅게 비친다. */
export function float(g: G, im: HTMLImageElement | HTMLCanvasElement, x: number, base: number, t: number, sink: number, swing = 1.5): void {
  const bob = Math.round(Math.sin(t * 1.7 + 1) * swing), X = Math.round(x - im.width / 2), h = im.height - sink - bob;
  g.save();
  g.globalAlpha = 0.25;
  for (let r = 0; r < Math.min(16, h / 2); r++) g.drawImage(im, 0, h - 1 - r * 2, im.width, 1, X + Math.round(Math.sin(t * 3 + r * 0.6) * 1.4), base + r, im.width, 1);
  g.restore();
  g.drawImage(im, 0, 0, im.width, h, X, base - h, im.width, h);
  for (let i = 0; i < 7; i++) dot(g, i % 2 ? "#a5dcf0" : "#f4fbff", X + im.width * (0.08 + i * 0.13), base - 1 + Math.round(Math.sin(t * 3 + i)), 4 + (i % 3) * 2);
}

const SPRITE: Record<string, string> = {
  "h-bell": "ev-bell", "d-barrel": "ev-barrel", "d-raft": "ev-raft", "d-net": "ev-net", "d-letter": "ev-letter", "d-crate": "ev-crate",
  "s-trader": "ev-trader", "s-ferry": "ev-ferry", "s-race": "ev-race", "s-peddler": "ev-peddler", "s-choir": "ev-choir",
  "d-keg": "ev-keg", "d-chest": "ev-chest", "d-seal": "ev-seal", "d-bottles": "ev-bottles", "s-dice": "ev-dice", "s-leak": "ev-leak", "s-toll": "ev-toll", "s-wedding": "ev-wedding",
  "f-lantern": "ev-lantern", "f-bird": "ev-bird", "f-mirror": "ev-mirror", "f-jelly": "ev-jelly", "f-supper": "ev-supper", "f-ghostnet": "ev-net",
  "x-flock": "ev-flock", "x-mapraft": "ev-mapraft", "x-buoy": "ev-buoy", "x-crates": "ev-crates", "x-egg": "ev-egg", "x-fire": "ev-fire", "x-bottles": "ev-bottles",
  "o-paperboats": "ev-paperboats", "o-window": "ev-window", "o-clockbox": "ev-clockbox", "o-ladder": "ev-ladder", "o-mapmaker": "ev-mapmaker", "o-lampboat": "ev-lampboat",
  "x-market": "ev-market", "x-sick": "ev-sick", "x-patrol": "ev-patrol", "x-shell": "foe-shell", "x-twin": "foe-twin",
  "f-smuggler": "foe-smuggler", "f-raider": "foe-raider", "f-gunner": "foe-gunner", "f-ghost": "foe-ghost", "f-red": "foe-red",
  "f-redwave": "foe-red", "f-redstew": "foe-red", "f-redrace": "foe-red", // 붉은 돛과 우호일 때
  "w-redfox": "foe-red", "w-redhook": "foe-red", "w-reddrum": "foe-red", "last-fleet": "foe-redflag",
};

const ISLE: Record<Light, [string, string]> = { day: ["#5f8fae", "#9cc3cf"], dusk: ["#3a1f5e", "#6a3a7e"], night: ["#131c47", "#47649f"] };
/** 수평선에 뜬 섬의 그림자. size가 커질수록 다가온다. lit이면 불빛이 있다(항구). */
function island(g: G, cx: number, hz: number, size: number, light: Light, lit: boolean, t: number): void {
  const w = Math.round(26 + size * 120), h = 9 + size * 62, [body, rim] = ISLE[light];
  if (cx + w / 2 < -1 || cx - w / 2 > g.canvas.width) return;
  for (let i = -w / 2; i < w / 2; i++) {
    const u = i / (w / 2), hill = Math.max(0, 1 - u * u) ** 0.8, y = Math.round(h * hill * (0.62 + 0.26 * Math.sin(u * 4 + 1) + 0.12 * Math.sin(u * 13)));
    if (y < 1) continue;
    dot(g, body, cx + i, hz - y, 1, y);
    dot(g, rim, cx + i, hz - y, 1, Math.max(1, Math.round(y * 0.16)));
  }
  if (lit) for (let i = 0; i < 4 + size * 14; i++) if (Math.sin(t * 2 + i * 5) > -0.8) dot(g, "#ffd97a", cx + (noise(i, 21) - 0.5) * w * 0.7, hz - 2 - noise(i, 22) * h * 0.42, size > 0.5 ? 2 : 1, size > 0.5 ? 2 : 1);
}

/** 사건의 낌새. 표류물과 배는 그림으로, 날씨와 빛은 점으로 그린다. */
function drawEvent(g: G, art: Art, e: { id: string; kind: string }, t: number, W: number, H: number, hz: number, light: Light): void {
  const dark = light !== "day";
  const far = Math.round(W * 0.86);
  const im = SPRITE[e.id] === undefined ? null : e.id.startsWith("w-") ? foeArt(art, e.id.slice(2)) : art(SPRITE[e.id]);
  if (im !== null) {
    if (e.id === "x-flock") for (const [dx, dy] of [[0, 0], [-62, 26], [-40, -30]] as const) g.drawImage(im, Math.round(W * 0.66 + dx + ((t * 3) % 12)), Math.round(hz - 92 + dy + Math.sin(t * 1.3 + dx) * 4)); // 하늘을 나는 떼
    else if (e.id === "f-jelly") for (const [dx, dy, n] of [[-0.16, 34, 0], [0.09, 42, 2], [-0.04, 58, 4], [0.05, 74, 6]] as const) float(g, im, W * (0.84 + dx), hz + dy, t + n, 7, 3);
    else if (e.id === "o-paperboats") for (const [dx, dy, n] of [[0.06, 26, 0], [-0.13, 42, 2], [0.08, 62, 4]] as const) float(g, im, W * (0.82 + dx) + Math.sin(t * 0.3 + n) * 6, hz + dy, t + n, 2, 2); // 줄지어 가는 종이배
    else if (e.id === "o-ladder") { const x = Math.round(W * 0.82 - im.width / 2 + Math.sin(t * 0.7) * 3); g.drawImage(im, x, hz + 34 - im.height); for (let i = 0; i < 6; i++) dot(g, i % 2 ? "#ffffff" : "#c6ccff", x + im.width / 2 - 9 + i * 3, hz + 33 + Math.round(Math.sin(t * 3 + i)), 4, 1); } // 구름에서 물까지 내려온다
    else if (e.kind === "ship") float(g, im, W - im.width * 0.49, hz + 20, t, 5, 1.2);
    else float(g, im, W * 0.84, hz + 52, t, e.id === "d-raft" || e.id === "x-mapraft" ? 2 : 7, 2);
    if (e.id === "x-bottles") for (let i = 0; i < 40; i++) { const p = (i / 40 + t * 0.5) % 1, r = 2 + p * 13; dot(g, i % 3 ? "#e6fff4" : "#ffffff", W * 0.84 + Math.cos(p * 16 + t) * r, hz + 24 - p * 34, 2, 1); } // 병에서 새는 회오리
    return;
  }
  switch (e.id) {
    case "h-smoke":
      island(g, far, hz, 0.14, light, false, t);
      for (let i = 0; i < 40; i++) { const a = (t * 0.2 + i / 40) % 1, z = 2 + Math.round(Math.sin(a * Math.PI) * 6); dot(g, i % 2 ? "#dfe4ef" : "#7f8ab0", far - 3 + Math.sin(i * 3 + t) * (1 + a * 6) + a * 10, hz - 12 - a * 74, z, z); }
      return;
    case "h-gulls":
      for (let i = 0; i < 11; i++) {
        const a = t * 0.8 + i * 0.57, x = far - 22 + Math.cos(a) * 34, y = hz - 52 + Math.sin(a) * 16 - (i % 3) * 9, f = Math.sin(t * 9 + i) > 0 ? 2 : -1;
        for (const [c, o] of [["#33406b", 1], ["#ffffff", 0]] as const) { dot(g, c, x - 1, y + o, 3, 2); dot(g, c, x - 5, y - f + o, 4, 2); dot(g, c, x + 2, y - f + o, 4, 2); }
      }
      return;
    case "h-glint": case "h-light": case "h-map": {
      island(g, far, hz, 0.12, light, false, t);
      if (e.id === "h-map") return;
      const z = Math.max(0, Math.round((0.55 + 0.45 * Math.sin(t * (e.id === "h-light" ? 5 : 2.4))) * 12)), y = hz - 9;
      for (let k = -z; k <= z; k++) { const w = Math.abs(k) < z * 0.4 ? 3 : 1; dot(g, "#ffffff", far + k, y - (w >> 1), 1, w); dot(g, "#ffffff", far - (w >> 1), y + k, w, 1); }
      for (let k = -(z >> 1); k <= z >> 1; k++) { dot(g, "#f0803c", far + k, y + k); dot(g, "#f0803c", far + k, y - k); }
      return;
    }
    case "h-current":
      for (let i = 0; i < 70; i++) { const p = (i / 70 + t * 0.12) % 1, lane = i % 3; dot(g, lane === 1 ? "#ffffff" : "#a9eef2", W * (0.5 + p * 0.5), hz + 62 - p * 56 + lane * 4 + Math.sin(p * 14) * 5, 4 + (i % 4) * 2); }
      return;
    case "h-shadow": {
      const cx = W * 0.8 + Math.sin(t * 0.5) * 16, cy = hz + 60;
      g.save(); g.globalAlpha = 0.5;
      for (let i = -46; i <= 46; i++) { const h = Math.round(Math.sqrt(1 - (i / 47) ** 2) * 11); dot(g, "#071a38", cx + i, cy - h, 1, h * 2); }
      for (let i = 0; i < 18; i++) { const h = Math.round(3 + i * 0.7); dot(g, "#071a38", cx + 44 + i, cy - h + Math.sin(t * 2) * 3, 1, h * 2); }
      g.restore();
      return;
    }
    case "f-whistle": case "f-echo": // 소리가 동그랗게 번진다
      for (let n = 0; n < 3; n++) {
        const p = (t * 0.45 + n / 3) % 1, r = 8 + p * 60;
        g.save(); g.globalAlpha = (1 - p) * 0.8;
        for (let a = 0; a < Math.PI * 2; a += 3 / r) dot(g, dark ? "#ffd97a" : "#fdfff4", W * 0.8 + Math.cos(a) * r, hz - 34 + Math.sin(a) * r * 0.6, 2, 2);
        g.restore();
      }
      return;
    case "f-mountain":
      g.save(); g.globalAlpha = 0.45 + 0.12 * Math.sin(t * 0.5);
      for (let i = -90; i <= 90; i++) { const u = Math.abs(i) / 90, y = Math.round((1 - u) ** 1.3 * 150 + noise(i, 5) * 3 + 8 * Math.sin(i * 0.2) * (1 - u)); if (y > 0) dot(g, dark ? "#2c2f66" : "#7fa79b", W * 0.76 + i, hz - y, 1, y); }
      g.restore();
      return;
    case "f-bubbles":
      for (let i = 0; i < 34; i++) { const p = (noise(i, 1) + t * 0.5) % 1, x = W * 0.8 + (noise(i, 2) - 0.5) * 46 * (0.4 + p), y = hz + 82 - p * 40, z = 2 + Math.round(noise(i, 3) * 4 * p); dot(g, "#f4fffb", x, y, z, z); dot(g, "#8fd4cc", x + 1, y + 1, Math.max(1, z - 2), Math.max(1, z - 2)); }
      return;
    case "f-ice":
      for (let i = 0; i < 7; i++) {
        const x = ((noise(i, 1) * (W + 80) - t * (2 + i % 3)) % (W + 80) + W + 80) % (W + 80) - 40, y = hz + 14 + i * 11, w = 16 + noise(i, 2) * 26, h = 6 + noise(i, 3) * 12;
        for (let k = 0; k < w; k++) { const up = Math.round(h * Math.sin((k / w) * Math.PI) ** 0.6 * (0.8 + 0.2 * noise(k >> 2, i))); dot(g, "#cfeaf2", x + k, y - up, 1, up); dot(g, "#ffffff", x + k, y - up, 1, 2); if (k > w * 0.6) dot(g, "#8dbfd2", x + k, y - up + 2, 1, Math.max(0, up - 2)); }
      }
      return;
    case "f-glow":
      for (let i = 0; i < 300; i++) { const y = hz + 4 + noise(i, 2) * (H - hz), a = Math.sin(t * 1.6 + noise(i, 3) * 20); if (a > 0) dot(g, a > 0.7 ? "#e4fbff" : "#5fd0ff", noise(i, 1) * W + Math.sin(t + i) * 4, y, 2 + Math.round(noise(i, 4) * 5), a > 0.7 ? 2 : 1); }
      return;
    case "w-squall":
      for (let i = 0; i < 110; i++) { const p = (noise(i, 3) + t * 1.5) % 1; dot(g, i % 3 ? "#8fb0dc" : "#dcecff", noise(i, 7) * (W + 60) - p * 40, p * (H + 20) - 10, 1, 9); }
      return;
    case "w-fog": case "f-milk":
      g.save();
      g.globalAlpha = 0.4; dot(g, "#e2e9f5", 0, 0, W, H);
      for (let i = 0; i < 30; i++) { g.globalAlpha = 0.16; dot(g, "#ffffff", ((noise(i, 1) * (W + 200) + t * (4 + i % 5)) % (W + 200)) - 160, hz - 90 + noise(i, 2) * 150, 90 + noise(i, 3) * 110, 7 + noise(i, 4) * 9); }
      g.restore();
      return;
    case "w-heat": {
      const cx = Math.round(W * 0.2), cy = 88; // 위쪽 막대와 오른쪽 단추를 비킨다
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2 + t * 0.15; for (let k = 26; k < 34 + (i % 2) * 5; k++) dot(g, "#fff1a8", cx + Math.cos(a) * k, cy + Math.sin(a) * k, 2, 2); }
      for (let i = -20; i <= 20; i++) { const h = Math.round(Math.sqrt(420 - i * i)); dot(g, "#ffb52e", cx + i, cy - h, 1, h * 2 + 1); dot(g, "#ffe25e", cx + i, cy - h, 1, Math.round(h * 1.6)); }
      return;
    }
    case "w-star":
      for (let i = 0; i < 12; i++) { const p = (noise(i, 1) + t * 0.3) % 1, x = noise(i, 9) * (W + 80) - p * 120, y = noise(i, 4) * hz * 0.5 + p * 110; for (let k = 0; k < 16; k++) dot(g, k < 3 ? "#ffffff" : k < 9 ? "#ffe9a8" : "#d9a0c8", x + k * 2, y - k, k < 3 ? 3 : 2, k < 3 ? 3 : 1); }
      return;
    case "x-twosun": case "o-twosuns": // 하나는 물에 비친 가짜라 일렁인다
      for (const [cx, fake] of [[W * 0.66, false], [W * 0.9, true]] as const) for (let j = -24; j <= 0; j++) {
        const h = Math.sqrt(24 * 24 - j * j), o = fake ? Math.round(Math.sin(t * 3 + j * 0.8) * 2) : 0;
        if (fake && (j + Math.round(t * 4)) % 5 === 0) continue;
        dot(g, dark ? "#ff9d5c" : "#ffb52e", cx - h + o, hz + j - 4, h * 2, 1); dot(g, dark ? "#ffd08a" : "#ffe98a", cx - h * 0.6 + o, hz + j - 4, h * 1.2, 1);
      }
      return;
    case "x-song": { // 물 밑의 큰 그림자와 웅웅 번지는 소리
      const cx = W * 0.72 + Math.sin(t * 0.4) * 12, cy = hz + 78;
      g.save(); g.globalAlpha = 0.5;
      for (let i = -84; i <= 84; i++) { const h = Math.round(Math.sqrt(1 - (i / 85) ** 2) * (i < 0 ? 22 : 18)); dot(g, "#05263c", cx + i, cy - h, 1, h * 2); }
      for (let i = 0; i < 30; i++) { const h = Math.round(4 + i * 0.8); dot(g, "#05263c", cx + 80 + i, cy - h + Math.sin(t * 1.6) * 4, 1, h * 2); }
      g.restore();
      for (let n = 0; n < 4; n++) {
        const p = (t * 0.28 + n / 4) % 1, r = 26 + p * 90;
        g.save(); g.globalAlpha = (1 - p) * 0.75;
        for (let a = 0; a < Math.PI * 2; a += 4 / r) dot(g, dark ? "#bfe9ff" : "#f6fff2", cx - 60 + Math.cos(a) * r, cy - 8 + Math.sin(a) * r * 0.32, 3, 1);
        g.restore();
      }
      return;
    }
    case "x-sandbar": { // 모래톱에 얹혀 기운 배와 잔치 등
      const cx = Math.round(W * 0.8), sand = dark ? ["#8a6a5a", "#c49a78"] : ["#d9b46e", "#ffe9a8"], wood = dark ? "#2a1a3a" : "#6b3c1a";
      for (let i = -58; i <= 58; i++) { const h = Math.round((1 - (i / 59) ** 2) * 9); dot(g, sand[0], cx + i, hz - h, 1, h + 2); dot(g, sand[1], cx + i, hz - h, 1, 2); }
      for (let i = 0; i < 40; i++) dot(g, wood, cx - 22 + i, hz - 14 - i * 0.22 - Math.sin((i / 40) * Math.PI) * 2, 1, 7 + Math.sin((i / 40) * Math.PI) * 5);
      for (let k = 0; k < 46; k++) { dot(g, wood, cx - 4 - k * 0.24, hz - 20 - k, 2, 1); if (k < 36) dot(g, wood, cx + 12 - k * 0.24, hz - 22 - k, 2, 1); }
      for (let i = 0; i < 9; i++) { const x = cx - 14 + i * 3.4, y = hz - 58 + Math.sin((i / 8) * Math.PI) * 9 + (i > 4 ? 6 : 0); dot(g, ["#ff6b5e", "#ffd23f", "#6fd0ff"][i % 3], x, y + Math.sin(t * 3 + i), 3, 3); }
      for (let i = 0; i < 5; i++) dot(g, "#0b1330", cx + 26 + i * 6, hz - 12 - Math.abs(Math.sin(t * 5 + i * 1.3)) * 4, 2, 6);
      return;
    }
    case "x-starfall": // 한낮에 쏟아지는 별
      for (let i = 0; i < 34; i++) {
        const p = (noise(i, 1) + t * (0.35 + noise(i, 5) * 0.3)) % 1, x = noise(i, 9) * (W + 90) - p * 70, y = p * (hz + 6), c = i % 3;
        for (let k = 1; k < 9; k++) dot(g, c === 0 ? "#fff6c8" : "#ffe08a", x + k * 1.4, y - k * 3, 1, 3);
        dot(g, "#ffffff", x - 3, y, 7, 1); dot(g, "#ffffff", x, y - 3, 1, 7); dot(g, "#ffb52e", x - 1, y - 1, 3, 3);
      }
      return;
    case "o-starfall": { // 별 하나가 퐁당 빠지고 김이 오른다
      const x = W * 0.8, y = hz + 40, p = (t * 0.22) % 1;
      if (p < 0.22) { const u = p / 0.22; for (let k = 0; k < 18; k++) dot(g, k < 3 ? "#ffffff" : "#ffe08a", x + (1 - u) * 90 + k * 2.4, y - (1 - u) * 190 - k * 5, k < 3 ? 4 : 2, k < 3 ? 4 : 4); }
      for (let n = 0; n < 3; n++) { const q = ((p - 0.22 + n * 0.12) % 1 + 1) % 1, r = 6 + q * 46; g.save(); g.globalAlpha = (1 - q) * 0.8; for (let a = 0; a < Math.PI * 2; a += 3 / r) dot(g, n % 2 ? "#ffe9a8" : "#ffffff", x + Math.cos(a) * r, y + Math.sin(a) * r * 0.3, 2, 1); g.restore(); }
      for (let i = -9; i <= 9; i++) { const h = Math.round((9 - Math.abs(i)) * 0.5) + 1; dot(g, Math.abs(i) < 4 ? "#fffbe0" : "#ffd23f", x + i, y - h, 1, h * 2); } // 물속에서 빛나는 별
      for (let i = 0; i < 18; i++) { const a = (t * 0.3 + noise(i, 1)) % 1, z = 2 + Math.round(a * 5); g.save(); g.globalAlpha = (1 - a) * 0.7; dot(g, "#ffffff", x - 12 + noise(i, 2) * 24 + Math.sin(t + i) * 4, y - 4 - a * 52, z, z); g.restore(); }
      return;
    }
    case "o-uprain": // 바다에서 하늘로 올라가는 비
      for (let i = 0; i < 130; i++) {
        const p = (noise(i, 3) + t * (0.7 + noise(i, 5) * 0.4)) % 1, base = hz + noise(i, 4) * (H - hz) * 0.7, x = noise(i, 7) * (W + 30) - 10 + p * 14, y = base - p * (base + 20);
        dot(g, i % 3 ? "#cfd8ff" : "#ffffff", x, y, 1, 8); if (p < 0.06) { dot(g, "#ffffff", x - 3, base, 7, 1); dot(g, "#ffffff", x - 1, base - 2, 1, 2); dot(g, "#ffffff", x + 2, base - 2, 1, 2); }
      }
      return;
    case "o-napwind": { // 물 위에 똬리를 틀고 잠든 바람. 숨 쉴 때마다 부풀고 코 고는 방울이 오른다
      const cx = W * 0.78, cy = hz + 22, breath = 1 + Math.sin(t * 1.1) * 0.08;
      g.save();
      for (let k = 0; k < 170; k++) { const u = k / 170, a = u * Math.PI * 5.2 + 0.4, r = (6 + u * 34) * breath; g.globalAlpha = 0.95 - u * 0.4; dot(g, u > 0.7 ? "#dfe4ff" : "#ffffff", cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.42, 4, 2); }
      g.restore();
      const z = Math.max(1, Math.round((0.5 + 0.5 * Math.sin(t * 1.1)) * 7)); for (let i = -z; i <= z; i++) { const h = Math.round(Math.sqrt(z * z - i * i)); dot(g, "#c6ccff", cx - 30 + i, cy - 12 - h, 1, 1); dot(g, "#c6ccff", cx - 30 + i, cy - 12 + h, 1, 1); }
      for (let i = 0; i < 3; i++) { const p = (t * 0.2 + i / 3) % 1, s = 1 + Math.floor(p * 2.4), x = cx + 6 + p * 34, y = cy - 26 - p * 70; g.save(); g.globalAlpha = Math.sin(p * Math.PI); dot(g, "#ffffff", x, y, 5 * s, s); dot(g, "#ffffff", x, y + 4 * s, 5 * s, s); for (let k = 1; k < 4; k++) dot(g, "#ffffff", x + (4 - k) * s, y + k * s, s, s); g.restore(); }
      return;
    }
    case "o-land": { // 빈 종이 같은 물안개 너머로 무언가의 그림자가 어른거린다
      const cx = W * 0.8;
      g.save();
      g.globalAlpha = 0.35 + 0.2 * Math.sin(t * 0.9); island(g, cx, hz, 0.34, light, false, t);
      for (let i = 0; i < 12; i++) { g.globalAlpha = 0.28; dot(g, "#ffffff", cx - 90 + noise(i, 1) * 100 + Math.sin(t * 0.4 + i) * 10, hz - 34 + noise(i, 2) * 34, 50 + noise(i, 3) * 50, 4 + noise(i, 4) * 5); }
      g.restore();
      for (let i = 0; i < 7; i++) { const a = Math.sin(t * 2 + i * 1.9); if (a > 0) dot(g, "#fff6c8", cx - 40 + noise(i, 5) * 80, hz - 12 - noise(i, 6) * 48, a > 0.7 ? 3 : 2, a > 0.7 ? 3 : 2); }
      return;
    }
    case "x-calm": // 물이 하늘을 그대로 비춘다
      for (let i = 0; i < 26; i++) { const y = hz + 6 + noise(i, 2) * (H - hz - 10), w = 30 + noise(i, 3) * 90, a = Math.sin(t * 0.5 + i * 1.7); g.save(); g.globalAlpha = 0.2 + 0.14 * a; dot(g, dark ? "#7fc4e6" : "#fffbe0", noise(i, 1) * (W + 60) - 50, y, w, 1 + (i % 2)); g.restore(); }
      return;
    case "x-wall": { // 바다에서 하늘까지 선 먹구름 벽. 뒤에서부터 둥근 구름을 쌓고 왼쪽 위에 빛을 받는다
      const edge = W * 0.68;
      for (let layer = 0; layer < 4; layer++) for (let r = 0; r <= Math.ceil(hz / 20); r++) {
        const n = noise(r, layer + 3), R = 24 + n * 16, x = edge + layer * 34 + n * 24 + Math.sin(t * 0.4 + r * 0.9 + layer) * 3 - (r % 3) * 5, y = hz + 4 - r * 20 - layer * 7;
        for (let j = -R; j <= R; j += 2) { const h = Math.sqrt(R * R - j * j); dot(g, ["#46547a", "#38456a", "#2d3859", "#242d49"][layer], x - h, y + j, h * 2 + (layer === 3 ? 80 : 0), 2); if (j < -R * 0.2) dot(g, ["#8494b8", "#5d6c94", "#46547a", "#38456a"][layer], x - h * 0.95, y + j, h * 0.5, 2); }
      }
      if ((t * 0.7) % 3 < 0.12) for (let k = 0, x = edge + 50; k < 24; k++) { x += (noise(k, Math.floor(t)) - 0.5) * 12; dot(g, "#fff8c8", x, hz - 200 + k * 8, 3, 9); }
      return;
    }
    case "x-land": // 아직은 물뿐이지만 새들이 한곳을 맴돈다
      for (let i = 0; i < 9; i++) { const a = t * 0.7 + i * 0.7; gull(g, far - 24 + Math.cos(a) * (30 + (i % 3) * 8), hz - 46 + Math.sin(a) * 13 - (i % 3) * 8, t + i * 0.4); }
      return;
    case "w-rainbow":
      ["#f26d5b", "#f7a24a", "#f7dc5c", "#7ccf7a", "#5aa9ea", "#8b78d8"].forEach((c, k) => {
        g.save(); g.globalAlpha = 0.62;
        for (let a = 0; a <= Math.PI; a += 0.004) dot(g, c, W * 0.86 + Math.cos(a) * (W * 0.52 - k * 5), hz - Math.sin(a) * (W * 0.52 - k * 5), 2, 5);
        g.restore();
      });
  }
}

/** 너울. 배 뒤의 물 언덕 셋이 밀려온다. */
function drawSwell(g: G, t: number, W: number, hz: number): void {
  for (const [k, c, amp] of [[0, "#1f6f9f", 46], [1, "#2a86b8", 32], [2, "#2f9fcf", 18]] as const) {
    for (let x = 0; x < W; x++) {
      const h = Math.round(amp * (0.5 + 0.5 * Math.sin(x * (0.022 + k * 0.006) - t * (0.7 + k * 0.2) + k * 2)));
      dot(g, c, x, hz + 4 - h, 1, h + 4);
      dot(g, "#e6fbff", x, hz + 4 - h, 1, 2);
    }
  }
}

/** 안개 앞. 하늘까지 솟은 안개 벽 그림이 천천히 좌우로 흐른다. */
function drawWall(g: G, im: HTMLImageElement | null, t: number, W: number, hz: number): void {
  if (im === null) return;
  const k = Math.max(hz / im.height, (W + 24) / im.width), w = Math.round(im.width * k), h = Math.round(im.height * k);
  g.drawImage(im, Math.round((W - w) / 2 + Math.sin(t * 0.07) * ((w - W) / 2)), hz - h, w, h);
}
/** 벽에서 흘러나온 안개. 벽 앞을 가로지르고 물 위를 긴다. */
function drawCreep(g: G, t: number, W: number, hz: number): void {
  g.save();
  for (let i = 0; i < 30; i++) {
    const w = 80 + noise(i, 3) * 130, low = noise(i, 2), y = hz + 74 - low * low * 190;
    g.globalAlpha = 0.07 + 0.2 * Math.max(0, 1 - Math.abs(y - hz) / 90);
    dot(g, i % 3 ? "#aab4e0" : "#dfe4fb", ((noise(i, 1) * (W + 240) + t * (3 + (i % 5) * 1.6)) % (W + 240)) - 220, y, w, 4 + noise(i, 4) * 8);
  }
  g.restore();
}

/** 안개 해역의 옅은 안개. 물 위를 길게 긴다. */
function drawHaze(g: G, t: number, W: number, hz: number, dusk: boolean): void {
  g.save();
  g.fillStyle = dusk ? "#8d93d6" : "#eef6ea";
  for (let i = 0; i < 16; i++) {
    const w = 90 + noise(i, 3) * 140, y = hz - 26 + noise(i, 2) * 74, x = ((noise(i, 1) * (W + 260) + t * (3 + (i % 4) * 1.5)) % (W + 260)) - 240;
    for (let k = 0; k < 3; k++) { g.globalAlpha = 0.09; g.fillRect(Math.round(x + k * 14), Math.round(y + k * 2), Math.round(w - k * 28), 7 - k * 2); }
  }
  g.restore();
}

/** 전투의 수평선. 아래에서 low만큼은 글 상자와 형편 칸에 덮이므로 배가 뜰 물을 그 위에 남긴다. */
export const fogHorizon = (H: number, low: number): number => Math.max(20, H - Math.max(low + 50, Math.min(230, Math.round(H * 0.4))));

/** 전투의 바탕: 싸우는 해역의 하늘과 물. 수평선의 높이를 돌려준다. */
export function drawFightSea(g: G, art: Art, t: number, air: Wind, region: Region, light: Light, low: number): number {
  const W = g.canvas.width, H = g.canvas.height, hz = fogHorizon(H, low), [sky, pal] = AIR[region][light];
  g.imageSmoothingEnabled = false;
  drawSky(g, art, sky, t, air.gone, W, hz, pal);
  drawWater(g, t, air.gone, W, H, hz, pal, air.now);
  if (region === "fog") drawHaze(g, t, W, hz, light !== "day");
  return hz;
}

/** 물 위에 그리는 사건과, 배 앞까지 덮는 사건. 나머지 날씨와 수평선의 것은 물보다 먼저 그린다. */
const ON_WATER = ["h-current", "h-shadow", "f-bubbles", "f-ice", "f-glow", "x-song", "x-calm", "o-starfall", "o-napwind"], IN_FRONT = ["w-squall", "w-fog", "f-milk", "o-uprain"];

/** 바다 한 장. H가 달라져도 수평선은 아래에서 셋째쯤에 둔다. */
export function drawSea(g: G, art: Art, s: SeaState, ms: number, air: Wind): void {
  const W = g.canvas.width, H = g.canvas.height, t = ms / 1000, wind = s.event?.id === "x-calm" ? 0.03 : air.now, gone = air.gone;
  g.imageSmoothingEnabled = false;
  if (s.scene?.startsWith("port-") && drawPort(g, art, s.scene.slice(5), s.bond, s.step, s.ship, t, 0.55, 26)) return;
  if (s.scene !== null) { const im = art(s.scene); if (im !== null) { drawScene(g, liveScene(s.scene, im, t), W, H); return; } }
  const event = s.event, storm = event?.id === "w-squall", wall = event?.id === "fog-wall";
  const light = s.light, air0 = AIR[wall ? "near" : s.region][light];
  const sky = storm ? "sky-storm" : air0[0], pal = storm ? STORM : wall ? MIST : air0[1], hz = H - Math.min(230, Math.round(H * 0.36)), moon = sky === "sky-night" && !wall;
  drawSky(g, art, sky, t, gone, W, hz, pal);
  if (moon) drawMoon(g, W, hz, t);
  if (event !== null && event.kind === "weather" && !IN_FRONT.includes(event.id) && !ON_WATER.includes(event.id)) drawEvent(g, art, event, t, W, H, hz, light);
  if (wall) drawWall(g, art("sky-fog"), t, W, hz);
  // 끝의 다섯에 하나를 남기면 갈 항구가 수평선에서 다가온다.
  const near = (s.share - 0.8) / 0.2;
  if (near <= 0 && event === null) passing(g, W, hz, gone, light, t);
  if (near > 0) island(g, W * 0.86, hz + 1, Math.min(1, near), light, true, t);
  if (event?.id === "w-swell") drawSwell(g, t, W, hz);
  if (event !== null && (event.kind === "horizon" || event.kind === "land") && SPRITE[event.id] === undefined && !ON_WATER.includes(event.id)) drawEvent(g, art, event, t, W, H, hz, light);
  drawWater(g, t, gone, W, H, hz, pal, wind);
  if (moon) drawMoonlight(g, W, H, hz, t);
  if (event !== null && (event.kind === "drift" || event.kind === "ship" || SPRITE[event.id] !== undefined || ON_WATER.includes(event.id))) drawEvent(g, art, event, t, W, H, hz, light);
  if (wall) drawCreep(g, t, W, hz);
  else if (s.region === "fog") drawHaze(g, t, W, hz, light !== "day");
  const shipX = W * (s.ship.grade > 1 ? 0.35 : 0.33), ship = shipOf(art, s.ship);
  if (ship !== null) drawShip(g, ship, s.ship, shipX, t, gone, hz + 28, wind);
  else drawRawShip(g, art, s.ship, shipX, hz + 28); // 합성이 실패해도 내 배는 원본 그림으로 보인다
  if (event === null) visitors(g, W, hz, t, wind);
  if (event !== null && IN_FRONT.includes(event.id)) drawEvent(g, art, event, t, W, H, hz, light);
}
