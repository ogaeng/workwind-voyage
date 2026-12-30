import { it, expect } from "vitest";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, URL } from "node:url";
import { acquireLease } from "../../desktop/lease";
it("저장 소유자가 강제 종료되면 다른 일꾼이 열 수 있다", async () => {
  const dir = mkdtempSync(join(tmpdir(), "wv-lease-"));
  const p = spawn(process.execPath, [
    "-e",
    `const db=new (require('node:sqlite').DatabaseSync)(process.argv[1]);db.exec('BEGIN IMMEDIATE');console.log('ready');setInterval(()=>{},1000)`,
    join(dir, "owner.sqlite"),
  ]);
  try {
    await once(p.stdout, "data");
    expect(() => acquireLease(dir)).toThrow();
    acquireLease(join(dir, "other")).release();
    const exit = once(p, "exit");
    p.kill("SIGKILL");
    await exit;
    const first = acquireLease(dir);
    expect(first.reset).toBe(false);
    first.release(true);
    const next = spawn(process.execPath, [
      "-e",
      `const l=require(process.argv[1]).acquireLease(process.argv[2]);console.log(String(l.reset));setInterval(()=>{},1000)`,
      fileURLToPath(new URL("../../desktop/lease.ts", import.meta.url)),
      dir,
    ]);
    try {
      const [stdout] = await once(next.stdout, "data");
      expect(String(stdout).trim()).toBe("true");
      expect(existsSync(join(dir, "closed"))).toBe(true);
    } finally {
      const exited = once(next, "exit");
      next.kill("SIGKILL");
      await exited;
    }
    const restarted = acquireLease(dir);
    try {
      expect(restarted.reset).toBe(true);
      restarted.consumeReset();
      expect(existsSync(join(dir, "closed"))).toBe(false);
    } finally {
      restarted.release();
    }
  } finally {
    if (!p.killed) p.kill();
    rmSync(dir, { recursive: true, force: true });
  }
});
