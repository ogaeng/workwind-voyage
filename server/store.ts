import { chmod, copyFile, link, lstat, mkdir, mkdtemp, open, readFile, readlink, rename, rm, rmdir, symlink, unlink } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import type { RuleCatalog } from "../shared/content/types";
import { migrate } from "../shared/game/migrate";
import { savedStateSchema } from "../shared/schema";
import type { Problem, SavedState } from "../shared/schema";

export type Loaded = { state: SavedState | null; problem: Problem | null; readOnly: boolean };

/** 더 새로운 형식 판정용. 객체이고 version이 5보다 큰 숫자면 통과한다. */
const newerSchema = z.object({ version: z.number().gt(5) });

type OldVersion = 1 | 2 | 3 | 4;
/** 옮기기 전의 옛 형식이면 그 번호, 아니면 null. */
function oldVersion(raw: unknown): OldVersion | null {
  const old = z.object({ version: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]) }).safeParse(raw);
  return old.success ? old.data.version : null;
}

/** 형식을 옮기기 전 파일을 voyage.v<번호>.json으로 한 번만 남긴다. 이미 있으면 덮지 않는다. 끝까지 쓴 것만 그 이름이 된다. */
async function keepOld(file: string, dir: string, version: OldVersion, cat: RuleCatalog): Promise<boolean> {
  const target = join(dir, `voyage.v${version}.json`);
  const tmp = `${target}.tmp-${process.pid}`;
  try {
    await copyFile(file, tmp);
    await link(tmp, target);
    return true;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "EEXIST") return false;
    try {
      if (!(await lstat(target)).isFile()) return false;
      const prior: unknown = JSON.parse(await readFile(target, "utf8"));
      return oldVersion(prior) === version && savedStateSchema.safeParse(migrate(prior, cat)).success;
    } catch {
      return false;
    }
  } finally {
    await rm(tmp, { force: true }).catch(() => {});
  }
}

/** 같은 폴더에 새 이름을 먼저 확보한다. rename과 달리 기존 사본을 교체하지 않는다. */
async function preserve(file: string, stem: string, linkTarget?: string): Promise<string> {
  for (let i = 0; ; i++) {
    const target = `${stem}${i ? `-${i}` : ""}.json`;
    try {
      if (linkTarget === undefined) await link(file, target);
      else await symlink(linkTarget, target);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "EEXIST") continue;
      throw e;
    }
    await unlink(file);
    return target;
  }
}

/** 깨진 파일을 voyage.broken-<now>.json으로 옮긴다. 옮기지 못하면 덮어쓰지 않게 readOnly로 둔다. */
async function quarantine(file: string, dir: string, now: number): Promise<Loaded> {
  try {
    const stem = join(dir, `voyage.broken-${now}`);
    const entry = await lstat(file);
    let moved: string;
    if (entry.isDirectory()) {
      const folder = await mkdtemp(`${stem}-`);
      moved = join(folder, "voyage.json");
      try {
        await rename(file, moved);
      } catch (error) {
        // 사이에 내용이 생겼다면 지우지 않는다.
        await rmdir(folder).catch(() => {});
        throw error;
      }
    } else {
      // 상대 링크는 기준 폴더와 대상 문자열을 모두 유지한다.
      moved = await preserve(file, stem, entry.isSymbolicLink() ? await readlink(file) : undefined);
    }
    return { state: null, problem: { kind: "broken", path: moved }, readOnly: false };
  } catch {
    return { state: null, problem: { kind: "broken", path: file }, readOnly: true };
  }
}

/**
 * voyage.json을 읽는다. 없으면(폴더도 만들지 않고) 처음이고, 읽기·JSON·형식 중 하나라도 실패하면
 * 옮겨 두고 새로 시작한다. 더 새로운 형식은 건드리지 않는다. 옛 형식은 옮기기 전 파일을
 * 남겨 두고 옮긴다. 남기지 못하면 저장하지 않게 readOnly로 둔다. 어느 경우에도 던지지 않는다.
 */
export async function loadState(dir: string, now: number, cat: RuleCatalog): Promise<Loaded> {
  const file = join(dir, "voyage.json");
  let text: string;
  try {
    text = await readFile(file, "utf8");
  } catch (e) {
    // ENOENT는 파일이 없는 것. 그 외 읽기 실패는 깨진 것처럼 옮긴다.
    if (typeof e === "object" && e !== null && "code" in e && e.code === "ENOENT") {
      return { state: null, problem: null, readOnly: false };
    }
    return quarantine(file, dir, now);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return quarantine(file, dir, now);
  }
  if (newerSchema.safeParse(parsed).success) return { state: null, problem: { kind: "newer" }, readOnly: true };
  const ok = savedStateSchema.safeParse(migrate(parsed, cat));
  if (!ok.success) return quarantine(file, dir, now);
  const old = oldVersion(parsed);
  if (old !== null && !(await keepOld(file, dir, old, cat))) return { state: ok.data, problem: { kind: "unsaved" }, readOnly: true };
  return { state: ok.data, problem: null, readOnly: false };
}

