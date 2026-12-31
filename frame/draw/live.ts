import { dot, glint, gull, noise, smoke } from "./life";
import { LIFE, type Box, type Life } from "./lives";
import { cachePicture, rememberFailure, retryPicture, type Failure } from "./screen";

type G = CanvasRenderingContext2D;
type Piece = { im: HTMLCanvasElement; x: number; y: number; w: number; h: number };
type Sway = { x0: number; y0: number; w: number; h: number; amp: Float32Array; speed: number };
type Layers = {
  out: HTMLCanvasElement; g: G; frame: ImageData;
  wave: Float64Array;
  from: Uint32Array; to: Uint32Array;
  drawnAt?: number;
  /** 구름을 뺀 원래 그림. */
  src: Uint8ClampedArray;
  /** 칸마다 0 그대로, 1 하늘, 2 물. */
  kind: Uint8Array;
  /** 하늘과 물을 뺀 땅. 지나가는 구름과 배를 가린다. */
  land: HTMLCanvasElement;
  clouds: Piece[]; lights: (Piece & { phase: number })[]; sways: Sway[];
};
const STILL = 0, AIR = 1, WATER = 2;
const DRIFT = 7; // 흘리지 않는 구름이 좌우로 오가는 폭
/** 원본별 합성 결과. 실패한 세대의 표시가 들어가고, 그 세대의 판이 돌아온 신호가 올 때까지 다시 나누지 않는다. */
const cache = new WeakMap<HTMLImageElement, Layers | Failure>();

function board(w: number, h: number, boards?: HTMLCanvasElement[]): [HTMLCanvasElement, G] | null {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  boards?.push(c);
  const g = c.getContext("2d");
  return g === null || g.isContextLost?.() ? null : [c, g];
}

/** 이어진 덩어리들. test를 지나는 칸만 모은다. */
function blobs(W: number, y0: number, y1: number, test: (i: number) => boolean): number[][] {
  const seen = new Uint8Array(W * y1), all: number[][] = [];
  for (let s = y0 * W; s < y1 * W; s++) {
    if (seen[s] || !test(s)) continue;
    const blob = [s];
    seen[s] = 1;
    for (let n = 0; n < blob.length; n++) {
      const i = blob[n], x = i % W, y = (i / W) | 0;
      for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > y0 ? i - W : -1, y < y1 - 1 ? i + W : -1]) if (j >= 0 && !seen[j] && test(j)) { seen[j] = 1; blob.push(j); }
    }
    all.push(blob);
  }
  return all;
}

