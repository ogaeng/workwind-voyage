import { z } from "zod";
import { LOCALES } from "./copy/locale";
import { actionSchema, packSchema, viewSchema } from "./schema";

/** 게임 메시지의 검사 규칙. 도구(SDK)와 무관해서 RPC 등록과 화면 형식이 함께 쓴다. */
export const actInput = z.object({ action: actionSchema, revision: z.number().int().nonnegative(), epoch: z.uuid() });
/** 실행이 바뀌면 순번도 처음부터 센다. 게임의 행동 검사는 여전히 revision으로 한다. */
export const snapshot = z.object({ epoch: z.uuid(), order: z.number().int().positive(), view: viewSchema });
export type Snapshot = z.infer<typeof snapshot>;
export const actOutput = snapshot.extend({ ok: z.boolean() });
export const seenInput = z.object({ agentId: z.string().min(1) });
export const artInput = z.object({ pack: packSchema });
export const artOutput = z.object({ json: z.string() });
export const prefsSchema = z.object({ saver: z.boolean().default(false) });
export const localeSchema = z.enum(LOCALES);
export const localeInput = z.strictObject({ locale: localeSchema });
export const localeOutput = z.object({ json: z.string() });
