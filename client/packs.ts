import type { Pack } from "../shared/schema";

/** 그림 묶음을 부르고 기억한다. 화면(React)과 떼어 두어 시험할 수 있다. */
export type Packs = {
  /** 받은 것이 있으면 다시 보내고, 없으면 부른다. 같은 묶음을 동시에 두 번 부르지 않는다. */
  send(pack: Pack): void;
  /** 아직 못 받은 묶음만 다시 부른다. 받은 것은 다시 보내지 않는다. */
  retry(pack: Pack): void;
};

export function createPacks(call: (pack: Pack) => Promise<{ json: string }>, post: (json: string) => void): Packs {
  const saved = new Map<Pack, string>();
  const busy = new Set<Pack>();
  const retry = (pack: Pack): void => {
    if (saved.has(pack) || busy.has(pack)) return;
    busy.add(pack);
    call(pack).then(
      (out) => {
        busy.delete(pack);
        saved.set(pack, out.json);
        post(out.json);
      },
      () => {
        busy.delete(pack); // 다음 ready나 새 상태가 올 때 다시 부른다.
      },
    );
  };
  return {
    send(pack) {
      const json = saved.get(pack);
      if (json === undefined) retry(pack);
      else post(json);
    },
    retry,
  };
}
