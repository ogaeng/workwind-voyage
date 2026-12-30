import { existsSync, mkdirSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

/** 파일의 나이가 아닌 OS 잠금으로 소유권을 정한다. 게임 데이터는 넣지 않는다. */
export function acquireLease(dir: string) {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(join(dir, "owner.sqlite"));
  try {
    db.exec("BEGIN IMMEDIATE");
    const marker = join(dir, "closed");
    let reset = existsSync(marker);
    return {
      get reset() {
        return reset;
      },
      consumeReset() {
        if (!reset) return;
        unlinkSync(marker);
        reset = false;
      },
      release(clean = false) {
        try {
          if (clean && !reset) writeFileSync(marker, "", { flag: "wx", mode: 0o600 });
        } finally {
          db.close();
        }
      },
    };
  } catch (error) {
    db.close();
    throw error;
  }
}
