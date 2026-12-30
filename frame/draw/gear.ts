import type { PartId } from "../../shared/schema";

type G = CanvasRenderingContext2D;
/** 부품이 얹히는 자리. belt는 덧댄 판이 덮는 줄(위, 아래), gun은 포 바퀴가 놓이는 바닥의 왼쪽 끝. */
export type Gear = { left: number; right: number; belt: [number, number]; gun: [number, number] };

const dot = (g: G, color: string, x: number, y: number, w = 1, h = 1): void => { g.fillStyle = color; g.fillRect(x, y, w, h); };

/** 판 하나의 색: 바탕, 밝은 윗줄, 어두운 틈, 못. */
const PLATES: Partial<Record<PartId, { base: string; light: string; dark: string; nail: string; w: number; h: number }>> = {
  "plate-oak": { base: "#c98d4a", light: "#efbf78", dark: "#5a3214", nail: "#3a2010", w: 17, h: 4 },
  "plate-iron": { base: "#7f8fa3", light: "#c4d2e0", dark: "#2c3646", nail: "#e6eef6", w: 13, h: 7 },
  "plate-cork": { base: "#d8b483", light: "#f2d9ae", dark: "#8f6a40", nail: "#a67c4c", w: 9, h: 5 },
  "plate-shell": { base: "#2fa58e", light: "#8fe8c8", dark: "#0f4a48", nail: "#d8fff0", w: 14, h: 8 },
  "plate-blue": { base: "#2f6fd0", light: "#9fd0ff", dark: "#12285e", nail: "#ffd23f", w: 21, h: 6 },
};

/** 선체에 덧댄 판. 선체가 있는 칸에만 그려진다. 맨 선체면 아무것도 없다. */
export function drawPlate(g: G, at: Gear, plate: PartId): void {
  const p = PLATES[plate];
  if (p === undefined) return;
  const [top, bottom] = at.belt;
  g.save();
  g.globalCompositeOperation = "source-atop";
  const mid = (at.left + at.right) / 2, half = (at.right - at.left) / 2;
  const lift = (x: number): number => Math.round(((x - mid) / half) ** 2 * 4); // 뱃머리와 고물 쪽이 들린다
  for (let x = at.left; x < at.right; x++) dot(g, p.dark, x, top - 1 - lift(x), 1, bottom - top + 2);
  for (let row = 0, y0 = top; y0 < bottom; row++, y0 += p.h) {
    const h = Math.min(p.h - 1, bottom - y0);
    for (let x = at.left - (row % 2) * Math.floor(p.w / 2); x < at.right; x += p.w) {
      const y = y0 - lift(x + p.w / 2);
      dot(g, p.base, x, y, p.w - 1, h);
      dot(g, p.light, x, y, p.w - 1, 1);
      if (h < 3) continue; // 아래에 조금만 걸친 줄에는 무늬를 넣지 않는다
      if (plate === "plate-shell") { // 등딱지 무늬: 모서리를 깎고 가운데를 밝힌다
        dot(g, p.dark, x, y); dot(g, p.dark, x + p.w - 2, y); dot(g, p.dark, x, y + h - 1); dot(g, p.dark, x + p.w - 2, y + h - 1);
        dot(g, p.light, x + 4, y + 2, p.w - 9, 1); dot(g, p.nail, x + 6, y + 3, 2, 1);
      } else if (plate === "plate-cork") {
        dot(g, p.nail, x + 2, y + 2); dot(g, p.nail, x + 5, y + 1); dot(g, p.dark, x + 6, y + 3);
      } else {
        dot(g, p.nail, x + 1, y + Math.floor(h / 2)); dot(g, p.nail, x + p.w - 3, y + Math.floor(h / 2));
      }
    }
  }
  // 배 밑과 고물 쪽으로 갈수록 어둡다
  for (let x = at.left; x < at.right; x++) for (let k = 0; k < bottom - top + 1; k++) {
    g.globalAlpha = 0.1 + 0.4 * (k / (bottom - top)) + 0.18 * Math.max(0, (mid - x) / half);
    dot(g, "#1a0e14", x, top - lift(x) + k);
  }
  g.restore();
}

/** 포신 하나. 검은 테를 두르고 위에 빛을 넣는다. */
function barrel(g: G, x: number, y: number, w: number, h: number, base: string, light: string, ring: string): void {
  dot(g, "#120c10", x - 1, y - 1, w + 2, h + 2);
  dot(g, base, x, y, w, h); dot(g, light, x, y, w, 1);
  dot(g, ring, x + 2, y, 1, h); dot(g, ring, x + w - 2, y - 1, 2, h + 2);
}
function wheels(g: G, x: number, y: number, w: number): void {
  dot(g, "#120c10", x, y - 4, w, 4); dot(g, "#8a5228", x + 1, y - 4, w - 2, 2);
  for (const k of [x + 1, x + w - 4]) { dot(g, "#120c10", k, y - 3, 3, 3); dot(g, "#c08a4a", k + 1, y - 2); }
}

