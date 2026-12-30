import { lettersOf } from "../../shared/game/name";
import type { Bond } from "../../shared/game/bond";
import type { Region, View } from "../../shared/schema";
import { paint } from "./icons";

/** 픽셀 해도. 칸 하나가 40픽셀이고, 항구 자리마다 작은 섬을 그린다. */
const CELL = 40;
type Spot = [number, number];
/** 해도의 크기(화면 너비 360px)와 항구 단추의 크기. "지금 여기"가 붙어 두 줄이 된 것까지 잡는다. */
const W = 318, H = 237, BTN_W = 84, BTN_H = 58, LIFT = 14; // LIFT는 단추가 자리보다 위로 올라간 만큼

/**
 * 이 바다의 항구들에 맞춰 칸을 해도 위의 자리(0~1)로 바꾸는 함수를 만든다.
 * W0, H0은 화면에 놓인 해도의 크기다. 항구가 놓인 네모를 해도에 펴고, 단추가 겹치는 섬은 서로 조금씩 민다. 같은 바다는 늘 같은 자리다.
 */
export function fitChart(cells: Spot[], W0 = W, H0 = H): (cell: Spot) => Spot {
  const spread = (v: number, all: number[], lo: number, hi: number): number => {
    const min = Math.min(...all), max = Math.max(...all);
    return (lo + hi) / 2 + (max > min ? (v - (min + max) / 2) * Math.min(0.45, (hi - lo) / (max - min)) : 0);
  };
  const xs = cells.map((c) => c[0]), ys = cells.map((c) => c[1]);
  const raw = ([x, y]: Spot): Spot => [spread(x, xs, 0.16, 0.84) * W0, spread(y, ys, 0.12, 0.76) * H0];
  const at = cells.map(raw);
  // 가로 한 줄에 빽빽하면 옆으로는 밀 자리가 없다. 지그재그로 놓는다.
  const row = [...at].sort((a, b) => a[0] - b[0]);
  if (row.every((q) => q[1] === row[0][1]) && row.some((q, i) => i > 0 && q[0] - row[i - 1][0] < BTN_W)) row.forEach((q, i) => { q[1] += (i % 2 === 0 ? -BTN_H : BTN_H) / 2; });
  const keep = (q: Spot): void => { q[0] = Math.min(W0 - BTN_W / 2, Math.max(BTN_W / 2, q[0])); q[1] = Math.min(H0 - BTN_H + LIFT, Math.max(24, q[1])); };
  at.forEach(keep);
  for (let pass = 0, hit = true; hit && pass < 200; pass++) {
    hit = false;
    for (const [i, a] of at.entries()) for (const b of at.slice(i + 1)) {
      const dx = b[0] - a[0], dy = b[1] - a[1], ox = BTN_W - Math.abs(dx), oy = BTN_H - Math.abs(dy);
      if (ox <= 0.01 || oy <= 0.01) continue; // 딱 맞닿은 것은 겹친 것이 아니다
      hit = true;
      const k = oy <= ox || pass > 60 ? 1 : 0, half = (k === 1 ? oy : ox) / 2, dir = (k === 1 ? dy : dx) < 0 ? -1 : 1; // 덜 겹친 쪽으로 밀고, 좁아서 안 풀리면 위아래로 민다
      a[k] -= dir * half; b[k] += dir * half;
      for (const q of [a, b]) { keep(q); }
    }
  }
  const known = new Map(cells.map((c, i) => [c.join(), at[i]]));
  return (cell) => { const [x, y] = known.get(cell.join()) ?? raw(cell); return [x / W0, y / H0]; };
}
const noise = (a: number, b: number): number => { const q = Math.sin(a * 127.1 + b * 311.7) * 43758.5; return q - Math.floor(q); };

/** known: 가 본 항구라 색이 있다. bond: 단골이면 집과 깃발이 는다. */
export type Isle = { cell: [number, number]; known: boolean; bond: Bond };

/** 해역마다의 종이 색: 바탕, 칸을 나누는 점선, 물결. */
const PAPER: Record<Region, [string, string, string]> = { near: ["#17386b", "#204880", "#2f64a6"], fog: ["#1c4750", "#26565f", "#3a7680"], far: ["#0f5c58", "#1a6f69", "#349284"], off: ["#2c2a5c", "#3a3872", "#5e5ca4"] };

