import { z } from "zod";
import { actInput, localeSchema, seenInput } from "../shared/messages";
import type { View } from "../shared/schema";

/** DOM·Node·Orca SDK에 기대지 않는 패널과 일꾼 사이의 약속. */
export const stampSchema = z.strictObject({
  /** 일꾼을 시작할 때마다 새로 만든다. */
  epoch: z.uuid(),
  /** 같은 실행 세대 안의 순번. */
  seq: z.number().int().nonnegative(),
});
export type Stamp = z.infer<typeof stampSchema>;

const languageSettingSchema = z.discriminatedUnion("status", [
  z.strictObject({ status: z.literal("ready"), locale: localeSchema.nullable(), revision: z.string().min(1) }),
  z.strictObject({ status: z.enum(["loading", "invalid", "error"]) }),
]);
export const headSchema = z.strictObject({ stamp: stampSchema, language: languageSettingSchema });
export type Head = z.infer<typeof headSchema>;

export type Snapshot = { stamp: Stamp; view: View; online: boolean; partial: boolean; saver: boolean | null };

/** 변경 요청에 공통인 필드. */
const change = {
  stamp: stampSchema,
  clientId: z.uuid(),
  requestId: z.number().int().positive(),
};

export const requestSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("head"), reloadLanguage: z.literal(true).optional() }),
  z.strictObject({ type: z.literal("state"), stamp: stampSchema }),
  z.strictObject({ type: z.literal("part"), stamp: stampSchema, index: z.number().int().nonnegative() }),
  // act에는 엔진 실행 번호를 싣지 않는다. Orca는 자체 stamp와 situation으로 낡은 요청을 가른다.
  z.strictObject({ type: z.literal("act"), ...change, action: actInput.shape.action, revision: actInput.shape.revision }),
  z.strictObject({ type: z.literal("seen"), ...change, ...seenInput.shape }),
  z.strictObject({ type: z.literal("prefs"), ...change, saver: z.boolean() }),
  z.strictObject({ type: z.literal("language"), ...change, locale: localeSchema, revision: z.string().min(1) }),
]);
export type Request = z.infer<typeof requestSchema>;

/** 배열을 포함한 객체 수의 한도. */
const MAX_OBJECTS = 10_000;
/** 겹쳐 담을 수 있는 객체의 한도. */
const MAX_DEPTH = 100;

/** 직렬화한 UTF-8 바이트, 객체 수, 깊이가 모두 한도 안인지 본다. 직렬화할 수 없으면 거짓이다. */
export function fits(value: unknown, maxBytes: number): boolean {
  // 재귀 없이 먼저 세어, 너무 깊거나 순환하는 값이 직렬화까지 가지 않게 한다.
  const stack: [unknown, number][] = [[value, 1]];
  let objects = 0;
  while (stack.length > 0) {
    const [item, depth] = stack.pop()!;
    if (typeof item !== "object" || item === null) continue;
    if (++objects > MAX_OBJECTS || depth > MAX_DEPTH) return false;
    for (const child of Object.values(item)) stack.push([child, depth + 1]);
  }
  try {
    const json: string | undefined = JSON.stringify(value);
    return json !== undefined && new TextEncoder().encode(json).length <= maxBytes;
  } catch {
    return false;
  }
}