/** 갑판에 놓인 포. 뱃머리 쪽을 겨눈다. 처음 포는 큰 배에만 보인다. */
export function drawGun(g: G, at: Gear, gun: PartId, large: boolean): void {
  const [x, y] = at.gun;
  if (gun === "gun-plain" && large) { wheels(g, x, y, 9); barrel(g, x, y - 7, 11, 3, "#4a4650", "#8a8894", "#2a2630"); }
  if (gun === "gun-long") { wheels(g, x, y, 11); barrel(g, x - 1, y - 8, 25, 3, "#56708a", "#bcd6ea", "#e8b43c"); }
  if (gun === "gun-chain") {
    wheels(g, x, y, 11); barrel(g, x, y - 9, 14, 5, "#4c4a58", "#9a98ac", "#c8ccd8");
    for (let i = 0; i < 8; i++) dot(g, i % 2 ? "#e4e8f0" : "#7a8090", x + 17 + i, y - 7 + Math.round(Math.sin((i / 7) * Math.PI) * 4), 1, 2); // 두 쇠공을 이은 사슬
    for (const k of [x + 14, x + 24]) { dot(g, "#120c10", k, y - 9, 5, 5); dot(g, "#8088a0", k + 1, y - 8, 3, 3); dot(g, "#e4e8f0", k + 1, y - 8); }
  }
  if (gun === "gun-swivel") for (const k of [x, x + 14]) { // 난간에 세운 나팔 포 둘
    dot(g, "#120c10", k + 3, y - 6, 3, 6); dot(g, "#8a5228", k + 4, y - 6, 1, 6);
    dot(g, "#120c10", k - 1, y - 10, 12, 5); dot(g, "#e0a030", k, y - 9, 8, 3); dot(g, "#ffe28a", k, y - 9, 8, 1);
    dot(g, "#120c10", k + 8, y - 12, 4, 9); dot(g, "#e0a030", k + 8, y - 11, 3, 7); dot(g, "#ffe28a", k + 8, y - 11, 1, 7);
  }
  if (gun === "gun-lamp") { // 등대 렌즈를 얹은 긴 포
    wheels(g, x, y, 11); barrel(g, x - 1, y - 8, 22, 4, "#c9d6e2", "#ffffff", "#e0902c");
    dot(g, "#120c10", x + 2, y - 15, 9, 7); dot(g, "#ffe88a", x + 3, y - 14, 7, 5); dot(g, "#fffbe0", x + 5, y - 13, 3, 3); dot(g, "#e0902c", x + 3, y - 16, 7, 1);
  }
  if (gun === "gun-hook") { // 갈고리를 흩뿌리는 짧고 굵은 포
    wheels(g, x, y, 12); barrel(g, x, y - 10, 13, 6, "#5c3a4a", "#b0808e", "#d8202c");
    for (const [dx, dy] of [[17, -13], [21, -8], [17, -4]]) { dot(g, "#120c10", x + dx - 1, y + dy - 1, 6, 5); dot(g, "#e4e8f0", x + dx, y + dy, 3, 1); dot(g, "#e4e8f0", x + dx + 3, y + dy, 1, 3); dot(g, "#a8b0c0", x + dx + 1, y + dy + 2, 2, 1); }
  }
  if (gun === "gun-star") { // 별똥으로 빚은 포. 포신에 별이 박히고 포구에 별 하나가 반짝인다
    wheels(g, x, y, 12); barrel(g, x - 1, y - 9, 21, 5, "#3b3f86", "#a9b4ff", "#ffd23f");
    for (const [dx, dy] of [[4, -7], [9, -6], [13, -8]]) dot(g, "#fff3b0", x + dx, y + dy);
    const sx = x + 23, sy = y - 7;
    for (const [dx, dy, w, h] of [[-1, -5, 3, 11], [-5, -1, 11, 3], [-3, -3, 7, 7]]) dot(g, "#120c10", sx + dx, sy + dy, w, h);
    for (const [dx, dy, w, h] of [[0, -4, 1, 9], [-4, 0, 9, 1], [-2, -2, 5, 5]]) dot(g, "#ffd23f", sx + dx, sy + dy, w, h);
    dot(g, "#fffbe0", sx - 1, sy - 1, 3, 3);
  }
  if (gun === "gun-red") { wheels(g, x, y, 13); barrel(g, x - 1, y - 10, 19, 6, "#d8202c", "#ff8a7a", "#ffd23f"); dot(g, "#ffd23f", x + 8, y - 10, 1, 6); }
}