export function drawChart(canvas: HTMLCanvasElement, ports: Isle[], place: (cell: Spot) => Spot, region: Region = "near"): void {
  const g = canvas.getContext("2d");
  if (g === null) return;
  const W = canvas.width, H = canvas.height, [sea, line, wave] = PAPER[region];
  g.fillStyle = sea;
  g.fillRect(0, 0, W, H);
  g.fillStyle = line;
  for (let x = CELL; x < W; x += CELL) for (let y = 2; y < H; y += 8) g.fillRect(x, y, 1, 3);
  for (let y = CELL; y < H; y += CELL) for (let x = 2; x < W; x += 8) g.fillRect(x, y, 3, 1);
  g.fillStyle = wave;
  for (let i = 0; i < 46; i++) { const x = Math.floor(noise(i, 1) * W), y = Math.floor(noise(i, 2) * H); g.fillRect(x, y, 4, 1); g.fillRect(x + 4, y - 1, 3, 1); g.fillRect(x + 7, y, 4, 1); }
  if (region === "fog") for (let i = 0; i < 22; i++) { // 옅은 안개 띠. 이름을 가리지 않게 섬보다 먼저 그린다
    g.fillStyle = i % 3 ? "#9fc4c41c" : "#d8ece626";
    const w = 60 + noise(i, 5) * 110, x = noise(i, 6) * (W + 80) - 80, y = noise(i, 7) * H;
    for (let k = 0; k < 3; k++) g.fillRect(Math.round(x + k * 9), Math.round(y + k * 3), Math.round(w - k * 18), 9 - k * 2);
  }
  for (const isle of ports) { const at = place(isle.cell); drawIsle(g, isle, Math.round(at[0] * W), Math.round(at[1] * H)); }
}

/** 항구가 있는 작은 섬. */
function drawIsle(g: CanvasRenderingContext2D, { cell: [cx, cy], known, bond }: Isle, x0: number, y0: number): void {
  // 모래톱, 뭍, 언덕의 순서로 줄여 가며 겹친다.
  for (const [r, c, dy] of (known ? [[15, "#3f86bf", 1], [12, "#ecd9a0", 0], [9.5, "#5fae6a", -1], [5, "#3f8a55", -3]] : [[14, "#22508a", 1], [12, "#4a6c9c", 0], [8, "#5c7daa", -1]]) as [number, string, number][]) {
    g.fillStyle = c;
    for (let y = -r; y <= r; y++) for (let x = -r * 1.3; x <= r * 1.3; x++) {
      const a = Math.atan2(y, x / 1.3), edge = r * (0.84 + 0.16 * Math.sin(a * 3 + cx * 2 + cy) + 0.08 * Math.sin(a * 7 + cy * 3));
      if (Math.hypot(x / 1.3, y) < edge) g.fillRect(Math.round(x0 + x), Math.round(y0 + y * 0.8 + dy), 1, 1);
    }
  }
  if (!known) return; // 안 가 본 섬은 안개 속 그림자다
  for (const [hx, hy, roof] of ([[-9, -1, "#4f86d8"], [6, 0, "#e8a33a"], [-4, 3, "#c8509a"], [10, -4, "#4fb0a0"]] as const).slice(0, (bond - 1) * 2)) {
    g.fillStyle = "#fdf3d8"; g.fillRect(x0 + hx, y0 + hy, 4, 3);
    g.fillStyle = roof; g.fillRect(x0 + hx - 1, y0 + hy - 2, 6, 2);
  }
  if (bond === 3) { g.fillStyle = "#5b3420"; g.fillRect(x0 + 4, y0 - 17, 1, 13); g.fillStyle = "#ffd23f"; g.fillRect(x0 + 5, y0 - 17, 7, 3); g.fillRect(x0 + 5, y0 - 14, 4, 1); }
  g.fillStyle = "#fdf3d8"; g.fillRect(x0 - 1, y0 - 7, 4, 5);
  g.fillStyle = "#d8543f"; g.fillRect(x0 - 2, y0 - 9, 6, 2);
}

