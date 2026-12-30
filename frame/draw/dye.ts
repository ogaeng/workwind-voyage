import type { PortId } from "../../shared/schema";

/** 물감 하나의 세 색: 그늘, 바탕, 빛. */
type Cloth = readonly [dark: string, base: string, light: string];
/** 돛천의 한 칸이 무슨 색인지. x, y는 그림의 칸이고 u, v는 돛 전체에서의 자리(0~1)다. */
type Dye = (x: number, y: number, u: number, v: number) => Cloth;

const all = (c: Cloth): Dye => () => c;
/** 위에서 아래로 번지는 색. 칸이 섞여 보이게 어긋난 칸은 다음 색을 쓴다. */
const melt = (steps: readonly Cloth[]): Dye => (x, y, _u, v) => {
  const at = Math.min(0.999, Math.max(0, v)) * steps.length - 0.5, i = Math.floor(at), mixed = at - i > ((x + y) % 2 === 0 ? 0.35 : 0.65) ? i + 1 : i;
  return steps[Math.max(0, Math.min(steps.length - 1, mixed))];
};
const mod = (n: number, m: number): number => ((n % m) + m) % m;

const GOLD: Cloth = ["#a8681a", "#f4c03c", "#fff0a4"], CREAM: Cloth = ["#a89478", "#f2e6cc", "#fffaf0"], NIGHT: Cloth = ["#141238", "#2c2a74", "#5a5cb8"], VIOLET: Cloth = ["#2c1650", "#5c3496", "#9c74d4"];
const SKY: Cloth = ["#2c74b8", "#5cb4f0", "#b4e4ff"], CLOUD: Cloth = ["#9cb8d4", "#f0f8ff", "#ffffff"];

