import { dot, glint, noise } from "./life";

type G = CanvasRenderingContext2D;
export type Spot = readonly [number, number];
/** x0, y0, x1, y1 */
export type Box = readonly [number, number, number, number];
type Is = (r: number, g: number, b: number) => boolean;
/** 그림마다 다른 자리(360×405 그림의 픽셀 좌표). 새 그림은 여기에 한 칸을 더하면 움직인다. */
export type Life = {
  /** 하늘과 물이 만나는 줄. */
  horizon: number;
  /** 하늘인 색. above의 선보다 위, keep 밖에서만 찾는다. 없으면 하늘은 그대로 둔다. */
  air?: { is: Is; above?: readonly Spot[]; keep?: readonly Box[]; /** 구름을 떼어 한쪽으로 흘린다. 아니면 천천히 오간다. */ flow?: true };
  water?: { is: Is; keep?: readonly Box[]; top?: number; bottom?: number; /** 물 앞에 드리운 밧줄을 물에서 뺀다. */ ropes?: true };
  /** 걸려 있거나 심긴 것. 가운데가 가장 크게 흔들리고 가장자리는 붙어 있다. */
  sway?: readonly { box: Box; amp: number; speed: number }[];
  /** 노란 불빛이 일렁인다. */
  lights?: true;
  sail?: true;
  smoke?: readonly Spot[];
  glints?: readonly Spot[];
  gulls?: Spot;
  /** 그 그림에만 있는 것. */
  extra?: (g: G, t: number) => void;
};

const sky: Is = (_r, g, b) => g > 175 && b > 155;
const blue: Is = (r, g, b) => b > 95 && b - r > 45 && b >= g;
const any: Is = () => true;

/** 떠오르며 사라지는 작은 빛들. */
function motes(g: G, t: number, n: number, [x0, y0, x1, y1]: Box, color: string, speed: number, size = 2): void {
  g.save();
  for (let i = 0; i < n; i++) {
    const a = (t * speed * (0.7 + noise(i, 4) * 0.6) + noise(i, 1)) % 1;
    g.globalAlpha = Math.sin(a * Math.PI) * 0.9;
    dot(g, color, x0 + noise(i, 2) * (x1 - x0) + Math.sin(t * 1.3 + i * 2) * 4, y1 - a * (y1 - y0), size, size);
  }
  g.restore();
}

/** 등대 불빛. 돌면서 길어졌다 짧아진다. */
function beam(g: G, t: number): void {
  const reach = Math.cos(t * 0.7), len = Math.abs(reach) * 230, side = reach < 0 ? -1 : 1;
  g.save();
  g.globalCompositeOperation = "lighter";
  for (let i = 4; i < len; i += 2) { g.globalAlpha = 0.34 * (1 - i / 240); const h = 2 + Math.round(i * 0.13); dot(g, "#ffe9a0", 239 + side * i, 40 - h / 2, 2, h); }
  g.globalAlpha = 0.25 + 0.5 * Math.abs(Math.sin(t * 0.7)) ** 6;
  for (const k of [5, 9, 14]) dot(g, "#8a7030", 239 - k, 40 - k, k * 2, k * 2);
  g.restore();
}

const PARROTS = ["#e23b2e", "#2f8fe0", "#f2c62e", "#3fb34a"];
/** 가끔 날아가는 앵무새들. */
function parrots(g: G, t: number): void {
  for (let i = 0; i < 4; i++) {
    const p = (t * 0.07 + i * 0.27) % 1, x = i % 2 ? 380 - p * 420 : -20 + p * 420, y = 60 + i * 24 - Math.sin(p * Math.PI) * 40, f = Math.sin(t * 13 + i) > 0 ? -5 : 2, s = i % 2 ? -1 : 1;
    dot(g, "#20202c", x - 5, y - 1, 11, 5); dot(g, PARROTS[i], x - 4, y, 9, 3);
    dot(g, PARROTS[(i + 1) % 4], x - 2, y + f, 4, 5); dot(g, "#f7e7c0", x + s * 5, y, 2, 2); dot(g, PARROTS[(i + 2) % 4], x - s * 9, y + 1, 5, 2);
  }
}

/** 꽃밭 사이를 헤엄치는 물고기 떼. */
function fishes(g: G, t: number): void {
  for (let i = 0; i < 7; i++) {
    const s = i % 3 === 0 ? -1 : 1, span = 420, x = (((s * t * (9 + (i % 4) * 3) + noise(i, 7) * span) % span) + span) % span - 30, y = 226 + noise(i, 8) * 60 + Math.sin(t * 1.4 + i) * 4;
    dot(g, "#ff9a3c", x - 3, y, 7, 3); dot(g, "#ffd27a", x - 2, y + 2, 5, 1); dot(g, "#e8652a", x - s * 6, y + (Math.sin(t * 9 + i) > 0 ? -1 : 0), 3, 4); dot(g, "#20202c", x + s * 2, y, 1, 1);
  }
}

/** 옆으로 천천히 흐르는 안개 띠. 안개 해역의 항구마다 앞을 지나간다. */
function mist(g: G, t: number, ys: readonly number[], color = "#bfe6de"): void {
  g.save();
  ys.forEach((y, n) => {
    const x0 = ((t * (5 + n * 2) * (n % 2 ? -1 : 1) + noise(n, 21) * 560) % 560 + 560) % 560 - 180;
    for (let k = 0; k < 9; k++) { // 끝으로 갈수록 가늘고 옅은 줄을 포갠다
      const w = 180 - Math.abs(k - 4) * 32 + noise(n, k) * 24, x = Math.round(x0 + (180 - w) / 2 + Math.sin(t * 0.4 + k + n) * 5);
      g.globalAlpha = 0.17 - Math.abs(k - 4) * 0.025;
      dot(g, color, x, y + k * 3, w, 3); dot(g, color, x + w * 0.2, y + k * 3 - 1, w * 0.5, 4);
    }
  });
  g.restore();
}

