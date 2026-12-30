import type { Region } from "../../shared/schema";
import type { Light } from "./light";
import { fitWindow } from "./screen";
import { type Art, drawSea, newWind } from "./sea";
import { RULES } from "../../shared/game/rules";

const ROOM = 120; // 창이 게임보다 이만큼 넘게 넓어야 깐다
const MAX_W = 1000; // 하늘 그림을 이어 붙인 너비 안에서만 그린다

/**
 * 넓은 창의 양옆에 어둡게 까는 바다. 하늘은 지금 항해와 같다. 이어 그리지 않고, 그림이 오거나 하늘이나 창 크기가 바뀔 때 draw를 불러 한 장만 그린다.
 */
export function backdrop(art: Art): { el: HTMLCanvasElement; draw(light: Light, region: Region): void } {
  const el = document.createElement("canvas");
  el.className = "backdrop";
  el.setAttribute("aria-hidden", "true");
  el.hidden = true;
  return {
    el,
    draw(light, region) {
      const dpr = window.devicePixelRatio || 1, W = window.innerWidth, H = window.innerHeight;
      const fit = fitWindow();
      el.hidden = W - fit.app <= ROOM;
      if (el.hidden) return;
      const scale = Math.max(fit.scale, Math.ceil((W * dpr) / MAX_W));
      el.width = Math.ceil((W * dpr) / scale);
      el.height = Math.ceil((H * dpr) / scale);
      el.style.width = `${(el.width * scale) / dpr}px`;
      el.style.height = `${(el.height * scale) / dpr}px`;
      const g = el.getContext("2d");
      if (g === null) return;
      // 하늘만 빌려 주어 내 배는 그리지 않는다. 배는 게임 안에만 있다.
      const sky: Art = (name) => (name.startsWith("sky-") ? art(name) : null);
      const ship = { grade: 1, ship: "plain", sail: "sail-plain", hold: "hold-plain", plate: "plate-plain", gun: "gun-plain", hull: RULES.hullMax, found: 0, fog: false, dye: null } as const;
      drawSea(g, sky, { share: 0, blowing: false, light, region, event: null, scene: null, ship, bond: 1, step: 0 }, 0, newWind());
    },
  };
}
