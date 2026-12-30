import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";
import { localeSchema, prefsSchema } from "./messages";

/** 화면 취향. 기기마다 따로 기억한다(휴대폰에서만 절전할 수 있다). 게임 저장과 섞지 않는다. */
export const prefsSettings = defineSettings({
  id: "prefs",
  scope: "device",
  version: 1,
  schema: prefsSchema,
});

export const languageSettings = defineSettings({
  id: "language",
  scope: "device",
  version: 1,
  schema: z.strictObject({ locale: localeSchema.nullable().default(null) }),
});
