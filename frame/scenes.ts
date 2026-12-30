import type { Scenes } from "./app";
import { chartScene } from "./scenes/chart";
import { dreamScene } from "./scenes/dream";
import { fightScene } from "./scenes/fight";
import { holdScene } from "./scenes/hold";
import { lastScene } from "./scenes/last";
import { logScene } from "./scenes/log";
import { portScene } from "./scenes/port";
import { retireScene } from "./scenes/retire";
import { fogScene, seaScene } from "./scenes/sea";

export function createScenes(): Scenes {
  return {
    port: portScene(),
    sea: seaScene(), // 같은 창에서는 해도를 보고 와도 바다가 이어지고 보던 칸이 남는다.
    fight: fightScene(),
    chart: env => chartScene()(env),
    log: env => logScene()(env),
    hold: env => holdScene()(env),
    fog: env => fogScene()(env),
    far: env => fogScene("far")(env),
    off: env => fogScene("off")(env),
    ask: dreamScene("ask"),
    dream: env => dreamScene("panel")(env),
    last: env => lastScene()(env),
    retire: env => retireScene()(env),
  };
}
