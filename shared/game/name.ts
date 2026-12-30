import { RULES } from "./rules";

/** 보이는 글자들. 여러 조각으로 된 그림 글자도 하나로 친다. 앱의 Hermes 엔진에는 Intl.Segmenter가 없어 직접 가른다. */
export const lettersOf = (s: string): string[] =>
  [...s.normalize("NFC")
    .replace(/\u200d./gsu, "") // 이어 붙인 그림 글자는 앞의 것에 딸린다
    .replace(/[\u{1f1e6}-\u{1f1ff}]{2}/gu, "🏳") // 국기는 두 조각이 하나다
    .replace(/[\p{M}\p{Cf}\u{1f3fb}-\u{1f3ff}]/gu, "")]; // 획과 살빛은 앞 글자에 붙는다
/** 한 글자에 기호를 끝없이 겹쳐 쓰지 못하게, 조각의 수도 막는다. 지난 선장 한 사람의 기록이 1KB를 넘지 않는 크기다. */
const PIECES = 32;

/** 선장의 이름으로 쓸 수 있나. 앞뒤 빈칸을 뗀 것으로 본다. 보이는 글자가 있어야 하고(한글 채움 문자와 빈 점자는 안 보인다), 줄바꿈이 없고, 길이가 맞아야 한다. */
export const okName = (s: string): boolean =>
  /[^\p{Cf}\p{M}\s\u115f\u1160\u3164\uffa0\u2800]/u.test(s) && !/[\p{Cc}\p{Zl}\p{Zp}]/u.test(s) && lettersOf(s).length <= RULES.nameMax && [...s].length <= PIECES;
