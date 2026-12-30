import { parts, type Values } from "./format";

export type Value = string | [string[], string[]];
export type PatternShape = readonly [slots: readonly string[], counts: readonly string[]];

const noSlots: readonly string[] = [];

export function numberForm(n: number, rule: "one-other" | "other"): "one" | "other" {
  return rule === "one-other" && n === 1 ? "one" : "other";
}

export function patternFor(value: Value, counts: Values): string {
  if (typeof value === "string") return value;
  let index = 0;
  for (const axis of value[0]) {
    const count = counts[axis];
    if (typeof count !== "number" || !Number.isSafeInteger(count)) throw new Error(`{${axis}} 자리에 표시 전 수량이 필요합니다`);
    index = 2 * index + Number(numberForm(count, "one-other") === "other");
  }
  return value[1][index];
}

export function checkPattern(
  pattern: string, slots: readonly string[], fail: (detail: string) => never, repeated = false,
): void {
  if (!pattern.trim()) fail("Blank pattern");
  if (slots.length === 0 && !/[{}]/.test(pattern)) return;
  let parsed;
  try { parsed = parts(pattern); }
  catch (error) { return fail(error instanceof Error ? error.message : String(error)); }
  const seen = new Set<string>();
  for (const part of parsed) {
    if (typeof part === "string") continue;
    if (!slots.includes(part.slot)) fail(`Unknown slot {${part.slot}}`);
    if (!repeated && seen.has(part.slot)) fail(`{${part.slot}} 자리는 한 번만 쓸 수 있습니다`);
    seen.add(part.slot);
  }
  for (const name of slots) if (!seen.has(name)) fail(`Missing slot {${name}}`);
}

export function checkValue(
  raw: unknown, english: boolean, shape: PatternShape | undefined, fail: (detail: string) => never,
): Value {
  const slots = shape?.[0] ?? noSlots;
  if (typeof raw === "string") {
    checkPattern(raw, slots, fail);
    return raw;
  }
  if (!Array.isArray(raw) || raw.length !== 2) return fail("문자열 또는 [수량 자리 배열, 문장 배열]이 필요합니다");
  const [axes, patterns]: unknown[] = raw;
  if (!Array.isArray(axes) || !Array.isArray(patterns)) return fail("문자열 또는 [수량 자리 배열, 문장 배열]이 필요합니다");
  if (!english) fail("이 언어는 수량 변형을 사용하지 않습니다");
  if (!axes.length || !axes.every((axis): axis is string => typeof axis === "string")) return fail("수량 자리 이름이 필요합니다");
  const counts = shape?.[1] ?? noSlots;
  let previous = -1;
  for (const axis of axes) {
    const index = counts.indexOf(axis);
    if (index <= previous) fail("수량 자리는 선언 순서대로 한 번씩 선택해야 합니다");
    previous = index;
  }
  if (patterns.length !== 2 ** axes.length || new Set(patterns).size !== patterns.length) fail("수량 조합이 누락되었거나 중복됩니다");
  if (!patterns.every((pattern): pattern is string => typeof pattern === "string")) return fail("수량 조합의 문장은 문자열이어야 합니다");
  for (const pattern of patterns) checkPattern(pattern, slots, fail);
  return raw as [string[], string[]];
}

export const isShortText = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0 && !/[{}]/.test(value);
