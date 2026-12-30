import { chmod, mkdir, mkdtemp, readdir, readFile, readlink, rename, rm, symlink, writeFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dataDir } from "../../server/paseo-path";
import { createSaver, loadState } from "../../server/store";
import { CATALOG } from "../../shared/content/index";
import type { SavedState } from "../../shared/schema";
import { testCatalog as cat } from "../helpers/catalog";
import { atSea } from "../helpers/game";

vi.mock(import("node:fs/promises"), async original => {
  const fs = await original();
  return { ...fs, rename: vi.fn(fs.rename) };
});

let root: string;
let dir: string;
beforeEach(async () => { root = await mkdtemp(join(tmpdir(), "workwind-voyage-")); dir = join(root, "plugin-data", "workwind-voyage"); });
afterEach(async () => { await rm(root, { recursive: true, force: true }); });

const state = (n = 0): SavedState => ({
  version: 5,
  game: atSea({ sailedMs: n }),
  codex: ["f1"],
  tales: {},
  captains: [],
  clock: { at: n, agents: {}, titles: { A: "한글 제목" } },
  notices: [],
});
const put = async (name: string, text: string) => { await mkdir(dir, { recursive: true }); await writeFile(join(dir, name), text); };

it("저장 폴더", () => {
  expect(dataDir({}, "/home/u")).toBe("/home/u/.paseo/plugin-data/workwind-voyage");
  expect(dataDir({ PASEO_HOME: "/data/p" }, "/home/u")).toBe("/data/p/plugin-data/workwind-voyage");
  expect(dataDir({ PASEO_HOME: "" }, "/home/u")).toBe("/home/u/.paseo/plugin-data/workwind-voyage");
});