/** 숨은 섬을 찾는 해도: 고른 칸 8×6에 표시와 뒤진 자리(✕), 찾은 섬, 항구를 그린다. fit이 있으면 이야기와 맞는 칸만 밝다. */
export function drawIsleMap(canvas: HTMLCanvasElement, v: Pick<View, "marks" | "tried" | "isles">, ports: Isle[], fit: ReadonlySet<string> | null): void {
  const g = canvas.getContext("2d");
  if (g === null) return;
  const [sea, line, wave] = PAPER.far, tried = new Set(v.tried.map(String)), isles = new Set(v.isles.map((d) => String(d.cell)));
  for (let y = 0; y < 6; y++) for (let x = 0; x < 8; x++) {
    const X = x * CELL, Y = y * CELL, key = `${x},${y}`, lit = fit === null || fit.has(key), mark = v.marks[x + y * 8] ?? null;
    g.fillStyle = fit !== null && lit ? "#8a6a1c" : (x + y) % 2 ? sea : "#115f5b";
    g.fillRect(X, Y, CELL, CELL);
    g.fillStyle = fit !== null && lit ? "#b98f2e" : wave;
    for (let i = 0; i < 2; i++) { const wx = X + 4 + Math.floor(noise(x + i * 9, y) * 22), wy = Y + 5 + Math.floor(noise(y + i * 7, x + 3) * 30); g.fillRect(wx, wy, 4, 1); g.fillRect(wx + 4, wy - 1, 3, 1); }
    if (isles.has(key)) paint(g, "isle", X + 5, Y + 5, 3);
    else if (mark !== null) { g.globalAlpha = tried.has(key) ? 0.35 : 1; paint(g, mark, X + 10, Y + 10, 2); g.globalAlpha = 1; }
    if (tried.has(key)) for (const [c, o] of [["#0b1330", 1], ["#ff8a6a", 0]] as const) { g.fillStyle = c; for (let k = 0; k < 22; k++) { g.fillRect(X + 9 + k, Y + 9 + k + o, 3, 3); g.fillRect(X + 9 + k, Y + 30 - k + o, 3, 3); } }
    if (!lit) { g.fillStyle = "#06201f8c"; g.fillRect(X, Y, CELL, CELL); }
  }
  g.fillStyle = line;
  for (let x = 1; x < 8; x++) g.fillRect(x * CELL, 0, 1, 6 * CELL);
  for (let y = 1; y < 6; y++) g.fillRect(0, y * CELL, 8 * CELL, 1);
  for (const p of ports) drawIsle(g, p, p.cell[0] * CELL + 20, p.cell[1] * CELL + 18);
}

