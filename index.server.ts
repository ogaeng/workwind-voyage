import { randomInt } from "node:crypto";
import { homedir } from "node:os";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { connect, registerLocale } from "./server/paseo";
import { locales } from "./server/generated/locales";
import { dataDir } from "./server/paseo-path";
import { openSession } from "./server/session";
import { artCrew } from "./server/generated/art-crew";
import { artDream } from "./server/generated/art-dream";
import { artFar } from "./server/generated/art-far";
import { artFog } from "./server/generated/art-fog";
import { artNear } from "./server/generated/art-near";
import { artOff } from "./server/generated/art-off";
import { gameRules } from "./shared/generated/game-rules";

export default function contribute(server: PluginServerContext) {
  registerLocale(server, locales);
  const dir = dataDir(process.env, homedir());
  const setTimer = (fn: () => void, ms: number): (() => void) => {
    const t = setTimeout(fn, ms);
    return () => clearTimeout(t);
  };
  const session = openSession(dir, { cat: gameRules, now: Date.now, seed: () => randomInt(0, 2 ** 31), setTimer });
  const disconnect = connect(server, session.engine, { art: { near: artNear, fog: artFog, crew: artCrew, far: artFar, off: artOff, dream: artDream }, setTimer });
  return async () => {
    disconnect();
    await session.close();
  };
}