/** 덩어리를 따로 떼어 낸 그림. */
function cut(blob: number[], d: Uint8ClampedArray, W: number): Piece | null {
  let x0 = W, x1 = 0, y0 = 1e9, y1 = 0;
  for (const i of blob) { const x = i % W, y = (i / W) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const w = x1 - x0 + 1, h = y1 - y0 + 1, b = board(w, h);
  if (b === null) return null;
  const px = b[1].createImageData(w, h);
  for (const i of blob) { const o = ((((i / W) | 0) - y0) * w + (i % W) - x0) * 4; for (let k = 0; k < 4; k++) px.data[o + k] = d[i * 4 + k]; }
  b[1].putImageData(px, 0, 0);
  return { im: b[0], x: x0, y: y0, w, h };
}

const inside = (boxes: readonly Box[] | undefined, x: number, y: number): boolean => boxes?.some(([a, b, c, d]) => x >= a && x < c && y >= b && y < d) ?? false;

/** 꺾은선에서 x 자리의 높이. */
function lineAt(line: readonly (readonly [number, number])[], x: number): number {
  for (let k = 1; k < line.length; k++) { const [ax, ay] = line[k - 1], [bx, by] = line[k]; if (x <= bx) return ay + ((by - ay) * (x - ax)) / (bx - ax); }
  return line[line.length - 1][1];
}

/** 구름을 떼어 내고 가로줄마다 가장 많은 하늘색으로 그 자리를 메운다. */
function liftClouds(src: Uint8ClampedArray, kind: Uint8Array, W: number, hz: number): Piece[] {
  const pale = (i: number): boolean => src[i * 4 + 2] - src[i * 4] < 60, clouds: Piece[] = [];
  for (const q of blobs(W, 0, hz, (i) => kind[i] === AIR && pale(i))) {
    // 산이나 화면 끝에 잘린 구름은 흘리면 잘린 자리가 보인다.
    const whole = q.every((i) => { const x = i % W; return x > 0 && x < W - 1 && i >= W && kind[i - 1] === AIR && kind[i + 1] === AIR && kind[i - W] === AIR && kind[i + W] === AIR; });
    const c = q.length > 150 && whole ? cut(q, src, W) : null;
    if (c !== null) clouds.push(c);
  }
  let last = -1;
  for (let y = 0; y < hz; y++) {
    const count = new Map<number, number>();
    for (let x = 0; x < W; x++) { const i = y * W + x, o = i * 4; if (kind[i] === AIR && !pale(i)) { const c = (src[o] << 16) | (src[o + 1] << 8) | src[o + 2]; count.set(c, (count.get(c) ?? 0) + 1); } }
    let most = 8;
    for (const [c, n] of count) if (n > most) { most = n; last = c; }
    if (last < 0) continue;
    for (let x = 0; x < W; x++) { const i = y * W + x, o = i * 4; if (kind[i] === AIR) { src[o] = last >> 16; src[o + 1] = (last >> 8) & 255; src[o + 2] = last & 255; } }
  }
  return clouds;
}

/** 물 칸 가운데 양옆보다 뚜렷이 어두운 가는 줄. 물과 함께 일렁이면 밧줄이 끊겨 보인다. */
export function ropeCells(d: Uint8ClampedArray, kind: Uint8Array, W: number): number[] {
  const lum = (i: number): number => d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11, cells: number[] = [];
  for (let i = 0; i < kind.length; i++) {
    const x = i % W;
    if (kind[i] !== WATER || x < 4 || x >= W - 4) continue;
    const l = lum(i), left = Math.max(lum(i - 2), lum(i - 3), lum(i - 4)), right = Math.max(lum(i + 2), lum(i + 3), lum(i + 4));
    if (Math.min(left, right) - l > 14) cells.push(i);
  }
  return cells;
}

/** 그림 한 장을 하늘, 물, 땅, 불빛으로 나눈다. 한 번만 한다. boards는 합성 판들을 모아 실패 표시에 쓴다. */
function split(im: HTMLImageElement, life: Life, boards: HTMLCanvasElement[] = []): Layers | null {
  const W = im.width, H = im.height, hz = life.horizon, land = board(W, H, boards), out = board(W, H, boards);
  if (land === null || out === null) return null;
  land[1].drawImage(im, 0, 0);
  const px = land[1].getImageData(0, 0, W, H), d = px.data, src = new Uint8ClampedArray(d), kind = new Uint8Array(W * H);
  const { air, water } = life;
  if (air !== undefined) {
    const line = air.above?.length ? Array.from({ length: W }, (_, x) => lineAt(air.above ?? [], x)) : null;
    const is = (i: number): boolean => { const x = i % W, y = (i / W) | 0; return (line === null || y < line[x]) && air.is(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]) && !inside(air.keep, x, y); };
    for (const q of blobs(W, 0, hz, is)) if (q.length > 40) for (const i of q) kind[i] = AIR;
  }
  if (water !== undefined) {
    const is = (i: number): boolean => water.is(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]) && !inside(water.keep, i % W, (i / W) | 0);
    for (const q of blobs(W, water.top ?? hz, water.bottom ?? H, is)) if (q.length > 120) for (const i of q) kind[i] = WATER;
    if (water.ropes) for (const i of ropeCells(d, kind, W)) kind[i] = STILL;
  }
  const lights: Layers["lights"] = [];
  if (life.lights) for (const q of blobs(W, 0, H, (i) => kind[i] === STILL && d[i * 4] > 225 && d[i * 4 + 1] > 140 && d[i * 4 + 2] < 120)) {
    const c = q.length > 5 ? cut(q, src, W) : null;
    if (c !== null) lights.push({ ...c, phase: noise(c.x, c.y) * 20 });
  }
  const clouds = air?.flow ? liftClouds(src, kind, W, hz) : [];
  const sways = (life.sway ?? []).map(({ box: [ax, ay, bx, by], amp, speed }) => {
    const x0 = Math.max(0, ax), y0 = Math.max(0, ay), w = Math.min(W, bx) - x0, h = Math.min(H, by) - y0, amps = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) amps[y * w + x] = amp * Math.sin((Math.PI * (x + x0 - ax)) / (bx - ax)) * Math.sin((Math.PI * (y + y0 - ay)) / (by - ay));
    return { x0, y0, w, h, amp: amps, speed };
  });
  for (let i = 0; i < W * H; i++) if (kind[i] !== STILL) d[i * 4 + 3] = 0;
  land[1].putImageData(px, 0, 0);
  const frame = out[1].createImageData(W, H);
  return { out: out[0], g: out[1], frame, wave: new Float64Array(life.water || sways.length ? W : 0),
    from: new Uint32Array(src.buffer), to: new Uint32Array(frame.data.buffer), src, kind, land: land[0], clouds, lights, sways };
}

