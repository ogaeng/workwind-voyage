import { createFormatter } from "./format";
import { createLabels } from "./text";

export const hostPatterns = {
  sailing: "{port}까지 {minutes}분",
  offPort: "{port} 앞바다",
  docked: "{port} 정박 중",
  arrived: "{port} 도착",
} as const;

export const appName = "일바람 항해";
export const openVoyage = "항해 보기";
export const openVoyageTab = "항해 탭 열기";
export const reopen = "다시 열기";
/** 가 보지 않은 항구에 닿았을 때 알약에 쓰는 이름. */
export const somePort = "항구";
const texts: Readonly<Record<string, string>> = { ...hostPatterns, somePort, fighting: "전투 중" };
const { render } = createFormatter();

export const label = createLabels((key, values) => {
  const text = texts[key.slice("ui/label/".length)];
  return values === undefined ? text : render(text, values);
});
