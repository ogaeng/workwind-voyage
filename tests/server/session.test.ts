import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { openSession } from "../../server/session";
import { testCatalog as cat } from "../helpers/catalog";
import { atSea, captain } from "../helpers/game";

const deps = { cat, now: () => 1000, seed: () => 7, setTimer: () => () => {} };

it("수락한 관찰의 저장이 성공해야 종료 표시를 해제할 수 있다", async ({ onTestFinished }) => {
  const dir = await mkdtemp(join(tmpdir(), "wv-boundary-"));
  onTestFinished(() => rm(dir, { recursive: true, force: true }));
  const session = openSession(dir, { ...deps, timeMode: "observed" });
  const engine = await session.engine;
  const batch = { rows: [], partial: false, continuity: "reset" as const };
  expect(engine.observe({ ...batch, at: 2000 })).toBe(true);
  expect(await session.flush()).toBe(true);
  expect(JSON.parse(await readFile(join(dir, "voyage.json"), "utf8")).clock.at).toBe(2000);
  expect(engine.observe({ ...batch, at: 1500 })).toBe(false);
  await rm(join(dir, "voyage.json"));
  await mkdir(join(dir, "voyage.json"));
  expect(engine.observe({ ...batch, at: 3000 })).toBe(true);
  expect(await session.flush()).toBe(false);
  await session.close();
});

it("서로 다른 폴더의 항해는 따로 저장되고 닫자마자 다시 읽을 수 있다", async ({ onTestFinished }) => {
  const root = await mkdtemp(join(tmpdir(), "wv-session-"));
  onTestFinished(() => rm(root, { recursive: true, force: true }));
  await Promise.all(["하늘", "바다"].map(async (name, i) => {
    const dir = join(root, name), file = join(dir, "voyage.json");
    await mkdir(dir);
    const sailedMs = (i + 1) * 5000;
    const game = atSea({ sailedMs }, { captain: captain({ name }) });
    await writeFile(file, JSON.stringify({ version: 5, game, codex: [], tales: {}, captains: [], notices: [], clock: { at: 1000, agents: {}, titles: {} } }));
    const session = openSession(dir, deps);
    const engine = await session.engine;
    engine.turnStarted({ agentId: name, turnId: null, workspaceId: null, title: name, child: false });
    await session.close();
    expect(JSON.parse(await readFile(file, "utf8"))).toMatchObject({ version: 5, game: { captain: { name } }, clock: { titles: { [name]: name } } });
    const reopened = openSession(dir, deps);
    expect((await reopened.engine).view().sea?.sailedMs).toBe(sailedMs);
    await reopened.close();
  }));
});

it("시작하자마자 닫아도 첫 저장이 끝나야 종료된다", async ({ onTestFinished }) => {
  const dir = await mkdtemp(join(tmpdir(), "wv-session-"));
  onTestFinished(() => rm(dir, { recursive: true, force: true }));
  await openSession(dir, deps).close();
  expect(JSON.parse(await readFile(join(dir, "voyage.json"), "utf8"))).toMatchObject({ version: 5, game: { seed: 7 } });
});
