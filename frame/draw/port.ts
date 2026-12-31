import type { Bond } from "../../shared/game/bond";
import { drawInvest } from "./invest";
import { liveScene } from "./live";
import { drawRawShip, drawScene, drawShip, type Art } from "./sea";
import { drawable, frameOf, shipOf, type ShipLook } from "./ship";

/** 항구 그림 안에서 내 배가 서는 자리(선체 가운데의 x, 물에 닿는 y). 360×405 그림의 칸이다. */
const BERTH: Record<string, [number, number]> = { salt: [84, 384], glass: [84, 346], rope: [92, 380], tea: [84, 384], lamp: [76, 352], net: [108, 372] };
/** 그물목은 위로 갈수록 왼쪽이 바위다. 낮은 화면에서 배가 올라서는 만큼(100칸에 70칸) 가운데 물길로 비킨다. */
export const berthX = (id: string, x: number, up: number): number => (id === "net" ? x + Math.min(70, Math.max(0, up) * 0.7) : x);

/** 항구 한 장: 움직이는 바탕, 단골이 되면 늘어나는 장식, 투자한 만큼(step) 물가에 느는 것, 부두에 선 내 배. hidden은 글 상자에 가리는 아래쪽 줄 수다. */
export function drawPort(g: CanvasRenderingContext2D, art: Art, id: string, bond: Bond, step: number, look: ShipLook, t: number, anchor: number, hidden: number): boolean {
  const im = art(`port-${id}`), W = g.canvas.width, H = g.canvas.height;
  if (im === null) return false;
  drawScene(g, liveScene(`port-${id}`, im, t), W, H, anchor);
  const deco = bond === 1 ? null : art(`port-${id}-${bond}`);
  if (deco !== null) drawScene(g, deco, W, H, anchor);
  const k = Math.max(1, W / im.width, H / im.height), left = (W - im.width * k) / 2, top = (H - im.height * k) * anchor;
  g.save();
  g.translate(Math.round(left), Math.round(top));
  g.scale(k, k);
  drawInvest(g, art, id, step, t);
  g.restore();
  const ship = shipOf(art, look);
  const frame = ship?.frame ?? frameOf(drawable(art, look));
  const half = (frame.right - frame.left) / 2;
  const [bx, by] = BERTH[id] ?? [90, 370];
  const y = Math.min(by, Math.round((H - hidden - top) / k) - 8), x = Math.round(berthX(id, bx, by - y));
  g.save();
  g.translate(Math.round(left), Math.round(top));
  g.scale(k, k);
  // 좁거나 낮아 그림이 잘려도 배는 보인다
  const center = Math.max(x, -left / k + half + 8);
  if (ship === null) drawRawShip(g, art, look, center, y);
  else drawShip(g, ship, look, center, t, 0, y, 0.12, k);
  g.restore();
  return true;
}
