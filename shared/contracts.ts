import { defineRpc, defineSubscription } from "@getpaseo/plugin";
import { z } from "zod";
import { actInput, actOutput, artInput, artOutput, localeInput, localeOutput, seenInput, snapshot } from "./messages";

/** 게임의 모든 행동. 실행 번호나 행동 번호가 다르면 적용하지 않고 지금 상태를 돌려준다. */
export const actRpc = defineRpc({ name: "voyage.act.v2", input: actInput, output: actOutput });

/** 끝난 알림을 보았다. 게임 상태를 바꾸지 않는다. */
export const seenRpc = defineRpc({ name: "voyage.seen", input: seenInput, output: z.object({}) });

/** 그림 묶음. 서버 코드에 함께 묶인 JSON 문자열이다. */
export const artRpc = defineRpc({ name: "voyage.art", input: artInput, output: artOutput });

/** 설치에 포함된 언어별 본문을 해석하지 않고 문자열로 전달한다. */
export const localeRpc = defineRpc({ name: "voyage.locale", input: localeInput, output: localeOutput });

/** 연결하면 한 번, 바뀔 때마다 전체 상태. 이전 구독에서 늦게 온 이벤트는 again으로 가른다. */
const again = z.number().int().nonnegative();
export const watchSub = defineSubscription({
  name: "voyage.watch.v2", input: z.object({ again }), event: snapshot.extend({ again }),
});