// 흔들리는 부분이 겹칠 수 있다. 한 번에 한 곳만 복사하고 다음 그림에도 같은 공간을 쓴다.
let rows = new Uint32Array(0);

/** 하늘은 천천히 오가고, 물은 일렁이고, 걸린 것은 흔들린다. */
function move(L: Layers, W: number, H: number, life: Life, t: number): void {
  const { from, to, kind, wave } = L, p = L.frame.data, hz = life.horizon;
  to.set(from);
  const drift = life.air !== undefined && !life.air.flow ? Math.round(Math.sin(t * 0.16) * DRIFT) : 0;
  if (drift !== 0) for (let i = 0; i < hz * W; i++) {
    if (kind[i] !== AIR) continue;
    let o = drift; // 땅에 걸리면 그 앞까지만 옮긴다
    while (o !== 0 && ((i % W) + o < 0 || (i % W) + o >= W || kind[i + o] !== AIR)) o -= Math.sign(o);
    to[i] = from[i + o];
  }
  const top = life.water?.top ?? hz, end = life.water?.bottom ?? H;
  if (life.water !== undefined) {
    // 세로로 같은 물결은 한 장에 열마다 한 번만 계산한다.
    for (let x = 0; x < W; x++) wave[x] = Math.sin(x * 0.035 + t * 0.7) * 1.5;
    for (let y = top; y < end; y++) {
      const far = 0.8 + ((y - top) / (H - top)) * 2.6;
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        if (kind[i] !== WATER) continue;
        const sx = x + Math.round(Math.sin(y * 0.55 - t * 2.1 + wave[x]) * far), j = sx < 0 || sx >= W ? i : y * W + sx, s = (kind[j] === WATER ? j : i) * 4, o = i * 4;
        const lift = Math.sin(x * 0.05 + y * 0.32 - t * 1.5) * 9;
        p[o] = L.src[s] + lift; p[o + 1] = L.src[s + 1] + lift; p[o + 2] = L.src[s + 2] + lift;
      }
    }
    for (let n = 0; n < Math.round((150 * (end - top)) / 186); n++) { // 잔물결 빛
      const clock = t * 0.45 + noise(n, 3), a = clock % 1, k = Math.floor(clock), y = top + Math.floor(noise(n, k + 11) ** 1.3 * (end - top)), w = 3 + Math.floor(((y - top) / (H - top)) * 9 * (0.5 + noise(n, 8)));
      const x0 = Math.floor(noise(n, k + 17) * W - a * 8), glow = Math.sin(a * Math.PI) * 0.6;
      for (let x = Math.max(0, x0); x < Math.min(W, x0 + w); x++) {
        const i = y * W + x, o = i * 4;
        if (kind[i] !== WATER) continue;
        // 물빛에서 밝아진다. 밤바다에 흰 줄이 도드라지지 않는다.
        p[o] += (Math.min(255, p[o] * 1.5 + 60) - p[o]) * glow; p[o + 1] += (Math.min(255, p[o + 1] * 1.4 + 70) - p[o + 1]) * glow; p[o + 2] += (Math.min(255, p[o + 2] * 1.3 + 70) - p[o + 2]) * glow;
      }
    }
  }
  for (const s of L.sways) {
    if (rows.length < s.h * W) rows = new Uint32Array(s.h * W);
    rows.set(to.subarray(s.y0 * W, (s.y0 + s.h) * W));
    for (let x = 0; x < s.w; x++) wave[x] = Math.sin(t * s.speed * 1.3 + (s.x0 + x) * 0.03);
    for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) {
      const a = s.amp[y * s.w + x], X = s.x0 + x;
      const dx = Math.round(a * Math.sin(t * s.speed + y * 0.025 + X * 0.012)), dy = Math.round(a * 0.4 * wave[x]);
      if (dx === 0 && dy === 0) continue;
      const sx = X + dx, sy = y + dy;
      if (sx >= 0 && sx < W && sy >= 0 && sy < s.h) to[(s.y0 + y) * W + X] = rows[sy * W + sx];
    }
  }
}

