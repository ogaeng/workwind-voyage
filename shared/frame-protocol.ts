import { z } from "zod";
import { isLanguageFromFrame, type LanguageFromFrame, type LanguageToFrame } from "./language-protocol";
import { actInput, seenInput } from "./messages";
import type { View } from "./schema";

export * from "./language-protocol";

/** 부품 → 웹 화면. art의 json은 { files: { name, w, h, b64 }[] }. state의 실행 번호는 Orca 때문에 선택이다. */
export type ToFrame = { type: "state"; view: View; online: boolean; epoch?: string } | { type: "art"; json: string } | { type: "prefs"; saver: boolean } | LanguageToFrame;

/** 웹 화면 → 부품 */
const gameFromFrameSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("ready") }),
  z.object({ type: z.literal("action"), ...actInput.shape }),
  z.object({ type: z.literal("prefs"), saver: z.boolean() }),
  z.object({ type: z.literal("goto"), agentId: seenInput.shape.agentId }),
]);
export const fromFrameSchema = z.union([gameFromFrameSchema, z.custom<LanguageFromFrame>(isLanguageFromFrame)]);
type Parsed = z.infer<typeof fromFrameSchema>;
type ActionMsg = Extract<Parsed, { type: "action" }>;
/** 공용 타입. Orca는 action에서 실행 번호를 싣지 않고 자체 stamp로 낡은 요청을 가른다. */
export type FromFrame = Exclude<Parsed, { type: "action" }> | (Omit<ActionMsg, "epoch"> & { epoch?: string });
