import { dot } from "./life";
import { cachePicture, rememberFailure, retryPicture, type Failure } from "./screen";
import type { Art } from "./sea";

type Pic = HTMLImageElement | HTMLCanvasElement;
/** 붉은 돛 선장의 깃발. 바탕색, 그늘, 무늬의 색과 12x9칸의 무늬. */
type Flag = { cloth: string; shade: string; ink: string; mark: readonly string[] };
const FLAGS: Record<string, Flag> = {
  redfox: { cloth: "#ff9d3c", shade: "#c8641c", ink: "#4a1a0c", mark: ["#.......#", "##.....##", "#########", "##.###.##", ".#######.", "..#####..", "...###...", "....#...."] },
  redhook: { cloth: "#eef2f7", shade: "#a9b4c8", ink: "#23304e", mark: ["....##...", "....##...", "....##...", "....##...", "#...##...", "##..##...", ".#####...", "..###...."] },
  reddrum: { cloth: "#ffd84a", shade: "#c79a1e", ink: "#5a2a78", mark: [".#######.", "#.......#", "#########", "#.#.#.#.#", "#..#.#..#", "#.#.#.#.#", "#########", ".#######."] },
};
/** foe-red 그림에서 고물 깃대와 가장 큰 돛의 자리. 돛대 꼭대기는 전투 화면에서 선원의 얼굴에 가려 쓰지 않는다. */
const POLE = [126, 20] as const, SAIL = [83, 58] as const, WIDE = 19, TALL = 14;

const made = new WeakMap<HTMLImageElement, Map<string, HTMLCanvasElement | Failure>>();
/** 상대의 배. 붉은 돛의 선장 셋은 붉은 돛 그림을 함께 쓰고 깃발로 가른다. 합성에 실패하면 같은 원본으로 매 프레임 다시 그리지 않고, 그 판이 돌아올 때까지 원본을 보여 준다. */
export function foeArt(art: Art, foe: string): Pic | null {
  const flag = FLAGS[foe], im = art(flag === undefined ? `foe-${foe}` : "foe-red");
  if (im === null || flag === undefined) return im;
  let byFoe = made.get(im);
  if (byFoe === undefined) made.set(im, (byFoe = new Map()));
  const old = byFoe.get(foe);
  if (old !== undefined) {
    if (!("boards" in old)) return old;
    if (!retryPicture(old)) return im;
  }
  const c = document.createElement("canvas"), g = c.getContext("2d");
  if (g === null || g.isContextLost?.()) {
    // 합성 실패: 깃발 판을 다시 만들지 않고 원본을 보여 준다. 그 판이 돌아온 신호에만 다시 그린다.
    rememberFailure(byFoe, foe, [c]);
    return im;
  }
  c.width = im.width; c.height = im.height;
  g.drawImage(im, 0, 0);
  const [x, y] = POLE, ink = (color: string, x0: number, y0: number, size: number): void =>
    flag.mark.forEach((row, n) => [...row].forEach((p, i) => { if (p === "#") dot(g, color, x0 + i * size, y0 + n * size, size, size); }));
  dot(g, "#1a0f14", x, y - 2, 2, TALL + 4);
  dot(g, "#1a0f14", x + 2, y - 1, WIDE + 1, TALL + 2);
  for (let i = 0; i < WIDE; i++) dot(g, i % 6 > 3 ? flag.shade : flag.cloth, x + 2 + i, y, 1, TALL);
  ink(flag.ink, x + 7, y + 3, 1);
  ink("#3a0508", SAIL[0] + 1, SAIL[1] + 1, 2); // 돛에 크게 그린 무늬와 그 그늘
  ink(flag.cloth, SAIL[0], SAIL[1], 2);
  cachePicture(byFoe, foe, c, [c]);
  return c;
}