/** 멀리 지나가는 돛단배. */
function farSail(g: G, x: number, hz: number, t: number): void {
  const y = hz + Math.round(Math.sin(t * 1.3) * 0.7);
  for (let i = 0; i < 13; i++) { dot(g, "#fff3d6", x - Math.round(i * 0.55), y - 17 + i, Math.max(1, Math.round(i * 0.55)), 1); dot(g, "#ead7ae", x + 2, y - 15 + i, Math.max(1, Math.round(i * 0.42)), 1); }
  dot(g, "#5b3420", x, y - 18, 1, 16); dot(g, "#7a452a", x - 9, y - 3, 20, 2); dot(g, "#5b3420", x - 7, y - 1, 16, 2);
  for (let i = 0; i < 4; i++) dot(g, "#d5f3f7", x - 13 - i * 4 + Math.sin(t * 3 + i), y + 1, 3, 1);
}

/** 살아 움직이는 그림(t는 초). 자리를 적지 않은 그림은 원래대로 돌려준다. */
export function liveScene(name: string, im: HTMLImageElement, t: number): HTMLImageElement | HTMLCanvasElement {
  const life = LIFE[name];
  if (life === undefined) return im;
  let L = cache.get(im);
  if (L && "boards" in L && retryPicture(L)) L = undefined;
  if (L === undefined) {
    const boards: HTMLCanvasElement[] = [];
    const made = split(im, life, boards);
    if (made === null) {
      // 실패해도 매 장 그림판을 다시 만들지 않는다. 그 세대의 판이 돌아온 신호에만 다시 나눈다.
      rememberFailure(cache, im, boards);
      return im;
    }
    cachePicture(cache, im, made, [made.out, made.land, ...made.clouds.map(c => c.im), ...made.lights.map(l => l.im)]);
    L = made;
  }
  if ("boards" in L) return im; // 합성이 실패한 세대는 원본을 보여 준다.
  if (L.g.isContextLost?.()) return im;
  if (L.drawnAt === t) return L.out;
  const { g } = L, W = im.width, H = im.height, hz = life.horizon;
  g.imageSmoothingEnabled = false;
  move(L, W, H, life, t);
  g.putImageData(L.frame, 0, 0);
  if (L.clouds.length > 0) for (let n = 0; n < 5; n++) {
    const c = L.clouds[n % L.clouds.length], span = W + 180;
    g.drawImage(c.im, Math.round(((noise(n, 41) * 0.35 + n / 5) * span + t * (2.2 + noise(n, 42) * 2.4)) % span) - 150, 24 + n * 33);
  }
  if (life.sail) farSail(g, ((t * 5 + 60) % (W + 160)) - 30, hz + 2, t);
  const from = L.clouds.length > 0 ? 0 : hz - 18;
  if (life.sail || L.clouds.length > 0) g.drawImage(L.land, 0, from, W, hz + 4 - from, 0, from, W, hz + 4 - from);
  for (const l of L.lights) { // 불빛이 일렁인다. 작은 등은 번짐도 작다.
    const f = 0.5 + 0.28 * Math.sin(t * 2.3 + l.phase) + 0.22 * Math.sin(t * 7.1 + l.phase * 3), big = l.w * l.h > 60;
    g.save();
    g.globalAlpha = (1 - f) * 0.4; g.globalCompositeOperation = "multiply"; g.drawImage(l.im, l.x, l.y);
    g.globalCompositeOperation = "lighter"; g.globalAlpha = f * 0.16; g.fillStyle = "#ff9a30";
    for (const k of big ? [3, 7] : [2, 4]) { g.fillRect(l.x - k, l.y - (k >> 1), l.w + k * 2, l.h + k); g.fillRect(l.x - (k >> 1), l.y - k, l.w + k, l.h + k * 2); }
    g.restore();
  }
  life.smoke?.forEach(([x, y], n) => smoke(g, x, y, t, n * 0.37));
  life.extra?.(g, t);
  life.glints?.forEach(([x, y], n) => { const p = (t * 0.32 + noise(n, 51)) % 1; if (p < 0.22) glint(g, x, y, p / 0.22, 5); });
  if (life.gulls !== undefined) for (let n = 0; n < 4; n++) { const a = t * (0.32 + n * 0.05) + n * 1.7; gull(g, life.gulls[0] + Math.cos(a) * (52 + n * 9), life.gulls[1] + Math.sin(a * 1.3) * 15 - n * 9, t + n * 1.9); }
  L.drawnAt = t;
  return L.out;
}