describe("읽기", () => {
  it("상대 링크는 보관 후에도 같은 대상을 가리키고 기존 사본을 덮지 않는다", async () => {
    await put("voyage.broken-777.json", "기존");
    await writeFile(join(dir, "../other.json"), "손상본");
    await symlink("../other.json", join(dir, "voyage.json"));
    const result = await loadState(dir, 777, cat);
    if (result.problem?.kind !== "broken") throw Error("보관 위치 누락");
    expect(result.readOnly).toBe(false);
    expect(await readlink(result.problem.path)).toBe("../other.json");
    expect(await readFile(result.problem.path, "utf8")).toBe("손상본");
    expect(await readFile(join(dir, "voyage.broken-777.json"), "utf8")).toBe("기존");
  });
  it("보관 폴더 생성 뒤 이동이 실패하면 원본만 남기고 읽기 전용으로 연다", async () => {
    const file = join(dir, "voyage.json");
    await mkdir(file, { recursive: true });
    await writeFile(join(file, "keep"), "원본");
    vi.mocked(rename).mockRejectedValueOnce(new Error("이동 실패"));
    expect(await loadState(dir, 777, cat)).toMatchObject({ readOnly: true, problem: { path: file } });
    expect(await readdir(dir)).toEqual(["voyage.json"]);
    expect(await readFile(join(file, "keep"), "utf8")).toBe("원본");
  });
  it("저장 자리에 있는 폴더는 내용과 기존 사본을 보존하고 새 저장을 허용한다", async () => {
    const file = join(dir, "voyage.json");
    await mkdir(file, { recursive: true });
    await writeFile(join(file, "keep"), "원본");
    await put("voyage.broken-777.json", "사본");
    await chmod(dir, 0o555);
    try { expect((await loadState(dir, 777, cat)).readOnly).toBe(true); }
    finally { await chmod(dir, 0o755); }
    const result = await loadState(dir, 777, cat);
    expect(result.readOnly).toBe(false);
    if (result.problem?.kind !== "broken") throw Error("보관 위치 누락");
    expect(await readFile(join(result.problem.path, "keep"), "utf8")).toBe("원본");
    expect(await readFile(join(dir, "voyage.broken-777.json"), "utf8")).toBe("사본");
    const saver = createSaver(dir, () => {});
    saver.save(state(42));
    await saver.flush();
    expect((await loadState(dir, 778, cat)).state?.clock.at).toBe(42);
  });
  it("폴더를 가리키는 링크 때문에 외부 폴더를 옮기지 않는다", async () => {
    await mkdir(dir, { recursive: true });
    await writeFile(join(root, "keep"), "내용");
    await symlink(root, join(dir, "voyage.json"));
    const result = await loadState(dir, 777, cat);
    expect(result.readOnly).toBe(false);
    if (result.problem?.kind !== "broken") throw Error("보관 위치 누락");
    expect(await readlink(result.problem.path)).toBe(root);
    const saver = createSaver(dir, () => {});
    saver.save(state(78));
    await saver.flush();
    expect((await loadState(dir, 778, cat)).state?.clock.at).toBe(78);
    expect(await readFile(join(root, "keep"), "utf8")).toBe("내용");
  });
  it("같은 시각에 두 손상본을 각각 남긴다", async () => {
    for (const text of ["{1", "{2"]) {
      await put("voyage.json", text);
      expect((await loadState(dir, 777, cat)).readOnly).toBe(false);
    }
    const texts = await Promise.all((await readdir(dir)).map(name => readFile(join(dir, name), "utf8")));
    expect(texts.sort()).toEqual(["{1", "{2"]);
  });
  it("이룬 꿈이 사라진 선장 기록은 은퇴 전에 격리한다", async () => {
    const s = state();
    s.game.captain.done = { choice: 1 };
    s.game.captain.dream = null;
    await put("voyage.json", JSON.stringify(s));
    expect(await loadState(dir, 22, cat)).toMatchObject({ state: null, problem: { kind: "broken" } });
    expect(JSON.parse(await readFile(join(dir, "voyage.broken-22.json"), "utf8"))).toEqual(s);
  });
  it("없으면 처음이다", async () => {
    expect(await loadState(dir, 1, cat)).toEqual({ state: null, problem: null, readOnly: false });
  });
  it.each([["깨진 JSON", "{ 이건 아니다"], ["형식이 다른 JSON", '{"version":1,"game":{}}'], ["버전이 없는 JSON", "{}"], ["null", "null"], ["빈 파일", ""]])(
    "%s은 옮겨 두고 새로 시작한다", async (_name, text) => {
      await put("voyage.json", text);
      const moved = join(dir, "voyage.broken-777.json");
      expect(await loadState(dir, 777, cat)).toEqual({ state: null, problem: { kind: "broken", path: moved }, readOnly: false });
      expect(await readFile(moved, "utf8")).toBe(text);
      expect(await readdir(dir)).toEqual(["voyage.broken-777.json"]);
    });
  it("더 새로운 형식은 건드리지 않는다", async () => {
    const text = '{"version":6,"무엇":"모름"}';
    await put("voyage.json", text);
    expect(await loadState(dir, 777, cat)).toEqual({ state: null, problem: { kind: "newer" }, readOnly: true });
    expect(await readFile(join(dir, "voyage.json"), "utf8")).toBe(text);
    expect(await readdir(dir)).toEqual(["voyage.json"]);
  });
  it("옮겨 두지도 못하면 덮어쓰지 않게 읽기 전용으로 둔다", async () => {
    await put("voyage.json", "{ 깨짐");
    await chmod(dir, 0o555);
    const r = await loadState(dir, 777, cat);
    await chmod(dir, 0o755);
    expect(r).toEqual({ state: null, problem: { kind: "broken", path: join(dir, "voyage.json") }, readOnly: true });
    expect(await readFile(join(dir, "voyage.json"), "utf8")).toBe("{ 깨짐");
  });
});

describe("형식 1", () => {
  /** 형식 1의 파일. 2에서 더한 칸이 없다. */
  const v1 = (): string => {
    const s = JSON.parse(JSON.stringify({ ...state(5), version: 1 }));
    for (const p of s.game.sea.ports) { delete p.region; delete p.deals; }
    for (const d of s.game.sea.discoveries) delete d.region;
    for (const k of ["ship", "crew", "rep", "far", "clues", "tried", "invested", "dyes", "captain"]) delete s.game[k];
    delete s.tales; delete s.captains;
    delete s.game.sea.marks;
    delete s.game.beaten; delete s.game.place.voyage.fight; delete s.game.parts.plate; delete s.game.parts.gun;
    s.game.parts.owned = ["sail-plain", "hold-plain"];
    return JSON.stringify(s);
  };
  it("옮겨서 열고, 옮기기 전 파일을 한 번만 남긴다", async () => {
    await put("voyage.json", v1());
    const r = await loadState(dir, 1, cat);
    expect(r).toMatchObject({ state: { version: 5, game: { money: 120, place: { at: "sea", voyage: { sailedMs: 5, fight: null } } } }, problem: null, readOnly: false });
    expect(await readFile(join(dir, "voyage.v1.json"), "utf8")).toBe(v1());
    expect((await readdir(dir)).sort()).toEqual(["voyage.json", "voyage.v1.json"]);
    expect((await loadState(dir, 1, cat)).readOnly).toBe(false);
    await put("voyage.v1.json", "먼저 남긴 것");
    expect((await loadState(dir, 1, cat)).readOnly).toBe(true);
    expect(await readFile(join(dir, "voyage.v1.json"), "utf8")).toBe("먼저 남긴 것");
  });
  it("남기지 못하면 저장하지 않고 알린다", async () => {
    await put("voyage.json", v1());
    await chmod(dir, 0o555);
    const r = await loadState(dir, 1, cat);
    await chmod(dir, 0o755);
    expect(r).toMatchObject({ state: { version: 5 }, problem: { kind: "unsaved" }, readOnly: true });
    expect(await readdir(dir)).toEqual(["voyage.json"]);
    expect(await readFile(join(dir, "voyage.json"), "utf8")).toBe(v1());
  });
});

