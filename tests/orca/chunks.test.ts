import { it, expect } from "vitest";
import { encodeState, assembleState } from "../../orca/chunks";
import { portView } from "../helpers/view";
const stamp = { epoch: "12345678-1234-4234-8234-123456789012", seq: 1 };
const snapshot = { stamp, online: true, partial: false, saver: false, view: portView() };
it("작은 화면은 바로, 큰 화면은 역순과 동일 중복도 복원", () => {
  expect(assembleState(encodeState(snapshot))).toEqual(snapshot);
  for (const notices of [
    [{ agentId: "x", kind: "done" as const, title: '항\\"\u{10437}'.repeat(220000) }],
    Array.from({ length: 10000 }, (_, i) => ({ agentId: `${i}`, title: "x", kind: "done" as const })),
  ]) {
    const original = { ...snapshot, view: portView({ notices }) };
    const parts = encodeState(original);
    expect(parts.length).toBeGreaterThan(1);
    for (const p of parts) expect(Buffer.byteLength(JSON.stringify(p))).toBeLessThanOrEqual(192 * 1024);
    expect(assembleState([parts[0], ...parts.toReversed()])).toEqual(original);
    expect(() => assembleState(parts.slice(1))).toThrow();
    expect(() => assembleState([...parts, { ...parts[0], stamp: { ...stamp, seq: 2 } }])).toThrow();
    expect(() => assembleState([...parts, { ...parts[0], data: "other" }])).toThrow();
  }
});
