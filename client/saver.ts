/** 누른 절전 값. 새 클릭은 새 객체다. */
export type Choice = { saver: boolean };
/** 마지막으로 저장을 시도한 선택과 설정 번호. */
export type Attempt = { want: Choice; revision: string };

/** 마지막으로 원한 값을 두고 지금 할 일을 정한다. */
export function nextSave(
  want: Choice | null,
  tried: Attempt | null,
  current: boolean,
  revision: string | null,
  saving: boolean,
): "wait" | "clear" | "save" {
  // 저장 중에는 현재 값과 같아도 버리지 않는다. 끝나고 나서 다시 견준다.
  if (want === null || revision === null || saving) return "wait";
  if (want.saver === current) return "clear";
  // 같은 값을 같은 번호로 다시 보내지 않는다. 저장이 안 되는 기기에서 끝없이 되풀이하지 않게 한다.
  if (tried?.want === want && tried.revision === revision) return "wait";
  return "save";
}
