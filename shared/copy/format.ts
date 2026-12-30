export type Values = Readonly<Record<string, string | number>>;
export type Part = string | { readonly slot: string };
export type ReadText = (key: string, values?: Values, counts?: Values) => string;

const braces = /[{}]/;
export const groupNumber = (n: number): string => String(n).replace(/\B(?=(\d{3})+$)/g, ",");

export function parts(pattern: string): readonly Part[] {
  const out: Part[] = [];
  let end = 0;
  for (const { 0: token, 1: slot, index } of pattern.matchAll(/\{([a-z][a-zA-Z0-9]*)\}|[{}]/g)) {
    if (slot === undefined) throw new Error(`Invalid slot at ${index}`);
    if (index > end) out.push(pattern.slice(end, index));
    out.push({ slot });
    end = index + token.length;
  }
  if (end < pattern.length) out.push(pattern.slice(end));
  return out;
}

function interpolate(pattern: string, values: Values, split: typeof parts): string {
  if (!braces.test(pattern)) return pattern;
  let result = "";
  for (const part of split(pattern)) {
    if (typeof part === "string") result += part;
    else {
      const { slot } = part;
      if (!Object.prototype.hasOwnProperty.call(values, slot)) throw new Error(`Missing value for {${slot}} in ${pattern}`);
      result += values[slot];
    }
  }
  return result;
}

export function render(pattern: string, values: Values): string {
  return interpolate(pattern, values, parts);
}

/** 파싱한 패턴만 저장한다. 치환한 값은 묶음에 남지 않는다. */
export function createFormatter(): { parts: typeof parts; render: typeof render } {
  const cache = new Map<string, readonly Part[]>();
  function split(pattern: string): readonly Part[] {
    let parsed = cache.get(pattern);
    if (parsed === undefined) {
      parsed = parts(pattern);
      for (const part of parsed) if (typeof part !== "string") Object.freeze(part);
      Object.freeze(parsed);
      cache.set(pattern, parsed);
    }
    return parsed;
  }
  return { parts: split, render: (pattern, values) => interpolate(pattern, values, split) };
}
