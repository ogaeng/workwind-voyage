import { dot } from "./life";
import { float, type Art } from "./sea";

type Spot = [number, number];
/** 투자한 항구의 물가에 늘어나는 것의 자리. 360×405 그림의 칸이고 y는 물에 닿는 줄이다. 깃발 줄은 두 말뚝. */
type Place = { flags: [Spot, Spot]; raft: Spot; boat: Spot };
export const PLACES: Record<string, Place> = {
  salt: { flags: [[182, 262], [258, 272]], raft: [224, 288], boat: [168, 286] },
  glass: { flags: [[178, 284], [240, 300]], raft: [246, 326], boat: [318, 344] },
  rope: { flags: [[8, 276], [70, 264]], raft: [40, 298], boat: [112, 262] },
  tea: { flags: [[160, 266], [228, 284]], raft: [192, 292], boat: [250, 310] },
  lamp: { flags: [[204, 336], [290, 346]], raft: [204, 358], boat: [282, 368] },
  net: { flags: [[202, 296], [256, 306]], raft: [312, 352], boat: [262, 322] },
  buoy: { flags: [[238, 300], [318, 294]], raft: [214, 330], boat: [300, 344] },
  candle: { flags: [[238, 318], [322, 306]], raft: [208, 344], boat: [304, 352] },
  dark: { flags: [[222, 354], [300, 362]], raft: [232, 378], boat: [312, 380] },
  diver: { flags: [[236, 300], [326, 304]], raft: [214, 336], boat: [302, 346] },
  shine: { flags: [[238, 300], [326, 292]], raft: [226, 336], boat: [306, 344] },
  wreck: { flags: [[240, 332], [328, 338]], raft: [214, 350], boat: [302, 360] },
  cloud: { flags: [[178, 366], [234, 372]], raft: [200, 346], boat: [168, 292] },
  dune: { flags: [[6, 268], [62, 262]], raft: [214, 344], boat: [178, 322] },
  flat: { flags: [[176, 290], [250, 300]], raft: [200, 318], boat: [260, 340] },
  lock: { flags: [[176, 306], [238, 312]], raft: [226, 336], boat: [306, 356] },
  mill: { flags: [[22, 272], [84, 276]], raft: [198, 350], boat: [206, 320] },
  tree: { flags: [[172, 314], [238, 324]], raft: [208, 340], boat: [266, 362] },
};
const CLOTH = ["#f2c14e", "#e4572e", "#76c7c0", "#f4f1de", "#c65b9b"];

/** 물에 박은 두 말뚝 사이에 늘어진 깃발 줄. */
function flags(g: CanvasRenderingContext2D, [[ax, ay], [bx, by]]: [Spot, Spot], t: number): void {
  const tall = 30, n = Math.max(4, Math.round((bx - ax) / 9));
  const at = (u: number): Spot => [ax + (bx - ax) * u, ay - tall + (by - ay) * u + Math.sin(u * Math.PI) * 9 + Math.sin(t * 1.3 + u * 5) * 0.8];
  for (const [x, y] of [[ax, ay], [bx, by]]) {
    dot(g, "#2a1710", x - 1, y - tall - 3, 4, tall + 3);
    dot(g, "#7a4a2a", x, y - tall - 2, 2, tall + 1);
    dot(g, "#f2c14e", x - 1, y - tall - 5, 4, 3);
    dot(g, "#d8f4ff", x - 3, y - 1 + Math.round(Math.sin(t * 2 + x) * 0.6), 8, 1);
  }
  for (let x = ax + 2; x < bx; x++) { const [, y] = at((x - ax) / (bx - ax)); dot(g, "#2a1710", x, y, 1, 1); }
  for (let i = 0; i < n; i++) {
    const [x, y] = at((i + 0.6) / (n + 0.2)), sway = Math.sin(t * 3 + i * 0.9);
    for (let r = 0; r < 7; r++) dot(g, CLOTH[i % CLOTH.length], x - 3 + Math.floor(r / 2) + (r > 2 ? Math.round(sway * (r / 6)) : 0), y + 1 + r, Math.max(1, 7 - r), 1);
  }
}

/** 투자한 만큼 물가에 하나씩 는다: 깃발 줄, 짐 뗏목, 등불 배. 그림의 칸으로 옮긴 g에 그린다. */
export function drawInvest(g: CanvasRenderingContext2D, art: Art, id: string, step: number, t: number): void {
  const p = PLACES[id];
  if (p === undefined || step < 1) return;
  const thing = (name: string, [x, y]: Spot, sink: number) => ({ y, draw: () => { const im = art(name); if (im !== null) float(g, im, x, y, t + x, sink, 1); } });
  const all = [{ y: Math.max(p.flags[0][1], p.flags[1][1]), draw: () => flags(g, p.flags, t) }, thing("inv-raft", p.raft, 1), thing("inv-boat", p.boat, 3)];
  for (const one of all.slice(0, step).sort((a, b) => a.y - b.y)) one.draw(); // 먼 것부터
}