/** 항구마다 그곳의 물감 하나. 가까운 바다는 한 색, 안개 해역은 무늬, 먼 바다와 지도 밖은 번지는 색과 그림이다. */
export const DYES: Record<PortId, Dye> = {
  salt: all(["#a05470", "#f0a0b4", "#ffe0e4"]),
  glass: all(["#0e6870", "#30bcbc", "#bcfcf0"]),
  rope: all(["#74480f", "#d0963a", "#f8dc94"]),
  tea: all(["#2a581a", "#70ac3a", "#d4ee88"]),
  lamp: all(["#a43806", "#fc8426", "#ffd484"]),
  net: all(["#14226a", "#3458c4", "#94bcf4"]),
  // 청동에 금빛 빗금
  dark: (x, y) => (mod(x + y, 16) < 4 ? GOLD : ["#0c4840", "#24806c", "#7cd0b0"]),
  // 꿀벌 줄무늬
  candle: (_x, y) => (mod(y, 16) < 7 ? ["#281408", "#54300f", "#906030"] : ["#b06c04", "#fcbc1c", "#fff08c"]),
  // 조각보처럼 엇갈린 네모
  wreck: (x, y) => ((Math.floor(x / 9) + Math.floor(y / 9)) % 2 === 0 ? ["#7c2c1c", "#cc5c3c", "#f4a47c"] : CREAM),
  // 물고기 비늘
  diver: (x, y) => {
    const row = Math.floor(y / 7), dx = mod(x + (row % 2) * 6, 12) - 5.5, dy = mod(y, 7);
    return Math.hypot(dx, dy * 1.1) > 5.6 ? ["#7c64a4", "#c4acec", "#f0e4ff"] : ["#1c6484", "#48b0c8", "#b8f4f4"];
  },
  // 물방울무늬
  buoy: (x, y) => {
    const row = Math.floor(y / 11), dx = mod(x + (row % 2) * 7, 14) - 6.5, dy = mod(y, 11) - 5;
    return dx * dx + dy * dy < 11 ? CREAM : ["#a42c38", "#f4646c", "#ffb8ac"];
  },
  // 거울 조각 같은 마름모
  shine: (x, y) => {
    const d = Math.abs(mod(x, 16) - 7.5) / 8 + Math.abs(mod(y, 20) - 9.5) / 10;
    return d < 0.42 ? CLOUD : d < 0.95 ? ["#5c7494", "#a4bcd8", "#e4f0fc"] : ["#38506c", "#6c8cb0", "#b4cce4"];
  },
  // 파란 하늘과 뭉게구름
  cloud: (x, y, _u, v) => {
    const puff = (cx: number, cy: number, r: number): boolean => { const dx = mod(x - cx + 28, 56) - 28, dy = mod(y - cy + 22, 44) - 22; return dy < 3 && (dx * dx + dy * dy < r * r || (dx - 7) ** 2 + (dy + 1) ** 2 < (r - 2) ** 2 || (dx + 7) ** 2 + dy * dy < (r - 2) ** 2); };
    return puff(12, 20, 7) || puff(40, 42, 6) ? CLOUD : v < 0.5 ? SKY : ["#4c94cc", "#8cd0f8", "#d4f4ff"];
  },
  // 별이 뜬 밤하늘
  dune: (x, y, _u, v) => {
    const sx = mod(x, 17), sy = mod(y + Math.floor(x / 17) * 7, 19), dx = Math.abs(sx - 8), dy = Math.abs(sy - 9);
    if (dx + dy < 2 || (dx === 0 && dy < 4) || (dy === 0 && dx < 4)) return GOLD;
    return melt([NIGHT, NIGHT, VIOLET])(x, y, 0, v);
  },
  tree: melt([["#1c5024", "#4c9c34", "#b4e060"], ["#7c7410", "#dcc42c", "#fff48c"], ["#a84c08", "#f48c1c", "#ffd070"], ["#84141c", "#d83c2c", "#ff9470"]]),
  // 바람개비의 일곱 빛
  mill: (x, y) => ([["#9c1c28", "#ec4848", "#ffa898"], ["#a84c04", "#f8902c", "#ffd488"], ["#a07c04", "#f8d838", "#fffab0"], ["#1c6c34", "#4cbc58", "#b4f49c"], ["#144c9c", "#3c8cec", "#a8d8ff"], ["#4c2484", "#8c58d0", "#d4b0ff"]] as const)[mod(Math.floor((x + y * 0.6) / 9), 6)],
  // 층마다 물거품이 이는 물
  lock: (x, y) => {
    const step = Math.floor(y / 17), top = mod(y, 17) + (Math.sin(x * 0.5 + step * 2) > 0.2 ? 1 : 0);
    return top < 3 ? CLOUD : ([["#0c3870", "#1c64ac", "#64b0e4"], ["#0c5488", "#208cc4", "#80d4f0"], ["#0c6c88", "#30b4c8", "#a4f0ec"]] as const)[step % 3];
  },
  flat: melt([["#341c6c", "#6c3ca8", "#b080dc"], ["#7c1c6c", "#cc4c94", "#fc9cc0"], ["#a83c2c", "#fc7c54", "#ffc49c"], ["#b47408", "#fcc040", "#fff0a0"]]),
  // 남색 바탕에 은빛 그물, 그물코마다 별 하나
  starnet: (x, y) => {
    const a = mod(x + y, 18), b = mod(x - y, 18);
    return (a < 3 && b < 3) ? CREAM : a < 2 || b < 2 ? ["#6878a8", "#a8bce0", "#e4f0ff"] : ["#10143c", "#24306c", "#4c60ac"];
  },
  // 은초록 바탕에 이슬방울
  dewfall: (x, y) => {
    const row = Math.floor(y / 13), dx = mod(x + (row % 2) * 8, 16) - 7.5, dy = mod(y, 13) - 7, r = Math.hypot(dx, dy < 0 ? dy * 0.6 : dy);
    return r < 1.6 ? CLOUD : r < 3.8 ? ["#3c8cac", "#8cdcec", "#e8fcff"] : ["#4c7464", "#94c4ac", "#d8f4e4"];
  },
  // 밤에서 아침으로 넘어가는 하늘
  dawnstep: melt([NIGHT, ["#54306c", "#a05ca8", "#e0a4dc"], ["#a84c6c", "#f48ca4", "#ffd0d4"], ["#c08c44", "#fcdc94", "#fffbe0"]]),
};

