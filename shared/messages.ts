import { z } from "zod";
import { LOCALES } from "./copy/locale";
import { actionSchema, packSchema, viewSchema } from "./schema";

/** 게임 메시지의 검사 규칙. 도구(SDK)와 무관해서 RPC 등록과 화면 형식이 함께 쓴다. */
export const actInput = z.object({ action: actionSchema, revision: z.number().int().nonnegative() });
export const actOutput = z.object({ ok: z.boolean(), view: viewSchema });
export const seenInput = z.object({ agentId: z.string().min(1) });
export const artInput = z.object({ pack: packSchema });
export const artOutput = z.object({ json: z.string() });
export const prefsSchema = z.object({ saver: z.boolean().default(false) });
export const localeSchema = z.enum(LOCALES);
export const localeInput = z.strictObject({ locale: localeSchema });
export const localeOutput = z.object({ json: z.string() });
