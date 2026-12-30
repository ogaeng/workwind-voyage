import type { Env } from "../../frame/app";
import type { Catalog } from "../../shared/content/types";
import { testCopy } from "./copy";

export function testEnv(overrides: Partial<Env> = {}, cat?: Catalog): Env {
  return {
    copy: overrides.copy ?? testCopy(cat), copyRevision: 0,
    act: () => true, art: () => null, open: () => {}, ...overrides,
  };
}
