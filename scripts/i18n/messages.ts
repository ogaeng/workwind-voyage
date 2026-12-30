import { checkPattern } from "../../shared/copy/patterns";
import type { CopyRow } from "./catalog";

export type Slot = { kind: "text" | "count" | "number" | "money" | "percent" | "list"; example: string | number; meaning: string };
export type MessageRow = CopyRow & { source: string; slots: Record<string, Slot>; limit: string };

const rowFields = ["key", "ko", "speaker", "surface", "context", "source", "slots", "limit"] as const;
const slotFields = ["kind", "example", "meaning"] as const;
const hasText = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;

function validExample({ kind, example }: Slot): boolean {
  switch (kind) {
    case "text": case "list": return hasText(example);
    case "count": return typeof example === "number" && Number.isSafeInteger(example) && example >= 0;
    case "number": case "percent": return Number.isFinite(example);
    case "money":
      // 일부 문장은 원래 숫자가 아닌, 앞서 표시 형식으로 바꾼 금액을 받는다.
      return Number.isFinite(example) || (typeof example === "string" && /^-?(?:\d+|\d{1,3}(?:,\d{3})+)G?$/.test(example));
    default: return false;
  }
}

export function checkMessage(row: MessageRow, pattern: string): void {
  const fail = (detail: string): never => { throw new Error(`${row.key}: ${detail}`); };
  for (const field of rowFields) if (field !== "slots" && !hasText(row[field])) fail(`Blank ${field}`);
  for (const field of Object.keys(row)) if (!rowFields.includes(field as typeof rowFields[number])) fail(`Unexpected field ${field}`);
  if (!row.slots || typeof row.slots !== "object" || Array.isArray(row.slots)) fail("Missing slot declarations");
  checkPattern(pattern, Object.keys(row.slots), fail, true);
  for (const [name, slot] of Object.entries(row.slots)) {
    if (!slot || !hasText(slot.meaning)) fail(`Blank meaning for {${name}}`);
    if (!validExample(slot)) fail(`Invalid example for {${name}} (${slot.kind})`);
    for (const field of Object.keys(slot)) if (!slotFields.includes(field as typeof slotFields[number])) fail(`Unexpected field ${field} for {${name}}`);
  }
}