const rgb = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
const known = new Map<string, [number, number, number]>();
const rgbOf = (hex: string): [number, number, number] => { let c = known.get(hex); if (c === undefined) known.set(hex, (c = rgb(hex))); return c; };

/** 이어진 칸끼리 묶은 덩이. 칸은 y * w + x로 센다. */
export function lumps(w: number, h: number, on: (i: number) => boolean): number[][] {
  const seen = new Uint8Array(w * h), out: number[][] = [];
  for (let from = 0; from < w * h; from++) {
    if (seen[from] === 1 || !on(from)) continue;
    const lump = [from]; seen[from] = 1;
    for (let k = 0; k < lump.length; k++) {
      const i = lump[k], x = i % w;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < w * h && seen[j] === 0 && on(j)) { seen[j] = 1; lump.push(j); }
    }
    out.push(lump);
  }
  return out;
}

/** 돛천을 물들인다. 천의 밝고 어두움은 남아서 누더기도 줄무늬도 달무늬도 그대로 보인다. cloth: 천인 칸만 알파가 있는 그림. moon: 초승달이 든 돛. 무늬에 묻히지 않게 달은 희게 두고 둘레를 어둡게 두른다. */
export function dyeCloth(cloth: { data: Uint8ClampedArray }, w: number, h: number, dye: Dye, moon = false): void {
  const d = cloth.data, tones: number[] = [];
  let left = w, right = 0, top = h, bottom = 0;
  const tone = (o: number): number => d[o] * 0.35 + d[o + 1] * 0.5 + d[o + 2] * 0.15;
  for (let i = 0; i < w * h; i++) {
    if (d[i * 4 + 3] === 0) continue;
    const x = i % w, y = Math.floor(i / w);
    left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
    tones.push(tone(i * 4));
  }
  if (tones.length === 0) return;
  tones.sort((a, b) => a - b);
  // 가장 어두운 쪽과 밝은 쪽을 이 돛에서 잡는다. 폭풍 돛처럼 통째로 어두운 천도 색이 살아난다.
  const lo = tones[Math.floor(tones.length * 0.06)], hi = Math.max(lo + 40, tones[Math.floor(tones.length * 0.94)]);
  const lit = new Uint8Array(w * h);
  if (moon) for (const lump of lumps(w, h, (i) => d[i * 4 + 3] !== 0 && Math.min(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]) >= 216)) {
    const xs = lump.map((i) => i % w), ys = lump.map((i) => Math.floor(i / w)), room = (Math.max(...xs) - Math.min(...xs) + 1) * (Math.max(...ys) - Math.min(...ys) + 1);
    if (lump.length >= 15 && lump.length >= room * 0.25) for (const i of lump) lit[i] = 1; // 달빛이 길게 스친 줄은 달이 아니다
  }
  for (let i = 0; i < w * h; i++) {
    const o = i * 4;
    if (d[o + 3] === 0) continue;
    const x = i % w, y = Math.floor(i / w);
    if (lit[i] === 1) { d[o] = 255; d[o + 1] = 253; d[o + 2] = 236; continue; }
    const rim = moon && ((x > 0 && lit[i - 1] === 1) || (x < w - 1 && lit[i + 1] === 1) || lit[i - w] === 1 || lit[i + w] === 1);
    const [dark, base, light] = dye(x, y, (x - left) / Math.max(1, right - left), (y - top) / Math.max(1, bottom - top));
    const s = Math.round(Math.min(1, Math.max(0, (tone(o) - lo) / (hi - lo))) * 6) / 6, k = rim ? 0 : 0.18 + s * 0.62; // 도트답게 몇 단계로만
    const [a, b, m] = k < 0.5 ? [rgbOf(dark), rgbOf(base), k / 0.5] : [rgbOf(base), rgbOf(light), (k - 0.5) / 0.5];
    for (let c = 0; c < 3; c++) d[o + c] = Math.round(a[c] + (b[c] - a[c]) * m);
  }
}
