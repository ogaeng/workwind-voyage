import { z } from "zod";
import { isLanguageFromFrame, type LanguageFromFrame, type LanguageToFrame } from "./language-protocol";
import { actInput, seenInput } from "./messages";
import type { View } from "./schema";

export * from "./language-protocol";

/** 부품 → 웹 화면. art의 json은 { files: { name, w, h, b64 }[] } */
export type ToFrame = { type: "state"; view: View; online: boolean } | { type: "art"; json: string } | { type: "prefs"; saver: boolean } | LanguageToFrame;

/** 웹 화면 → 부품 */
const gameFromFrameSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("ready") }),
  z.object({ type: z.literal("action"), action: actInput.shape.action, revision: actInput.shape.revision }),
  z.object({ type: z.literal("prefs"), saver: z.boolean() }),
  z.object({ type: z.literal("goto"), agentId: seenInput.shape.agentId }),
]);
export const fromFrameSchema = z.union([gameFromFrameSchema, z.custom<LanguageFromFrame>(isLanguageFromFrame)]);
export type FromFrame = z.infer<typeof fromFrameSchema>;