describe.each([3, 4])("형식 %i", (v) => {
  it("사본 자리에 폴더가 있으면 원본을 보호한다", async () => {
    const text = readFileSync(`tests/fixtures/saved-v${v}-near.json`, "utf8");
    await put("voyage.json", text);
    await mkdir(join(dir, `voyage.v${v}.json`));
    expect(await loadState(dir, 1, CATALOG)).toMatchObject({ readOnly: true, problem: { kind: "unsaved" } });
    expect(await readFile(join(dir, "voyage.json"), "utf8")).toBe(text);
  });
  it("옮겨서 열고, 옮기기 전 파일을 한 번만 남긴다", async () => {
    const text = readFileSync(`tests/fixtures/saved-v${v}-near.json`, "utf8");
    await put("voyage.json", text);
    expect(await loadState(dir, 1, CATALOG)).toMatchObject({ state: { version: 5, captains: [], game: { captain: { n: 1 } } }, problem: null, readOnly: false });
    expect(await readFile(join(dir, `voyage.v${v}.json`), "utf8")).toBe(text);
    expect((await loadState(dir, 1, CATALOG)).readOnly).toBe(false);
    await put(`voyage.v${v}.json`, "먼저 남긴 것");
    expect((await loadState(dir, 1, CATALOG)).readOnly).toBe(true);
    expect(await readFile(join(dir, `voyage.v${v}.json`), "utf8")).toBe("먼저 남긴 것");
    expect((await readdir(dir)).sort()).toEqual(["voyage.json", `voyage.v${v}.json`]);
  });
});

describe("쓰기", () => {
  it("저장하고 읽으면 같다", async () => {
    const results: boolean[] = [];
    const saver = createSaver(dir, (ok) => results.push(ok));
    saver.save(state(5));
    await saver.flush();
    expect(await loadState(dir, 1, cat)).toEqual({ state: state(5), problem: null, readOnly: false });
    expect(results.length).toBeGreaterThan(0);
    expect(results.every(Boolean)).toBe(true);
  });
  it("몰아서 저장해도 마지막 상태가 남고 임시 파일은 없다", async () => {
    const results: boolean[] = [];
    const saver = createSaver(dir, (ok) => results.push(ok));
    for (let i = 1; i <= 100; i++) saver.save(state(i));
    await saver.flush();
    expect((await loadState(dir, 1, cat)).state).toEqual(state(100));
    expect(await readdir(dir)).toEqual(["voyage.json"]);
    expect(results.length).toBeLessThan(100);
  });
  it("쓰는 동안 온 것도 이어서 쓴다", async () => {
    const saver = createSaver(dir, () => {});
    saver.save(state(1));
    await new Promise((r) => setTimeout(r, 1));
    saver.save(state(2));
    await saver.flush();
    expect((await loadState(dir, 1, cat)).state).toEqual(state(2));
  });
  it("쓸 것이 없으면 flush가 바로 끝난다", async () => {
    await createSaver(dir, () => {}).flush();
    await expect(readdir(dir)).rejects.toThrow();
  });
  it("쓸 수 없으면 false를 알리고, 고쳐지면 다음 저장에서 true", async () => {
    const results: boolean[] = [];
    await mkdir(join(root, "plugin-data"), { recursive: true });
    await writeFile(dir, "폴더 자리에 있는 파일");
    const saver = createSaver(dir, (ok) => results.push(ok));
    expect(() => saver.save(state(1))).not.toThrow();
    await saver.flush();
    expect(results).toEqual([false]);
    await rm(dir);
    saver.save(state(2));
    await saver.flush();
    expect(results).toEqual([false, true]);
    expect((await loadState(dir, 1, cat)).state).toEqual(state(2));
  });
});