/** 문이나 창에서 번지는 빛. 숨 쉬듯 밝아졌다 어두워진다. */
function halo(g: G, t: number, x: number, y: number, r: number, color: string, speed = 1.4): void {
  g.save();
  g.globalCompositeOperation = "lighter";
  for (const k of [1, 0.7, 0.4]) { const q = Math.round(r * k); g.globalAlpha = 0.1 + 0.05 * Math.sin(t * speed + k); dot(g, color, x - q, y - q * 0.7, q * 2, q * 1.4); dot(g, color, x - q * 0.7, y - q, q * 1.4, q * 2); }
  g.restore();
}

/** 비스듬히 내리는 가랑비. */
function rain(g: G, t: number): void {
  g.save();
  for (let i = 0; i < 70; i++) {
    const clock = t * (1 + noise(i, 2) * 0.5) + noise(i, 1), y = (clock % 1) * 430 - 14, x = noise(i, Math.floor(clock) + 7) * 440 - y * 0.18;
    g.globalAlpha = 0.18 + noise(i, 3) * 0.2;
    for (let k = 0; k < 4; k++) dot(g, "#c4d8cd", x - k * 0.6, y + k * 3, 1, 3);
  }
  g.restore();
}

/** 훨훨 날아다니는 편지들. */
function letters(g: G, t: number): void {
  for (let i = 0; i < 9; i++) {
    const p = (t * 0.05 * (0.7 + noise(i, 5) * 0.6) + noise(i, 1)) % 1, x = -12 + p * 384, y = 70 + noise(i, 2) * 170 + Math.sin(p * 9 + i) * 16, up = Math.sin(t * 8 + i * 2) > 0;
    dot(g, "#26405e", x - 1, y - 1, 11, 7); dot(g, "#ffffff", x, y, 9, 5); dot(g, "#b9c8dc", x + 1, y + (up ? 1 : 3), 7, 1); dot(g, "#e0503c", x + 4, y + 2, 1, 1);
  }
}

const teal: Is = (r, g, b) => g - r > 14 && b - r > 14 && r < 90;

/** 먼 바다의 비취색 물과 크림색 하늘. */
const jade: Is = (r, g, b) => g - r > 34 && g > b && b > 62 && r < 150;
const cream: Is = (r, g, b) => r + g + b > 520;

/** 꺾은 길을 따라 흘러내리는 알갱이: 모래와 물길. */
function falls(g: G, t: number, n: number, path: readonly Spot[], wide: number, colors: readonly string[]): void {
  for (let i = 0; i < n; i++) {
    const u = ((t * (0.34 + noise(i, 2) * 0.2) + noise(i, 1)) % 1) * (path.length - 1), k = Math.floor(u), [ax, ay] = path[k], [bx, by] = path[k + 1], f = u - k;
    dot(g, colors[i % colors.length], ax + (bx - ax) * f + (noise(i, 3) - 0.5) * wide, ay + (by - ay) * f, 1 + (i % 2), 2 + (i % 3));
  }
}

/** 떠가는 작은 구름 한 송이. */
function puff(g: G, x: number, y: number, r: number, alpha: number): void {
  g.save();
  g.globalAlpha = Math.max(0, alpha) * 0.9;
  for (const [dx, dy, k] of [[-0.8, 0.3, 0.7], [0.8, 0.3, 0.7], [0, 0, 1]] as const) for (let q = -r * k; q < r * k; q += 2) { const w = Math.sqrt(Math.max(0, (r * k) ** 2 - q * q)); dot(g, q > r * 0.3 ? "#dfe9d8" : "#fffdf0", x + dx * r - w, y + dy * r + q * 0.8, w * 2, 2); }
  g.restore();
}

const TUNE = ["#2b3a55", "#8a4b2a", "#2f6d6a"];
/** 둥실 떠오르는 음표. */
function note(g: G, x: number, y: number, i: number): void {
  const c = TUNE[i % TUNE.length];
  dot(g, c, x, y, 6, 4); dot(g, c, x + 5, y - 11, 2, 13);
  if (i % 2) { dot(g, c, x + 7, y - 11, 4, 2); dot(g, c, x + 10, y - 9, 2, 3); } else { dot(g, c, x + 5, y - 13, 12, 3); dot(g, c, x + 15, y - 11, 2, 12); dot(g, c, x + 10, y - 1, 6, 4); }
}

