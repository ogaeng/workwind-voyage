import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { expect, it } from "vitest";
import { createEngine } from "../../server/engine";
import { connect } from "../../server/paseo";
import { createSaver, loadState } from "../../server/store";
import { testCatalog as cat } from "../helpers/catalog";
import { atSea } from "../helpers/game";

it("겹친 작업과 승인 대기, 읽음 뒤의 화면과 저장은 분리 전과 같다", async ({ onTestFinished }) => {
  const dir = await mkdtemp(join(tmpdir(), "wv-replay-"));
  onTestFinished(() => rm(dir, { recursive: true, force: true }));
  const start = Date.parse("2026-12-24T03:00:00Z");
  let now = start;
  const setTimer = () => () => {};
  const saver = createSaver(dir, (ok) => engine.saveResult(ok));
  const engine = createEngine({ problem: null, readOnly: false, state: {
    version: 5, game: atSea(), codex: [], tales: {}, captains: [], notices: [], clock: { at: start, agents: {}, titles: {} },
  } }, { saver, cat, now: () => now, seed: () => 1, setTimer });
  const calls = new Map<string, (input: unknown, ctx: unknown) => Promise<unknown>>();
  const stop = connect({
    addHook(name: string, fn: never) { calls.set(name, fn); return () => {}; },
    handle(contract: { name: string }, fn: never) { calls.set(contract.name, fn); },
  } as unknown as PluginServerContext, engine, { setTimer, art: { near: "", fog: "", crew: "", far: "", off: "", dream: "" } });
  const a = { id: "a", title: "처음", workspaceId: "w", parentAgentId: null, background: false };
  const b = { ...a, id: "b", title: "도움", parentAgentId: "a" };
  const list = async () => ({ entries: [{ agent: { ...a, status: "running", activeTurn: { turnId: "1", startedAt: new Date(start).toISOString() } } }], pageInfo: { hasMore: false } });
  const send = async (seconds: number, name: string, input: unknown) => {
    now = start + seconds * 1000;
    await calls.get(name)!(input, { paseo: { agents: { list } }, signal: new AbortController().signal });
  };
  const screen = () => {
    const { sea, blowing, notices, revision } = engine.view();
    return { sailedMs: sea?.sailedMs, blowing, notices, revision };
  };
  await send(0, "agent.turn.before", { agent: a, turnId: "1" });
  await send(10, "agent.turn.before", { agent: b, turnId: "2" });
  await send(20, "agent.permission.before", { agent: a, request: { id: "r" } });
  await send(30, "agent.turn.after", { agent: b, turnId: "2", outcome: { kind: "completed" } });
  const waiting = screen();
  await send(50, "agent.permission.after", { agent: a, requestId: "r" });
  const resumed = screen();
  await send(70, "agent.turn.after", { agent: a, turnId: "1", outcome: { kind: "completed" } });
  const done = screen();
  expect(done.sailedMs).toBe(50_000);
  expect(done.notices).toMatchObject([{ agentId: "a", kind: "done" }]);
  await send(70, "voyage.seen", { agentId: "a" });
  const seen = screen();
  stop();
  await engine.dispose();
  await saver.flush();
  const saved = JSON.parse(await readFile(join(dir, "voyage.json"), "utf8"));
  const loaded = await loadState(dir, now, cat);
  expect(loaded.state).toMatchObject({ game: { place: { voyage: { sailedMs: 50_000 } } }, notices: [] });
  const baseline = JSON.parse(await readFile("tests/fixtures/paseo-replay.json", "utf8"));
  expect({ waiting, resumed, done, seen, saved }).toEqual(baseline);
});