/** 지도 밖의 해도: 안 가 본 칸은 빈 종이, 그려 넣은 칸은 바다다. ⚑는 찾은 곳, 흐린 ⚑는 앞 선장이 이름을 적은 곳, ✦는 보였지만 안 가 본 자리, 화살표는 마지막에 어른거린 쪽. */
export function drawOffMap(canvas: HTMLCanvasElement, m: NonNullable<View["offmap"]>, ports: Isle[]): void {
  const g = canvas.getContext("2d");
  if (g === null) return;
  const [sea, line, wave] = PAPER.off, lit = new Set(m.lit.map(String));
  for (let y = 0; y < 6; y++) for (let x = 0; x < 8; x++) {
    const X = x * CELL, Y = y * CELL;
    if (lit.has(`${x},${y}`)) {
      g.fillStyle = (x + y) % 2 ? sea : "#322f66"; g.fillRect(X, Y, CELL, CELL);
      g.fillStyle = wave;
      for (let i = 0; i < 2; i++) { const wx = X + 4 + Math.floor(noise(x + i * 9, y) * 22), wy = Y + 5 + Math.floor(noise(y + i * 7, x + 3) * 30); g.fillRect(wx, wy, 4, 1); g.fillRect(wx + 4, wy - 1, 3, 1); }
    } else {
      g.fillStyle = (x + y) % 2 ? "#b8a67c" : "#b2a076"; g.fillRect(X, Y, CELL, CELL);
      for (let i = 0; i < 5; i++) { g.fillStyle = i % 2 ? "#c9b88e" : "#a5926a"; g.fillRect(X + Math.floor(noise(x * 7 + i, y) * 36), Y + Math.floor(noise(y * 5 + i, x + 9) * 36), 2 + (i % 3), 1); }
    }
  }
  // 그려 넣은 바다의 가장자리에는 붓자국이 남는다
  g.fillStyle = "#8c7a52";
  for (let y = 0; y < 6; y++) for (let x = 0; x < 8; x++) if (lit.has(`${x},${y}`)) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    const nx = x + dx, ny = y + dy;
    if (nx < 0 || ny < 0 || nx > 7 || ny > 5 || lit.has(`${nx},${ny}`)) continue;
    for (let k = 0; k < CELL; k += 4) { const d = Math.floor(noise(x * 11 + k, y * 13 + dx + dy * 2) * 3) + 1; if (dx !== 0) g.fillRect(dx > 0 ? nx * CELL : x * CELL - d, y * CELL + k, d, 4); else g.fillRect(x * CELL + k, dy > 0 ? ny * CELL : y * CELL - d, 4, d); }
  }
  for (let y = 0; y < 6; y++) for (let x = 0; x < 8; x++) { g.fillStyle = lit.has(`${x},${y}`) ? line : "#98865e"; if (x > 0) for (let k = 2; k < CELL; k += 8) g.fillRect(x * CELL, y * CELL + k, 1, 3); if (y > 0) for (let k = 2; k < CELL; k += 8) g.fillRect(x * CELL + k, y * CELL, 3, 1); }
  for (const p of ports) drawIsle(g, p, p.cell[0] * CELL + 20, p.cell[1] * CELL + 18);
  for (const p of m.places) {
    const X = p.cell[0] * CELL, Y = p.cell[1] * CELL;
    g.globalAlpha = p.found ? 1 : 0.5;
    if (p.found) paint(g, "isle", X + 5, Y + 7, 3);
    paint(g, "flag", X + 10, Y + (p.found ? 2 : 10), 2);
    g.globalAlpha = 1;
  }
  for (const [x, y] of m.stars) {
    const X = x * CELL + 20, Y = y * CELL + 20;
    for (const [c, o] of [["#0b1330", 1], ["#ffe27a", 0]] as const) { g.fillStyle = c; for (let k = 0; k < 11; k++) { const w = Math.max(1, Math.round((11 - k) ** 2 / 22)); g.fillRect(X - w + o, Y - k + o, w * 2, 1); g.fillRect(X - w + o, Y + k + o, w * 2, 1); g.fillRect(X - k + o, Y - w + o, 1, w * 2); g.fillRect(X + k + o, Y - w + o, 1, w * 2); } }
    g.fillStyle = "#ffffff"; g.fillRect(X - 2, Y - 2, 4, 4);
  }
  if (m.glow !== null) {
    const { from, east, south } = m.glow, sx = east ? 1 : -1, sy = south ? 1 : -1, X = from[0] * CELL + 20 + sx * 17, Y = from[1] * CELL + 20 + sy * 17; // 깃발을 가리지 않게 가리키는 귀퉁이에 둔다
    for (const [c, o] of [["#0b1330", 1], ["#8ff0d0", 0]] as const) { g.fillStyle = c; for (let k = 0; k < 8; k++) g.fillRect(X + sx * (k * 2 - 7) - 2 + o, Y + sy * (k * 2 - 7) - 2 + o, 4, 4); for (let k = 0; k < 5; k++) { g.fillRect(X + sx * (8 - k * 2) - 2 + o, Y + sy * 8 - 2 + o, 4, 4); g.fillRect(X + sx * 8 - 2 + o, Y + sy * (8 - k * 2) - 2 + o, 4, 4); } }
  }
}

/** 지도 밖의 해도에 이름을 적을 줄(칸의 위나 아래 금). 먼저 적은 이름과 겹치면 적지 않는다. unit은 칸 하나의 너비(px), fixed는 이미 적은 항구의 이름이다. */
export function placeLabels(places: { id: string; cell: Spot; name: string }[], fixed: { cell: Spot; name: string; line: number }[], unit: number): Map<string, number> {
  const box = (cell: Spot, name: string): { x: number; w: number } => { const w = Math.min(8, nameWidth(name) / unit); return { w, x: Math.min(8 - w / 2, Math.max(w / 2, cell[0] + 0.5)) }; };
  const done = fixed.map((f) => ({ ...box(f.cell, f.name), line: f.line })), out = new Map<string, number>();
  for (const p of places) {
    const b = box(p.cell, p.name), y = p.cell[1];
    // 맨 위와 맨 아래 금에 적으면 제 깃발을 가린다.
    const line = [y + 1, y].find((l) => l > 0 && l < 6 && !done.some((d) => d.line === l && Math.abs(d.x - b.x) < (d.w + b.w) / 2));
    if (line === undefined) continue;
    done.push({ ...b, line });
    out.set(p.id, line);
  }
  return out;
}

