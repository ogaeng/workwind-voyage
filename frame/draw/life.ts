/** 화면에 생기를 주는 작은 것들: 갈매기, 연기, 반짝임, 돌고래. 모두 시각 t(초)만 보고 그린다. */
type G = CanvasRenderingContext2D;

/** 자리마다 늘 같은 0~1 값. */
export const noise = (i: number, y: number): number => { const q = Math.sin(i * 91.7 + y * 37.3) * 43758.5; return q - Math.floor(q); };
export const dot = (g: G, c: string, x: number, y: number, w = 1, h = 1): void => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h); };

/** 날갯짓하는 갈매기 한 마리. */
export function gull(g: G, x: number, y: number, t: number): void {
  const beat = Math.sin(t * 9), f = Math.sin(t * 0.9) > 0.3 ? 1 : beat > 0.3 ? 3 : beat > -0.3 ? 1 : -2; // 가끔은 날개를 편 채 미끄러진다
  for (const [c, o] of [["#33406b", 1], ["#ffffff", 0]] as const) {
    dot(g, c, x - 1, y + o, 3, 2);
    dot(g, c, x - 4, y - Math.round(f / 2) + o, 3, 1); dot(g, c, x - 7, y - f + o, 3, 1);
    dot(g, c, x + 2, y - Math.round(f / 2) + o, 3, 1); dot(g, c, x + 5, y - f + o, 3, 1);
  }
}

/** 굴뚝 연기. 올라가며 커지고 옅어진다. */
export function smoke(g: G, x: number, y: number, t: number, seed: number): void {
  g.save();
  for (let i = 0; i < 9; i++) {
    const a = (t * 0.13 + i / 9 + seed) % 1, z = 2 + Math.round(a * 5);
    g.globalAlpha = 0.62 * (1 - a) * Math.min(1, a * 8);
    dot(g, "#f2efe6", x + a * 16 + Math.sin(a * 7 + seed * 9 + t * 0.6) * 2.5, y - a * 34, z, z);
  }
  g.restore();
}

/** 네 갈래 반짝임. p는 0~1에서 가장 밝았다가 진다. */
export function glint(g: G, x: number, y: number, p: number, size = 4): void {
  const z = Math.round(Math.sin(p * Math.PI) * size);
  if (z < 1) return;
  g.save();
  g.globalAlpha = 0.9;
  dot(g, "#ffffff", x - z, y, z * 2 + 1, 1); dot(g, "#ffffff", x, y - z, 1, z * 2 + 1);
  if (z > 2) dot(g, "#ffffff", x - 1, y - 1, 3, 3);
  g.restore();
}

/** 물 위로 뛰어오르는 돌고래. p는 뛰기 시작(0)에서 들어가기(1)까지. */
export function dolphin(g: G, x: number, base: number, p: number): void {
  const L = 26, reach = 46, high = 24;
  for (let i = 0; i < L; i++) { // 몸을 뛰는 길을 따라 굽혀 그린다. i=0이 꼬리다.
    const u = p * 1.5 - 0.25 + (i / L - 0.5) * 0.42, y = base - Math.sin(Math.max(-0.2, Math.min(1.2, u)) * Math.PI) * high;
    const f = i / L, r = Math.max(1, Math.round(4.2 * Math.sin(Math.min(1, f * 1.12) * Math.PI) ** 0.7)), X = x + u * reach;
    for (let k = -r; k <= r; k++) if (y + k < base) dot(g, k > r * 0.3 ? "#d6e8f2" : k < 1 - r ? "#24527c" : "#3b7199", X, y + k, 2, 1);
    if (i === 13) for (let k = 0; k < 5; k++) if (y - r - k < base) dot(g, "#24527c", X - k, y - r - k, 4 - (k >> 1), 1);
    if (i < 3) for (const s of [-1, 1]) if (y + s * (4 - i) < base) dot(g, "#24527c", X - 1, y + s * (4 - i), 2, 2);
  }
  for (const [at, X] of [[0.12, x], [0.86, x + reach]] as const) { // 나오고 들어갈 때의 물방울
    const a = (p - at) * 4;
    if (a < 0 || a > 1) continue;
    for (let i = 0; i < 12; i++) { const v = noise(i, 5) - 0.5; dot(g, i % 3 ? "#d5f3f7" : "#ffffff", X + v * 26 * a, base - Math.sin(a * Math.PI) * (4 + noise(i, 6) * 12), 2, 2); }
  }
}