export const LIFE: Record<string, Life> = {
  "port-glass": {
    horizon: 219, air: { is: sky, flow: true }, water: { is: blue, ropes: true }, lights: true, sail: true, gulls: [118, 150],
    smoke: [[209, 170], [257, 206], [330, 80]],
    glints: [[210, 226], [221, 219], [228, 247], [245, 241], [262, 231], [265, 215], [287, 228], [305, 241], [302, 219], [225, 158], [279, 88]],
  },
  "port-net": {
    horizon: 234, air: { is: sky }, water: { is: (r, g, b) => b > 140 && b - r > 45 && b >= g }, gulls: [185, 100],
    sway: [{ box: [82, 112, 288, 246], amp: 3, speed: 1.1 }],
    glints: [[205, 175], [178, 207], [240, 166], [128, 161], [278, 141], [183, 221], [218, 197], [141, 176], [255, 143]],
  },
  "port-tea": {
    horizon: 212, air: { is: sky }, water: { is: blue, ropes: true }, lights: true, sail: true, gulls: [70, 130],
    smoke: [[198, 134], [206, 131], [226, 134], [234, 130], [242, 133]],
  },
  "port-rope": {
    horizon: 250, air: { is: sky, above: [[0, 85], [60, 98], [75, 104], [90, 128], [150, 128], [160, 112], [225, 106], [240, 80], [300, 34], [360, 0]] }, water: { is: blue, ropes: true }, gulls: [100, 125],
    sway: [{ box: [0, 212, 154, 268], amp: 2.2, speed: 1.3 }, { box: [160, 110, 232, 266], amp: 3, speed: 1 }],
    smoke: [[297, 204], [324, 60]],
  },
  "port-salt": {
    horizon: 190, air: { is: sky, above: [[0, 189], [100, 189], [115, 172], [150, 138], [170, 128], [195, 128], [215, 100], [240, 66], [270, 58], [300, 72], [320, 56], [360, 18]] }, water: { is: blue, ropes: true }, sail: true, gulls: [90, 120],
    sway: [{ box: [205, 290, 360, 352], amp: 2.2, speed: 1.2 }],
    smoke: [[346, 50]],
    glints: [[275, 74], [262, 95], [176, 145], [152, 168], [128, 202], [252, 176], [243, 192], [222, 218], [205, 240], [285, 82], [120, 246]],
  },
  "port-lamp": {
    horizon: 238, water: { is: (r, g, b) => b > 70 && b - r > 66 && b > g }, lights: true,
    glints: [[40, 60], [96, 34], [140, 96], [60, 130], [20, 180], [150, 24], [110, 160]], extra: beam,
  },
  "find-clock": {
    horizon: 288, air: { is: (r, g, b) => r + g + b > 400 }, water: { is: any, keep: [[58, 288, 252, 340]] }, gulls: [215, 55],
    glints: [[220, 142], [232, 160], [215, 176], [205, 158]],
  },
  "find-door": {
    horizon: 261, air: { is: any, keep: [[77, 118, 237, 261]] },
    water: { is: any, keep: [[93, 261, 229, 310], [86, 310, 234, 319], [102, 319, 200, 324], [120, 324, 172, 332]] },
    extra: (g, t) => { halo(g, t, 170, 197, 34, "#6a4a18"); halo(g, t, 226, 210, 16, "#6a4a18"); rain(g, t); },
  },
  "find-garden": {
    horizon: 163, air: { is: any }, water: { is: any, bottom: 211 },
    sway: [{ box: [0, 214, 190, 520], amp: 4, speed: 1.1 }, { box: [170, 214, 360, 520], amp: 4, speed: 0.9 }],
    extra: (g, t) => {
      g.save(); // 물속으로 드는 빛살
      g.globalCompositeOperation = "lighter";
      for (let i = 0; i < 5; i++) { g.globalAlpha = 0.09 + 0.08 * Math.sin(t * 0.9 + i * 1.8); for (let y = 212; y < 372; y += 2) dot(g, "#8affe0", 180 + (i - 2) * (y - 190) * 0.42 + Math.sin(t * 0.4 + i) * 6, y, 5 + (y - 212) * 0.09, 2); }
      g.restore();
      fishes(g, t);
      motes(g, t, 26, [10, 214, 350, 380], "#d8fff4", 0.13);
    },
  },
  "find-kitchen": {
    horizon: 190, air: { is: any, keep: [[52, 100, 335, 190]] }, water: { is: any, keep: [[32, 188, 345, 384]] }, lights: true,
    smoke: [[124, 214], [132, 212], [139, 215], [247, 232], [213, 238]],
    glints: [[57, 178], [110, 165], [60, 213], [222, 178], [232, 232], [262, 240], [228, 248]],
    extra: (g, t) => { motes(g, t, 16, [160, 225, 196, 300], "#ffb84a", 0.55); motes(g, t, 7, [120, 255, 142, 300], "#ff8a3a", 0.6); },
  },
  "find-library": {
    horizon: 250, air: { is: (_r, g, b) => g > 140 && b > 190 }, water: { is: any, top: 366 },
    sway: [{ box: [-20, 0, 158, 150], amp: 4, speed: 1.2 }, { box: [225, 10, 390, 150], amp: 4, speed: 1 }, { box: [-30, 125, 72, 250], amp: 3, speed: 1.4 }],
    extra: parrots,
  },
  "find-stairs": {
    horizon: 265, air: { is: (_r, _g, b) => b > 165 }, water: { is: blue }, gulls: [90, 170],
    extra: (g, t) => { for (let i = 0; i < 9; i++) { const p = (t * 0.06 + i / 9) % 1, y = 385 - p * 325, wide = 8 + (y - 60) * 0.2; glint(g, 183 + (noise(i, 3) - 0.5) * wide * 1.6, y, (p * 9 + i * 0.3) % 1, 4); } motes(g, t, 20, [120, 40, 245, 390], "#fff0b8", 0.09); },
  },
  "find-whale": {
    horizon: 297, air: { is: (r, _g, b) => b > 165 && b >= r, keep: [[84, 24, 290, 297]] }, water: { is: blue }, gulls: [285, 95],
    extra: (g, t) => { for (let i = 0; i < 22; i++) { const p = (t * 0.075 * (0.7 + noise(i, 5) * 0.6) + noise(i, 1)) % 1; dot(g, i % 3 ? "#f79ac0" : "#ffd3e2", ((noise(i, 2) * 380 + p * 90 + Math.sin(t * 1.5 + i) * 7) % 380) - 10, 60 + p * 285, 3, 2); } }, // 뼈 사이로 지는 꽃잎
  },
  "find-moon": {
    horizon: 296, air: { is: (r, _g, b) => b - r > 35, above: [[0, 118], [50, 138], [105, 160], [170, 185], [235, 165], [300, 142], [360, 110]], keep: [[100, 0, 256, 136]] }, water: { is: (r, _g, b) => b - r > 26 },
    sway: [{ box: [38, 146, 166, 330], amp: 6, speed: 1.1 }, { box: [205, 136, 332, 330], amp: 6, speed: 0.95 }],
    glints: [[20, 24], [60, 14], [84, 40], [276, 20], [310, 14], [66, 66], [270, 60], [345, 8]],
  },
  // ── 안개 해역 ──
  "port-dark": {
    horizon: 256, water: { is: teal, ropes: true }, lights: true, smoke: [[186, 8]],
    glints: [[116, 262], [176, 268], [232, 262], [243, 128], [250, 152], [203, 250]], extra: (g, t) => mist(g, t, [70, 176, 236]),
  },
  "port-candle": {
    horizon: 286, water: { is: teal }, lights: true,
    extra: (g, t) => { motes(g, t, 30, [6, 70, 354, 282], "#ffd27a", 0.1); mist(g, t, [96, 206], "#cfeedd"); },
  },
  "port-wreck": {
    horizon: 268, water: { is: teal, ropes: true }, lights: true, smoke: [[168, 146]],
    glints: [[286, 244], [300, 240], [320, 166], [256, 182], [340, 196]], extra: (g, t) => mist(g, t, [90, 190, 244]),
  },
  "port-diver": {
    horizon: 284, water: { is: teal }, lights: true, smoke: [[122, 128], [272, 72]],
    extra: (g, t) => { mist(g, t, [60, 124, 226]); motes(g, t, 12, [20, 296, 340, 396], "#bff4ec", 0.22); }, // 물 밑에서 오르는 숨방울
  },
  "port-buoy": {
    horizon: 284, water: { is: teal, ropes: true }, lights: true, smoke: [[122, 132]], gulls: [230, 60],
    sway: [{ box: [60, 238, 118, 312], amp: 2.4, speed: 1.3 }, { box: [126, 246, 232, 306], amp: 2.6, speed: 1.6 }],
    extra: (g, t) => mist(g, t, [70, 130, 214]),
  },
  "port-shine": {
    horizon: 288, water: { is: teal },
    glints: [[72, 18], [52, 100], [90, 100], [48, 134], [112, 130], [78, 220], [146, 198], [24, 66]],
    extra: (g, t) => mist(g, t, [150, 236], "#e4f4f2"),
  },
  "find-turtle": {
    horizon: 236, air: { is: any, above: [[0, 200], [50, 190], [100, 140], [200, 120], [280, 140], [320, 190], [360, 230]], keep: [[50, 120, 320, 236]] }, water: { is: (r, g, b) => g > 120 && g - r > 20 && b > 110 }, gulls: [250, 60],
    extra: (g, t) => { const p = (t * 0.25) % 1; for (let i = 0; i < 3; i++) glint(g, 52 - i * 7, 232 - p * 26 - i * 5, (p + i * 0.2) % 1, 5); mist(g, t, [206, 268], "#e6f7ea"); }, // 콧김
  },
  "find-station": {
    horizon: 222, air: { is: any, keep: [[106, 136, 264, 222]] },
    // 승강장과 선로는 아래로 갈수록 넓다
    water: { is: any, keep: [[117, 220, 250, 252], [103, 252, 264, 285], [86, 285, 279, 322], [78, 322, 288, 342], [60, 342, 302, 362], [42, 362, 320, 384], [34, 384, 336, 405]] }, lights: true,
    extra: (g, t) => { halo(g, t, 124, 216, 16, "#6a4a18"); halo(g, t, 222, 218, 20, "#8a6020"); mist(g, t, [186, 300], "#c6d4de"); },
  },
  "find-theater": {
    horizon: 296, water: { is: any, top: 312 }, lights: true,
    extra: (g, t) => { halo(g, t, 200, 236, 52, "#2a5a78", 0.9); motes(g, t, 18, [110, 150, 270, 260], "#a8f0ff", 0.14); motes(g, t, 10, [116, 250, 268, 270], "#ffd27a", 0.4); },
  },
  "find-loom": {
    horizon: 290, air: { is: any, above: [[0, 200], [80, 60], [270, 50], [360, 200]] }, water: { is: any, keep: [[70, 288, 290, 352]] },
    sway: [{ box: [118, 130, 244, 290], amp: 3.4, speed: 1.3 }, { box: [88, 226, 110, 272], amp: 2.6, speed: 2.1 }],
    extra: (g, t) => { for (let i = 0; i < 16; i++) { const p = (t * 0.09 + i / 16) % 1; g.save(); g.globalAlpha = (1 - p) * 0.5; dot(g, "#ffffff", 180 + p * 190 + Math.sin(p * 7 + i) * 9, 128 - p * 96 + Math.sin(i + t) * 5, 26 - p * 12, 3); g.restore(); } },
  },
  "find-giant": {
    horizon: 218, air: { is: (r, _g, b) => b > 150 && b - r > 20, above: [[0, 170], [90, 60], [170, 60], [180, 110], [270, 150], [360, 200]] }, water: { is: blue, top: 236 },
    glints: [[104, 292], [150, 298], [210, 292], [184, 286], [266, 288]],
    extra: (g, t) => { // 코를 골 때마다 입에서 나오는 안개
      const breath = (t * 0.28) % 1;
      g.save();
      for (let i = 0; i < 12; i++) { const p = Math.max(0, breath * 1.5 - i * 0.04), r = 5 + p * 22; if (p <= 0 || p >= 1) continue; g.globalAlpha = (1 - p) * 0.5; dot(g, "#ffffff", 146 - p * 70 - noise(i, 1) * 14 - r / 2, 176 - p * 110 + noise(i, 2) * 16 - r / 2, r, r * 0.8); }
      g.restore();
    },
  },
  "find-post": {
    horizon: 222, air: { is: any, keep: [[60, 120, 310, 222]] }, water: { is: any, keep: [[50, 220, 326, 312]] }, lights: true, smoke: [[208, 136]],
    extra: (g, t) => { halo(g, t, 178, 218, 22, "#8a5a1c"); letters(g, t); },
  },
  "find-carousel": {
    horizon: 296, air: { is: any, above: [[0, 200], [50, 130], [170, 40], [190, 40], [310, 130], [360, 200]] }, water: { is: any, top: 300 }, lights: true,
    extra: (g, t) => {
      for (let i = 0; i < 26; i++) { const lit = (Math.floor(t * 5) + i) % 4; dot(g, lit === 0 ? "#fff8d0" : "#c47a1c", 56 + i * 10, 138 + Math.abs(i - 12.5) * -0.6, lit === 0 ? 3 : 2, lit === 0 ? 3 : 2); } // 돌아가는 불빛
      motes(g, t, 18, [60, 150, 306, 292], "#ffcf6a", 0.18); halo(g, t, 180, 210, 90, "#5a2a18", 0.8);
    },
  },
  "find-upside": {
    horizon: 212, water: { is: (r, _g, b) => b > 150 && r < 150 }, gulls: [250, 90],
    sway: [{ box: [90, 214, 292, 390], amp: 3.2, speed: 1.2 }],
    glints: [[150, 236], [200, 262], [186, 330], [236, 230], [172, 300]], extra: (g, t) => mist(g, t, [120, 186], "#ffffff"),
  },
  "find-belfry": {
    horizon: 196, air: { is: any, keep: [[140, 20, 222, 196]] }, water: { is: any, top: 190, bottom: 200, keep: [[140, 180, 222, 210]] }, gulls: [70, 130],
    sway: [{ box: [150, 236, 212, 302], amp: 2.4, speed: 1.5 }, { box: [66, 236, 148, 366], amp: 5, speed: 0.9 }, { box: [212, 240, 290, 362], amp: 5, speed: 1.1 }],
    extra: (g, t) => motes(g, t, 26, [20, 216, 340, 390], "#c8fff0", 0.16),
  },
  "find-cats": {
    horizon: 250, air: { is: any, keep: [[100, 20, 240, 250]] }, water: { is: blue, top: 256 }, lights: true, gulls: [290, 70],
    extra: (g, t) => halo(g, t, 178, 78, 34, "#8a6a24", 1),
  },
  // ── 꿈의 마지막 장면 ──
  "last-trade": { horizon: 190, water: { is: (r, _g, b) => b - r > 24, top: 192 }, lights: true, gulls: [150, 60], glints: [[62, 118], [181, 146], [340, 202], [303, 132], [95, 130]] },
  "last-promise": {
    horizon: 202, water: { is: (r, _g, b) => b - r > 60, top: 204, bottom: 264 },
    glints: [[40, 30], [96, 52], [152, 20], [217, 121], [300, 44], [330, 88], [25, 147], [262, 26]],
    extra: (g, t) => { motes(g, t, 18, [168, 96, 198, 240], "#ffb84a", 0.32); motes(g, t, 8, [160, 60, 206, 220], "#ff7a2a", 0.22, 1); },
  },
  "last-fleet": {
    horizon: 239, water: { is: any, top: 270, keep: [[0, 322, 122, 405], [208, 318, 360, 405], [30, 276, 90, 318], [256, 290, 360, 318]] }, gulls: [70, 90],
    sway: [{ box: [172, 28, 204, 54], amp: 2, speed: 2 }], smoke: [[300, 168]],
  },
  // ── 지도 밖 ──
  "port-starnet": {
    horizon: 187, water: { is: blue, keep: [[256, 258, 360, 405], [196, 187, 360, 250]] }, lights: true,
    glints: [[40, 26], [92, 58], [18, 84], [150, 20], [212, 44], [258, 62], [120, 158], [148, 144], [216, 122], [286, 108], [190, 180], [284, 276], [326, 296]],
  },
  "port-dewfall": {
    horizon: 206, air: { is: (_r, _g, b) => b > 205, above: [[0, 120], [100, 112], [140, 100], [230, 60], [280, 30], [360, 6]] }, water: { is: blue, top: 210 }, gulls: [70, 80],
    sway: [{ box: [130, 104, 222, 186], amp: 2, speed: 0.9 }, { box: [196, 100, 316, 194], amp: 2.4, speed: 0.8 }],
    glints: [[202, 206], [246, 208], [284, 212], [318, 200], [228, 176]],
    extra: (g, t) => { for (let i = 0; i < 9; i++) { const p = (t * (0.5 + noise(i, 2) * 0.3) + noise(i, 1)) % 1, x = 190 + i * 16; if (p < 0.6) dot(g, "#eaffff", x, 180 + (p / 0.6) ** 2 * 22, 2, 3); else if (p < 0.72) { dot(g, "#ffffff", x - 2, 202, 6, 1); } } }, // 돛천 끝에서 떨어지는 이슬
  },
  "port-dawnstep": {
    horizon: 210, air: { is: (r) => r > 225, above: [[0, 206], [150, 200], [170, 150], [186, 100], [200, 40], [226, 18], [250, 12], [280, 18], [304, 40], [316, 56], [360, 40]] }, water: { is: blue, top: 214, keep: [[236, 200, 304, 276]] }, gulls: [80, 90],
    extra: (g, t) => { motes(g, t, 34, [150, 60, 270, 236], "#fff6c8", 0.12); }, // 문에서 쏟아지는 첫 햇살
  },
  "find-rapids": {
    horizon: 238, air: { is: (r, _g, b) => b > 200 && r > 120, above: [[0, 236], [130, 236], [180, 200], [210, 160], [250, 140], [360, 100]], keep: [[130, 60, 300, 238]] }, water: { is: (r, _g, b) => b - r > 40 }, gulls: [70, 130],
    extra: (g, t) => {
      const foam = ["#ffffff", "#c8f4ff", "#8fe4ff"] as const; // 아래에서 위로 거슬러 오르는 물
      falls(g, t, 70, [[190, 396], [170, 330], [164, 286], [190, 240], [222, 186], [252, 120], [262, 60]], 16, foam); falls(g, t, 46, [[70, 380], [120, 320], [158, 272], [196, 226], [230, 168]], 10, foam); falls(g, t, 46, [[330, 392], [250, 340], [190, 280], [200, 226], [236, 160]], 10, foam);
      for (let i = 0; i < 6; i++) { const p = (t * 0.12 + i / 6) % 1, x = 210 + p * 60 + Math.sin(t * 2 + i * 2) * 12, y = 220 - p * 210; g.save(); g.globalAlpha = Math.sin(p * Math.PI); dot(g, "#2f7d2a", x, y, 5, 2); dot(g, "#6cc04a", x + 1, y - 1, 4, 2); g.restore(); }
    },
  },
  "find-sandbar": {
    horizon: 137, air: { is: any }, water: { is: (_r, _g, b) => b > 150, top: 139 }, gulls: [90, 60],
    sway: [{ box: [60, 160, 320, 440], amp: 3, speed: 0.6 }], // 조금씩 걷는다
    glints: [[46, 322], [84, 328], [70, 378], [106, 372], [98, 306], [160, 300], [176, 264], [128, 286]],
  },
  "find-paperbay": {
    horizon: 140, air: { is: (_r, _g, b) => b > 130, above: [[0, 38], [50, 60], [90, 104], [112, 136], [238, 138], [270, 96], [310, 74], [360, 44]] }, water: { is: (r, _g, b) => b - r > 20, top: 142 },
    sway: [{ box: [44, 208, 180, 330], amp: 3, speed: 1.3 }, { box: [150, 200, 316, 326], amp: 3, speed: 1.1 }, { box: [66, 286, 190, 400], amp: 3, speed: 1.5 }, { box: [156, 290, 300, 404], amp: 3, speed: 1.2 }],
  },
  "find-shadow": {
    horizon: 183, air: { is: any, keep: [[106, 90, 264, 183]] }, water: { is: (r, _g, b) => b - r > 40, top: 186, keep: [[104, 180, 264, 200]] }, gulls: [292, 66],
    sway: [{ box: [126, 86, 238, 186], amp: 2.6, speed: 1 }], glints: [[76, 330], [60, 362], [300, 300], [318, 350], [286, 226]],
  },
  "find-echo": {
    horizon: 257, air: { is: (r, _g, b) => b > 170 || r > 240, above: [[0, 0], [104, 0], [128, 90], [146, 180], [152, 256], [226, 256], [240, 120], [264, 0], [360, 0]] }, water: { is: (r, _g, b) => b > r, keep: [[0, 0, 146, 405], [234, 0, 360, 405]] },
    extra: (g, t) => { // 두 벽 사이를 오가며 번지는 소리
      for (let n = 0; n < 5; n++) { const p = (t * 0.16 + n / 5) % 1, r = 6 + p * 60, side = n % 2; g.save(); g.globalAlpha = Math.sin(p * Math.PI) * 0.55; for (let a = -1.1; a < 1.1; a += 3 / r) { const x = side ? 232 - Math.cos(a) * r : 146 + Math.cos(a) * r, y = 150 + n * 14 + Math.sin(a) * r; if (x > 110 + y * 0.2 && x < 262 - y * 0.15) dot(g, "#fff3e6", x, y, 2, 2); } g.restore(); }
    },
  },
  "find-moonpool": {
    horizon: 185, air: { is: any, keep: [[122, 0, 240, 185]] }, water: { is: (r, _g, b) => b - r > 30, top: 188, keep: [[42, 232, 320, 336]] },
    glints: [[40, 48], [66, 30], [296, 40], [316, 54], [92, 268], [118, 252], [268, 266]],
    extra: (g, t) => { motes(g, t, 40, [104, 20, 258, 284], "#ffffff", 0.14); motes(g, t, 16, [120, 60, 240, 280], "#dfe8ff", 0.1, 3); },
  },
  "last-chart": {
    horizon: 214, water: { is: (_r, _g, b) => b > 60, top: 226, keep: [[72, 214, 282, 318]] }, lights: true,
    glints: [[62, 60], [102, 128], [146, 36], [214, 92], [262, 150], [292, 40], [30, 110], [334, 86], [186, 160]],
    extra: (g, t) => {
      for (let i = 0; i < 12; i++) { // 별이 내려와 물에 닿고, 닿은 자리마다 물무늬가 퍼진다
        const p = (t * (0.09 + noise(i, 2) * 0.05) + noise(i, 1)) % 1, side = i % 2, x = side ? 286 + noise(i, 3) * 66 : 8 + noise(i, 3) * 66, end = 250 + noise(i, 4) * 130;
        if (p < 0.7) { const y = (p / 0.7) * end; dot(g, "#b98a3a", x, y - 16, 1, 3); dot(g, "#e0b04e", x, y - 11, 1, 3); dot(g, "#ffd97a", x - 3, y, 7, 1); dot(g, "#ffd97a", x, y - 3, 1, 7); dot(g, "#ffffff", x - 1, y - 1, 3, 3); }
        else { const q = (p - 0.7) / 0.3, r = 3 + q * 26; g.save(); g.globalAlpha = (1 - q) * 0.9; for (let a = 0; a < Math.PI * 2; a += 3 / r) dot(g, "#ffe9a8", x + Math.cos(a) * r, end + Math.sin(a) * r * 0.3, 2, 1); g.restore(); }
      }
      halo(g, t, 180, 274, 28, "#8a4a14", 2.2); motes(g, t, 16, [170, 214, 192, 282], "#ffb84a", 0.35);
    },
  },
  // ── 먼 바다 ──
  "port-cloud": {
    horizon: 240, air: { is: cream, above: [[0, 226], [90, 222], [140, 190], [170, 118], [200, 128], [222, 160], [262, 130], [330, 56], [360, 12]] }, water: { is: jade }, gulls: [70, 150],
    sway: [{ box: [196, 176, 262, 236], amp: 2.4, speed: 0.9 }, { box: [270, 112, 336, 146], amp: 2.4, speed: 0.8 }],
    extra: (g, t) => { for (let i = 0; i < 4; i++) { const p = (t * 0.035 + i / 4) % 1; puff(g, 236 - p * 210 + Math.sin(t * 0.6 + i) * 5, 196 - p * 96 - i * 9, 9 + (i % 2) * 4, Math.sin(p * Math.PI)); } }, // 나무에서 떨어져 나온 구름 송이
  },
  "port-dune": {
    horizon: 244, air: { is: cream, above: [[0, 236], [56, 236], [96, 210], [236, 138], [320, 84], [360, 50]] }, water: { is: jade }, gulls: [90, 110],
    glints: [[176, 206], [200, 180], [226, 230], [156, 240], [262, 200], [214, 262]],
    extra: (g, t) => { falls(g, t, 46, [[250, 172], [240, 206], [226, 232]], 9, ["#ffe9a8", "#ffd061", "#fff6d2"]); falls(g, t, 40, [[288, 248], [284, 288], [270, 324]], 8, ["#ffe9a8", "#ffd061", "#fff6d2"]); }, // 흘러내리는 모래
  },
  "port-flat": {
    horizon: 228, air: { is: cream, above: [[0, 220], [140, 218], [190, 186], [250, 134], [310, 96], [360, 24]] }, water: { is: jade }, gulls: [110, 120],
    sway: [{ box: [226, 226, 330, 296], amp: 1.8, speed: 1.6 }], // 널어 둔 장화
    glints: [[60, 300], [128, 344], [210, 300], [246, 330], [90, 262], [180, 378], [40, 372]],
  },
  "port-lock": {
    horizon: 224, air: { is: cream, above: [[0, 220], [100, 214], [170, 140], [240, 90], [300, 50], [360, 14]] }, water: { is: jade, top: 280 }, smoke: [[291, 64]],
    extra: (g, t) => {
      const foam = ["#eafff6", "#a9f0dd", "#7fdcc4"] as const;
      falls(g, t, 60, [[237, 118], [226, 150], [214, 164], [208, 200], [190, 222], [170, 236], [168, 256], [148, 280]], 5, foam);
      motes(g, t, 14, [134, 268, 214, 292], "#f2fffa", 0.5);
    },
  },
  "port-mill": {
    horizon: 242, air: { is: cream, above: [[0, 238], [110, 234], [150, 186], [215, 120], [262, 92], [300, 60], [345, 44], [360, 40]] }, water: { is: jade }, gulls: [60, 90],
    sway: [{ box: [160, 84, 352, 196], amp: 3, speed: 1.7 }], // 풍차에 매단 띠
    extra: (g, t) => { g.save(); for (let i = 0; i < 6; i++) { const p = (t * 0.22 + noise(i, 3)) % 1; g.globalAlpha = Math.sin(p * Math.PI) * 0.7; for (let k = 0; k < 40; k += 2) dot(g, "#ffffff", p * 460 - 80 + k, 70 + i * 26 + Math.sin(k * 0.1 + i + p * 6) * 4, 2, 1); } g.restore(); },
  },
  "port-tree": {
    horizon: 252, water: { is: jade }, lights: true,
    sway: [{ box: [44, 10, 250, 190], amp: 2.6, speed: 0.9 }],
    extra: (g, t) => { motes(g, t, 20, [70, 90, 260, 240], "#ffc24a", 0.12); for (const [x, y, k] of [[105, 192, 0], [201, 185, 1], [208, 117, 2], [132, 206, 3], [213, 230, 4]] as const) halo(g, t + k, x, y, 9, "#8a5a10", 1.8); }, // 송진 등불
  },
  "find-board": {
    horizon: 97, air: { is: any }, water: { is: (r, _g, b) => b - r > 24 }, gulls: [300, 70],
    glints: [[134, 176], [174, 204], [104, 212], [244, 196], [180, 246], [226, 172]],
    extra: (g, t) => { const at = (t * 0.35) % 6, k = Math.floor(at), [x, y] = ([[138, 178], [180, 206], [110, 214], [250, 206], [186, 254], [230, 180]] as const)[k]; halo(g, t, x, y, 26 * Math.sin((at - k) * Math.PI), "#6a5a2a"); }, // 다음에 둘 돌
  },
  "find-crabs": {
    horizon: 240, air: { is: (r, _g, b) => b > 130 && b >= r }, water: { is: (r, _g, b) => b > r, bottom: 280 }, gulls: [60, 60],
    sway: [{ box: [172, 24, 240, 86], amp: 2.6, speed: 2.2 }, { box: [66, 316, 132, 370], amp: 3, speed: 3.1 }, { box: [230, 330, 292, 374], amp: 3, speed: 2.7 }, { box: [270, 306, 312, 362], amp: 2.4, speed: 3.6 }, { box: [312, 294, 344, 316], amp: 3, speed: 2.3 }],
    glints: [[200, 330], [156, 352], [40, 384], [318, 372], [230, 312], [120, 392], [340, 340]],
  },
  "find-crater": {
    horizon: 204, air: { is: any, above: [[0, 204], [80, 204], [110, 196], [180, 188], [250, 196], [290, 204], [360, 204]], keep: [[174, 116, 186, 204]] }, water: { is: (r, _g, b) => b - r > 24 },
    glints: [[222, 262], [214, 274], [238, 286], [180, 262]],
    extra: (g, t) => {
      halo(g, t, 180, 258, 48, "#7a4a10", 1.8); motes(g, t, 34, [128, 120, 240, 262], "#ffe08a", 0.24);
      const p = (t * 0.16) % 1; // 하나 더 떨어지는 별
      if (p < 0.24) { g.save(); for (let k = 0; k < 26; k++) { const u = p / 0.24 - k * 0.012; if (u < 0) break; g.globalAlpha = 1 - k / 26; dot(g, k < 3 ? "#ffffff" : "#ffd27a", 352 - u * 164, 40 + u * 158, 3 - k / 13, 3 - k / 13); } g.restore(); }
    },
  },
  "find-keys": {
    horizon: 180, air: { is: any }, water: { is: (r, g, b) => b - r > 12 && g - r > 8 }, gulls: [90, 70],
    sway: [{ box: [20, 270, 82, 350], amp: 3, speed: 2.4 }, { box: [230, 250, 320, 350], amp: 3, speed: 2.1 }],
    extra: (g, t) => { motes(g, t, 22, [20, 190, 310, 310], "#ffd27a", 0.16); for (let i = 0; i < 6; i++) { const p = (t * 0.11 + i / 6) % 1; g.save(); g.globalAlpha = Math.sin(p * Math.PI); note(g, 96 + i * 26 + Math.sin(t * 1.4 + i * 2) * 9, 262 - i * 10 - p * 130, i); g.restore(); } }, // 파도가 치는 가락
  },
  "find-kites": {
    horizon: 352, air: { is: (r, g, b) => r + g + b > 560 }, water: { is: (r, _g, b) => b - r > 24, top: 352 }, gulls: [300, 80],
    sway: [{ box: [74, 10, 182, 350], amp: 4, speed: 1.9 }, { box: [182, 10, 292, 350], amp: 4, speed: 1.7 }],
  },
  "find-nap": {
    horizon: 228, air: { is: any, keep: [[40, 98, 332, 228]] }, water: { is: (r, g, b) => g - r > 26 && b > 44 && g > b },
    sway: [{ box: [30, 80, 342, 268], amp: 3.4, speed: 0.8 }],
    extra: (g, t) => { for (let i = 0; i < 4; i++) { const p = (t * 0.14 + i / 4) % 1, s = 1 + Math.floor(p * 3); g.save(); g.globalAlpha = Math.sin(p * Math.PI); for (const [c, o] of [["#4a5a8a", 1], ["#ffffff", 0]] as const) { const x = 236 + p * 56 + Math.sin(t + i) * 5 + o, y = 150 - p * 110 + o; dot(g, c, x, y, 5 * s, s); dot(g, c, x, y + 4 * s, 5 * s, s); for (let k = 1; k < 4; k++) dot(g, c, x + (4 - k) * s, y + k * s, s, s); } g.restore(); } }, // 코 고는 소리
  },
  "find-orchard": {
    horizon: 226, air: { is: (_r, _g, b) => b > 180 }, water: { is: (r, g, b) => g - r > 20 && b > 62, top: 226 }, gulls: [60, 60],
    sway: [{ box: [54, 104, 326, 262], amp: 3.6, speed: 1.3 }],
    glints: [[125, 170], [146, 172], [152, 194], [188, 198], [222, 156], [212, 178], [281, 210], [140, 214], [222, 216]],
    extra: (g, t) => { g.save(); for (let i = 0; i < 5; i++) { const p = (t * 0.13 + i / 5) % 1, cx = 30 + p * 320, cy = 140 + (i % 3) * 34 + Math.sin(p * 7 + i) * 14; for (let k = 0; k < 22; k++) { g.globalAlpha = Math.sin(p * Math.PI) * (1 - k / 24); const a = t * 3 + i - k * 0.24, r = 13 - k * 0.5; dot(g, "#ffffff", cx + Math.cos(a) * r - k * 0.6, cy + Math.sin(a) * r * 0.8, 2, 2); } } g.restore(); }, // 열매에서 새어 나온 바람
  },
  "find-sock": {
    horizon: 232, air: { is: (r, _g, b) => b > 170 && b - r > 18 }, water: { is: (r, _g, b) => b - r > 40 }, gulls: [180, 70],
    sway: [{ box: [70, 128, 312, 262], amp: 4, speed: 1.4 }, { box: [-40, -30, 150, 150], amp: 3, speed: 1 }, { box: [226, -30, 400, 130], amp: 3, speed: 1.1 }],
  },
  "find-spring": {
    horizon: 141, air: { is: any }, water: { is: (r, _g, b) => b - r > 46 }, gulls: [120, 40],
    sway: [{ box: [56, 136, 160, 226], amp: 5, speed: 1.1 }, { box: [172, 190, 206, 226], amp: 3, speed: 1.4 }, { box: [226, 136, 292, 214], amp: 5, speed: 0.9 }],
    smoke: [[112, 214], [150, 230], [190, 222], [226, 236], [250, 208]],
    glints: [[139, 346], [184, 344], [208, 343], [270, 343], [330, 274], [325, 298], [85, 372]],
  },
  "find-umbrella": {
    horizon: 334, air: { is: (_r, _g, b) => b > 205, keep: [[112, 34, 262, 104]] }, water: { is: (r, _g, b) => b - r > 50, top: 334 }, gulls: [320, 210],
    sway: [{ box: [70, 128, 306, 300], amp: 2.6, speed: 1.2 }, { box: [96, 26, 278, 112], amp: 3, speed: 0.7 }],
    extra: (g, t) => { g.save(); for (let i = 0; i < 40; i++) { const p = (t * (0.9 + noise(i, 2) * 0.5) + noise(i, 1)) % 1; g.globalAlpha = 0.75; dot(g, i % 3 ? "#e4fbff" : "#8fd6f2", 124 + noise(i, 4) * 124, 100 + p * (48 + noise(i, 5) * 30), 1, 5); } g.restore(); },
  },
};
