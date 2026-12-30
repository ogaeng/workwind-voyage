import { z } from "zod";
import { viewSchema } from "../shared/schema";
import { fits, stampSchema, type Snapshot, type Stamp } from "./protocol";

export type Part = { stamp: Stamp; index: number; total: number; data: string | Snapshot };

/** 조각 없이 보낼 수 있는 응답의 한도. */
const RESPONSE_BYTES = 1024 * 1024;
/** 조각 봉투 하나의 한도. */
const PART_BYTES = 192 * 1024;

const partSchema = z.strictObject({
  stamp: stampSchema,
  index: z.number().int().nonnegative(),
  total: z.number().int().positive(),
  data: z.union([z.string(), z.record(z.string(), z.unknown())]),
});
const snapshotSchema = z.strictObject({
  stamp: stampSchema,
  view: viewSchema,
  online: z.boolean(),
  partial: z.boolean(),
  saver: z.boolean().nullable(),
});

/** JSON 문자열 안에 다시 담을 때 한 글자가 차지하는 UTF-8 바이트. 입력은 직렬화한 JSON이라 제어 문자와 짝 없는 서로게이트가 없다. */
function cost(char: string): number {
  if (char === '"' || char === "\\") return 2;
  const code = char.codePointAt(0)!;
  return code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
}

export function encodeState(snapshot: Snapshot): Part[] {
  const { stamp } = snapshot;
  const whole: Part = { stamp, index: 0, total: 1, data: snapshot };
  if (fits(whole, RESPONSE_BYTES)) return [whole];

  // 번호와 총수는 가장 긴 값으로 자리를 잡아 둔다.
  const max = Number.MAX_SAFE_INTEGER;
  const envelope = JSON.stringify({ stamp, index: max, total: max, data: "" });
  const room = PART_BYTES - new TextEncoder().encode(envelope).length;
  const pieces: string[] = [];
  let piece = "",
    size = 0;
  // 코드 포인트 단위로 돌아 서로게이트 쌍을 가르지 않는다.
  for (const char of JSON.stringify(snapshot)) {
    const bytes = cost(char);
    if (size + bytes > room) {
      pieces.push(piece);
      piece = "";
      size = 0;
    }
    piece += char;
    size += bytes;
  }
  pieces.push(piece);
  return pieces.map((data, index) => ({ stamp, index, total: pieces.length, data }));
}

const sameStamp = (a: Stamp, b: Stamp) => a.epoch === b.epoch && a.seq === b.seq;

/** 같은 표지의 조각이 모두 모였을 때만 화면을 돌려준다. 순서는 상관없고, 내용이 같은 중복은 받는다. */
export function assembleState(parts: Part[]): Snapshot {
  const found = new Map<number, string | Record<string, unknown>>();
  let first: z.infer<typeof partSchema> | undefined;
  for (const input of parts) {
    const part = partSchema.parse(input);
    first ??= part;
    if (!sameStamp(part.stamp, first.stamp) || part.total !== first.total) throw new Error("mixed parts");
    if (part.index >= part.total) throw new Error("part out of range");
    const old = found.get(part.index);
    if (old !== undefined && JSON.stringify(old) !== JSON.stringify(part.data)) throw new Error("conflicting parts");
    found.set(part.index, part.data);
  }
  // 총수는 외부의 주장이므로, 실제로 모인 수와 맞을 때만 그만큼 늘어놓는다.
  if (!first || found.size !== first.total) throw new Error("missing parts");

  let data: unknown = found.get(0);
  if (first.total > 1 || typeof data === "string") {
    const pieces = Array.from({ length: first.total }, (_, i) => found.get(i));
    if (!pieces.every((p) => typeof p === "string")) throw new Error("mixed parts");
    data = JSON.parse(pieces.join(""));
  }
  const snapshot = snapshotSchema.parse(data);
  if (!sameStamp(snapshot.stamp, first.stamp)) throw new Error("mixed parts");
  return snapshot;
}