export type Saver = {
  save(state: SavedState): void;
  flush(): Promise<void>;
  /** 은퇴: 앞서 맡긴 쓰기가 끝나면(실패했으면 prev를 voyage.json에 다시 쓰고) prev를 voyage.captain-<n>.json에 남기고 확인한 뒤 next를 voyage.json에 쓴다. 둘 다 됐는지 알려 주고 던지지 않는다. */
  handOver(prev: SavedState, next: SavedState): Promise<boolean>;
};

/** 폴더 안의 파일 하나를 통째로 바꾼다. 못 하면 던진다. */
export type PutFile = (dir: string, name: string, text: string) => Promise<void>;

let tmpSeq = 0;
/** 폴더를 만들고 같은 폴더의 임시 파일에 쓴 뒤 rename으로 바꾼다(파일 0o600, 폴더 0o700). 실패하면 임시 파일을 지우려고 해 본다. */
export const putFile: PutFile = async (dir, name, text) => {
  const tmp = join(dir, `${name}.tmp-${process.pid}-${tmpSeq++}`);
  try {
    await mkdir(dir, { recursive: true });
    await chmod(dir, 0o700);
    const f = await open(tmp, "w", 0o600);
    try {
      await f.writeFile(text);
      await f.sync(); // 바꿔치기 직후 전원이 꺼져도 빈 파일이 남지 않게
    } finally {
      await f.close();
    }
    await rename(tmp, join(dir, name));
  } catch (e) {
    await rm(tmp, { force: true }).catch(() => {});
    throw e;
  }
};

/** 같은 이름의 파일이 다른 바다의 선장 것이면 이름을 바꿔 남긴다. 저장을 잃고 1대부터 다시 시작한 사람에게는 그것이 마지막 온전한 파일일 수 있다. 같은 선장이 은퇴에 실패하며 남긴 것은 그대로 두어 덮이게 한다. */
async function keepOther(file: string, prev: SavedState): Promise<void> {
  let seed: number | null = null;
  try {
    const old = z.object({ game: z.object({ seed: z.number() }) }).safeParse(JSON.parse(await readFile(file, "utf8")));
    if (old.success) seed = old.data.game.seed;
  } catch (e) {
    if (typeof e === "object" && e !== null && "code" in e && e.code === "ENOENT") return;
    // 깨졌거나 권한이 없어 읽지 못하는 것도 이름을 바꿔 남긴다. 여기서 멈추면 은퇴가 내내 막힌다
  }
  if (seed === prev.game.seed) return;
  const stem = file.replace(/\.json$/, `.old-${Date.now()}`);
  if ((await lstat(file)).isDirectory()) {
    // 폴더에는 하드 링크를 만들 수 없다. 새로 확보한 빈 폴더 안으로 옮긴다.
    const dir = await mkdtemp(`${stem}-`);
    await rename(file, join(dir, "original"));
  } else {
    await preserve(file, stem);
  }
}

/**
 * 저장기를 만든다. save는 바로 돌아오고 예외를 던지지 않는다. 모든 쓰기는 맡긴 차례대로 하나씩 한다.
 * 쓰는 동안 save가 다시 불리면 마지막 값만 이어서 쓴다. save의 결과는 쓸 때마다 한 번 알리고,
 * 실패해도 스스로는 다시 시도하지 않는다. handOver의 결과는 부른 쪽에만 돌려준다.
 */
export function createSaver(dir: string, onResult: (ok: boolean) => void, put: PutFile = putFile): Saver {
  let pending: SavedState | null = null;
  let tail: Promise<void> = Promise.resolve();
  /** 마지막으로 voyage.json에 쓴 것이 실패했다. 그 파일은 한 걸음 옛것이다. */
  let stale = false;

  /** 맡아 둔 마지막 값을 쓴다. */
  async function drain(): Promise<void> {
    const state = pending;
    pending = null;
    if (state === null) return;
    const ok = await put(dir, "voyage.json", JSON.stringify(state)).then(() => true, () => false);
    stale = !ok;
    onResult(ok);
  }

  async function hand(prev: SavedState, next: SavedState): Promise<boolean> {
    try {
      if (!savedStateSchema.safeParse(next).success) return false;
      const name = `voyage.captain-${prev.game.captain.n}.json`;
      const text = JSON.stringify(prev);
      // 앞의 저장이 실패했으면 지금 선장부터 제자리에 쓴다. 넘기는 도중에 꺼져도 옛 진행으로 돌아가지 않는다.
      if (stale) { await put(dir, "voyage.json", text); stale = false; }
      await keepOther(join(dir, name), prev);
      await put(dir, name, text);
      if ((await readFile(join(dir, name), "utf8")) !== text) return false;
      await put(dir, "voyage.json", JSON.stringify(next));
      return true;
    } catch {
      return false;
    }
  }

  return {
    save(state: SavedState): void {
      const queued = pending !== null;
      pending = state;
      // 알림을 받는 쪽이 던져도 다음 저장과 flush를 막지 않게 삼킨다.
      if (!queued) tail = tail.then(drain).catch(() => {});
    },
    /** 불린 때까지 맡긴 쓰기가 모두 끝날 때까지 기다린다. */
    flush: () => tail,
    handOver(prev: SavedState, next: SavedState): Promise<boolean> {
      const done = tail.then(() => hand(prev, next));
      tail = done.then(() => {});
      return done;
    },
  };
}
