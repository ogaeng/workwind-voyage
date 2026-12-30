import { join } from "node:path";

/** PASEO_HOME이 없거나 비었으면 홈의 .paseo를 쓴다. */
export function dataDir(env: NodeJS.ProcessEnv, home: string): string {
  return join(env.PASEO_HOME || join(home, ".paseo"), "plugin-data", "workwind-voyage");
}
