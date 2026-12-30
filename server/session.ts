import { createEngine, type Engine, type EngineDeps } from "./engine";
import { createSaver, loadState } from "./store";

/** 목록과 훅은 저장을 읽는 중에도 받을 수 있게 엔진의 준비를 따로 돌려준다. */
export function openSession(dir: string, deps: Omit<EngineDeps, "saver">) {
  let current: Engine | undefined;
  let saved = false;
  const saver = createSaver(dir, (ok) => {
    saved = ok;
    current?.saveResult(ok);
  });
  const engine = loadState(dir, deps.now(), deps.cat).then((loaded) => {
    current = createEngine(loaded, { ...deps, saver });
    return current;
  });
  return {
    engine,
    async flush(): Promise<boolean> {
      await saver.flush();
      return saved;
    },
    async close(): Promise<void> {
      await (await engine).dispose();
      await saver.flush();
    },
  };
}