const CLEAR = 44; // 다른 섬과 이만큼 떨어지면 지나가는 길로 읽히지 않는다
const BENDS = [0, 50, -50, 80, -80, 110, -110, 145, -145, 180, -180];

/** 두 항구를 잇는 뱃길. 어느 쪽에서 가도 같은 길이다. 사이에 다른 항구가 있으면 휘어 돌아간다. at은 0~1의 자리, d는 SVG의 길. 모두 해도 안의 0~1 자리다. */
export function routeCurve(a: Spot, b: Spot, others: Spot[]): { d: string; at(t: number): Spot } {
  const ax = a[0] * W, ay = a[1] * H, bx = b[0] * W, by = b[1] * H, far = Math.hypot(bx - ax, by - ay) || 1;
  const side = ax < bx || (ax === bx && ay < by) ? 1 : -1; // 거꾸로 가도 같은 쪽으로 휜다
  const curve = (bent: number) => {
    const bend = bent * side;
    const cx = (ax + bx) / 2 - ((by - ay) / far) * bend, cy = (ay + by) / 2 + ((bx - ax) / far) * bend;
    return { cx, cy, at: (t: number): Spot => { const u = 1 - t; return [u * u * ax + 2 * u * t * cx + t * t * bx, u * u * ay + 2 * u * t * cy + t * t * by]; } };
  };
  let best = curve(0), bestRoom = -Infinity;
  for (const bend of BENDS) {
    const c = curve(bend);
    let room = Infinity;
    for (let i = 0; i <= 40; i++) {
      const [x, y] = c.at(i / 40);
      for (const o of others) room = Math.min(room, Math.hypot(x - o[0] * W, y - o[1] * H));
      if (x < 6 || x > W - 6 || y < 6 || y > H - 6) room = Math.min(room, 0);
    }
    if (room > bestRoom + 1e-6) { best = c; bestRoom = room; }
    if (room >= CLEAR) break;
  }
  const f = (n: number): string => n.toFixed(4);
  return {
    d: `M${f(a[0])} ${f(a[1])}Q${f(best.cx / W)} ${f(best.cy / H)} ${f(b[0])} ${f(b[1])}`,
    at: (t) => { const [x, y] = best.at(t); return [x / W, y / H]; },
  };
}

/** 섬 찾기 해도에 적는 항구 이름의 너비(14px 글자). */
export const nameWidth = (name: string): number => Math.ceil(lettersOf(name).reduce((w, c) => w + (c === " " ? 5 : c.length > 1 ? 19 : 13), 4));

/** 탐사판에서 이름이 겹치지 않도록 섬 아래 대신 위에 적을 항구를 고른다. */
export function namesAbove(ports: { id: string; cell: Spot; name: string }[], unit: number): Set<string> {
  const box = ports.map((p) => { const w = Math.min(8, nameWidth(p.name) / unit); return { ...p, w, x: Math.min(8 - w / 2, Math.max(w / 2, p.cell[0] + 0.5)) }; });
  let best = 0, least = Infinity;
  for (let mask = 0; mask < 1 << box.length; mask++) {
    const line = box.map((p, i) => p.cell[1] + ((mask >> i) & 1 ? 0 : 1));
    let cost = 0;
    box.forEach((a, i) => {
      if (line[i] === 0 || line[i] === 6) cost += 3; // 해도의 맨 위와 맨 아래에 적으면 이름이 제 섬을 조금 덮는다
      if ((mask >> i) & 1) cost += 1;
      box.forEach((b, j) => {
        if (i < j && line[i] === line[j] && Math.abs(a.x - b.x) < (a.w + b.w) / 2) cost += 10;
        if (i !== j && (line[i] === b.cell[1] || line[i] === b.cell[1] + 1) && Math.abs(a.x - b.cell[0] - 0.5) < (a.w + 1) / 2) cost += 2; // 다른 섬의 그림을 덮는다
      });
    });
    if (cost < least) { least = cost; best = mask; }
  }
  return new Set(box.filter((_, i) => (best >> i) & 1).map((p) => p.id));
}
