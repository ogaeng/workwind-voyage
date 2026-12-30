import { expect, it, vi } from "vitest";
import { createLanguageSession, type LanguageSaveResult } from "../../client/language";
import { LOCALES, type Locale } from "../../shared/copy/locale";
import { fromFrameSchema, isLanguageToFrame, type LanguageFromFrame, type LanguageIntent, type LanguageSetting, type LanguageToFrame, type ReadyLanguageSetting } from "../../shared/frame-protocol";

type Deferred<T> = { promise: Promise<T>; resolve(value: T): void };

function deferred<T>(): Deferred<T> {
  let complete: (value: T) => void;
  const promise = new Promise<T>((resolve) => { complete = resolve; });
  return { promise, resolve(value) { complete(value); } };
}

const stored = (locale: Locale | null, revision = "1"): ReadyLanguageSetting => ({ status: "ready", locale, revision });

function windowSession(repair?: () => Promise<LanguageSetting>) {
  const messages: LanguageToFrame[] = [];
  const reads = new Map<Locale, Deferred<{ json: string }>>();
  const writes: Deferred<LanguageSaveResult>[] = [];
  const load = vi.fn((locale: Locale) => {
    const item = deferred<{ json: string }>();
    reads.set(locale, item);
    return item.promise;
  });
  const save = vi.fn((_locale: Locale, _revision: string) => {
    const item = deferred<LanguageSaveResult>();
    writes.push(item);
    return item.promise;
  });
  const reload = vi.fn();
  const session = createLanguageSession({ post: (x) => messages.push(x), load, save, reload, repair });
  const latest = () => messages.findLast((m) => m.type === "languageState")!;
  const data = () => messages.filter((m) => m.type === "languageData");
  const choose = (intent: LanguageIntent) => {
    const { generation, requestId } = latest();
    session.receive({ type: "languageIntent", generation, requestId, ...intent });
  };
  const read = async (locale: Locale) => {
    reads.get(locale)!.resolve({ json: `body ${locale}` });
    await Promise.resolve();
  };
  const result = (x = data().at(-1)!, ok = true) => {
    session.receive({ type: "languageResult", generation: x.generation, requestId: x.requestId, locale: x.locale, ok });
  };
  return { session, messages, latest, data, read, reads, result, choose, load, save, reload, writes };
}

it("첫 조회가 끝나기 전에는 선택창도 본문 요청도 없고, 직접 고른 뒤에는 추천이 초안을 덮지 않는다", async () => {
  const { session, choose, latest, read, result, load, save } = windowSession();
  session.online(true);
  session.ready();
  expect(latest().state).toMatchObject({ setting: { status: "loading" }, open: false });
  choose({ intent: "open" });
  expect(latest().state.open).toBe(false);
  session.recommendation("es", "ja_JP");
  session.settings(stored(null));
  expect(latest().state).toMatchObject({ open: true, draft: "ja" });
  session.recommendation("en", "ja-JP");
  expect(latest().state.draft).toBe("en");
  choose({ intent: "select", locale: "ja" });
  session.recommendation("zh-CN", "en");
  expect(latest().state).toMatchObject({ draft: "ja", recommended: "zh-Hans" });
  expect(load).not.toHaveBeenCalled();
  expect(save).not.toHaveBeenCalled();
  choose({ intent: "confirm" });
  expect(load).toHaveBeenCalledExactlyOnceWith("ja");
  await read("ja");
  expect(save).not.toHaveBeenCalled();
  result();
  expect(save).toHaveBeenCalledExactlyOnceWith("ja", "1");
});

it("같은 초안을 다시 골라도 새 요청 번호를 발행하고 그 번호에서만 확정한다", () => {
  const { session, choose, latest, load, save } = windowSession();
  session.online(true);
  session.ready();
  session.settings(stored(null));
  choose({ intent: "select", locale: "ko" });
  const first = latest();

  choose({ intent: "select", locale: "ko" });
  const second = latest();
  expect(second.generation).toBe(first.generation);
  expect(second.requestId).toBe(first.requestId + 1);
  expect(second.state).toMatchObject({ draft: "ko", pending: null });

  session.receive({ type: "languageIntent", intent: "confirm", generation: first.generation, requestId: first.requestId });
  expect(load).not.toHaveBeenCalled();
  choose({ intent: "confirm" });
  expect(load).toHaveBeenCalledExactlyOnceWith("ko");
  expect(save).not.toHaveBeenCalled();
});

it.each(LOCALES.flatMap((locale) => (["settings", "ready"] as const).map((first) => [locale, first] as const)))(
  "%s: %s가 먼저여도 추천 대신 저장 언어만 요청하고 검증한 자료를 새 프레임에 재전달한다", async (locale, first) => {
    const { session, data, latest, read, result, choose, load, save } = windowSession();
    session.recommendation(locale === "ja" ? "ko-KR" : "ja-JP", "ja_JP");
    session.online(true);
    if (first === "settings") {
      session.settings(stored(locale));
      await read(locale);
      expect(data()).toEqual([]);
      session.ready();
    } else {
      session.ready();
      session.settings(stored(locale));
      await read(locale);
    }
    const prior = data().at(-1)!;
    result();
    session.ready();
    const replay = data().at(-1)!;
    expect(replay.generation).toBeGreaterThan(prior.generation);
    expect(replay.json).toBe(prior.json);
    expect(latest().state).toMatchObject({ applied: locale, pending: null, open: false });
    result(prior, false);
    result(replay);
    choose({ intent: "open" });
    choose({ intent: "confirm" });
    expect(load).toHaveBeenCalledExactlyOnceWith(locale);
    expect(save).not.toHaveBeenCalled();
  },
);

it("빠른 선택의 역순 답변과 다른 언어 결과를 버리며 같은 본문 요청은 공유한다", async () => {
  const { session, choose, data, read, result, latest, load, save } = windowSession();
  session.online(true);
  session.ready();
  session.settings(stored(null));
  choose({ intent: "select", locale: "ko" });
  choose({ intent: "confirm" });
  choose({ intent: "confirm" });
  choose({ intent: "select", locale: "en" });
  choose({ intent: "confirm" });
  choose({ intent: "select", locale: "ko" });
  choose({ intent: "confirm" });
  expect(load.mock.calls).toEqual([["ko"], ["en"]]);
  await read("ko");
  const candidate = data()[0];
  await read("en");
  expect(data()).toEqual([expect.objectContaining({ locale: "ko" })]);
  result({ ...candidate, locale: "en" });
  expect(latest().state).toMatchObject({ applied: null, pending: "ko" });
  expect(save).not.toHaveBeenCalled();
  result(candidate);
  result(candidate);
  expect(save).toHaveBeenCalledExactlyOnceWith("ko", "1");
});

it("수신 중에 취소하거나 창을 닫으면 늦은 결과가 적용·저장되지 않는다", async () => {
  const { session, data, choose, read, result, latest, save } = windowSession();
  session.online(true);
  session.ready();
  session.settings(stored(null));
  choose({ intent: "confirm" });
  await read("en");
  const canceled = data()[0];
  choose({ intent: "cancel" });
  result(canceled);
  expect(latest().requestId).toBeGreaterThan(canceled.requestId);
  expect(latest().state).toMatchObject({ open: false, applied: null, pending: null });
  choose({ intent: "open" });
  choose({ intent: "select", locale: "ko" });
  choose({ intent: "confirm" });
  session.close();
  await read("ko");
  expect(data()).toEqual([canceled]);
  expect(save).not.toHaveBeenCalled();
});

it("다른 창의 저장값을 받는 중에 다른 초안을 골랐다 취소하면 그 저장값을 이어서 적용한다", async () => {
  const { session, choose, read, result, latest, load, save } = windowSession();
  session.online(true);
  session.ready();
  session.settings(stored("ko"));
  await read("ko");
  result();
  choose({ intent: "open" });
  session.settings(stored("en", "2"));
  expect(latest().state).toMatchObject({ applied: "ko", pending: "en" });
  choose({ intent: "select", locale: "zh-Hant" });
  expect(latest().state).toMatchObject({ draft: "zh-Hant", pending: null });
  choose({ intent: "cancel" });
  expect(latest().state).toMatchObject({ open: false, applied: "ko", pending: "en" });

  await read("en");
  result();
  session.settings(stored("en", "2"));
  expect(latest().state).toMatchObject({ open: false, applied: "en", pending: null });
  expect(load.mock.calls).toEqual([["ko"], ["en"]]);
  expect(save).not.toHaveBeenCalled();
});

it("같은 저장 판의 본문이 실패했으면 초안을 버려도 다시 요청하지 않는다", async () => {
  const { session, choose, read, result, latest, load, save } = windowSession();
  session.online(true);
  session.ready();
  session.settings(stored("ko"));
  await read("ko");
  result();
  choose({ intent: "open" });
  session.settings(stored("en", "2"));
  await read("en");
  result(undefined, false);
  expect(latest().state.issue).toBe("loadFailed");

  for (const locale of ["zh-Hant", "zh-Hans"] as const) {
    choose({ intent: "open" });
    choose({ intent: "select", locale });
    choose({ intent: "cancel" });
    session.settings(stored("en", "2"));
  }
  expect(latest().state).toMatchObject({ open: false, applied: "ko", pending: null });
  expect(load.mock.calls).toEqual([["ko"], ["en"]]);
  expect(save).not.toHaveBeenCalled();
});

it("다른 창의 저장값이 있어도 초안을 취소하면 이번 창의 임시 선택을 유지한다", async () => {
  const { session, choose, read, result, latest, load, save } = windowSession();
  session.online(true);
  session.ready();
  session.settings({ status: "invalid" });
  choose({ intent: "temporary" });
  await read("en");
  result();
  choose({ intent: "open" });
  session.settings(stored("ko", "2"));
  choose({ intent: "select", locale: "zh-Hant" });
  choose({ intent: "cancel" });

  expect(latest().state).toMatchObject({ open: false, applied: "en", temporary: "en", setting: stored("ko", "2"), pending: null });
  expect(load).toHaveBeenCalledExactlyOnceWith("en");
  expect(save).not.toHaveBeenCalled();
});

it("검사 실패 때 원래 자료와 설정을 유지하고 다시 불러올 수 있다", async () => {
  const { session, choose, read, result, latest, save } = windowSession();
  session.online(true);
  session.ready();
  session.settings(stored("ko"));
  await read("ko");
  result();
  choose({ intent: "open" });
  choose({ intent: "select", locale: "zh-Hans" });
  choose({ intent: "confirm" });
  await read("zh-Hans");
  result(undefined, false);
  expect(latest().state).toMatchObject({ applied: "ko", setting: stored("ko"), issue: "loadFailed", open: true });
  expect(save).not.toHaveBeenCalled();
  choose({ intent: "retryLoad" });
  await read("zh-Hans");
  result();
  expect(save).toHaveBeenCalledExactlyOnceWith("zh-Hans", "1");
});

it.each(["invalid", "error"] as const)("%s에서 재조회 또는 명시 임시 선택만 허용한다", async (status) => {
  const { session, choose, read, result, latest, load, reload, save } = windowSession();
  session.online(true);
  session.ready();
  session.settings({ status });
  expect(latest().state).toMatchObject({ open: true, setting: { status } });
  choose({ intent: "retryRead" });
  expect(reload).toHaveBeenCalledTimes(1);
  choose({ intent: "confirm" });
  expect(load).not.toHaveBeenCalled();
  choose({ intent: "temporary" });
  await read("en");
  result();
  session.ready();
  const replay = latest();
  expect(replay.state).toMatchObject({ applied: "en", temporary: "en", setting: { status } });
  result();
  session.settings(stored("ko", "2"));
  expect(latest().state).toMatchObject({ applied: "en", temporary: "en", setting: stored("ko", "2") });
  expect(save).not.toHaveBeenCalled();
});

it("복구 기능이 있는 무효 설정에서만 명시 복구를 허용하고, 자료 확인 뒤 새 판에 저장한다", async () => {
  const reply = deferred<LanguageSetting>();
  const repair = vi.fn(() => reply.promise);
  const { session, choose, read, result, latest, load, reload, save } = windowSession(repair);
  session.online(true);
  session.ready();
  session.settings({ status: "error" });
  expect(latest().state.canRepair).toBeUndefined();
  choose({ intent: "overwrite" });
  expect(load).not.toHaveBeenCalled();
  session.settings({ status: "invalid" });
  expect(latest().state.canRepair).toBe(true);
  expect(isLanguageToFrame(latest())).toBe(true);
  expect(isLanguageToFrame({ ...latest(), state: { ...latest().state, canRepair: 1 } })).toBe(false);
  choose({ intent: "retryRead" });
  expect(reload).toHaveBeenCalledTimes(1);
  choose({ intent: "temporary" });
  await read("en");
  result();
  expect(repair).not.toHaveBeenCalled();
  expect(save).not.toHaveBeenCalled();
  choose({ intent: "open" });
  choose({ intent: "select", locale: "ko" });
  choose({ intent: "overwrite" });
  await read("ko");
  expect(repair).not.toHaveBeenCalled();
  result();
  expect(repair).toHaveBeenCalledTimes(1);
  expect(save).not.toHaveBeenCalled();
  reply.resolve(stored(null, "repaired"));
  await Promise.resolve();
  expect(save).toHaveBeenCalledExactlyOnceWith("ko", "repaired");
  expect(latest().state.canRepair).toBeUndefined();
});

it("복구 옵션이 없거나 연결이 끊겼으면 명시 복구 요청을 받지 않는다", () => {
  const repair = vi.fn(async (): Promise<LanguageSetting> => stored(null));
  for (const [callback, connected] of [[undefined, true], [repair, false]] as const) {
    const { session, choose, latest, load, save } = windowSession(callback);
    session.online(connected);
    session.ready();
    session.settings({ status: "invalid" });
    if (!callback) expect(latest().state.canRepair).toBeUndefined();
    choose({ intent: "overwrite" });
    expect(load).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
  }
  expect(repair).not.toHaveBeenCalled();
});

it.each(["cancel", "close", "invalid bundle"] as const)("자료 검사 중 %s면 언어 설정을 복구하지 않는다", async (reason) => {
  const repair = vi.fn(async (): Promise<LanguageSetting> => stored(null));
  const { session, choose, read, result, save } = windowSession(repair);
  session.online(true);
  session.ready();
  session.settings({ status: "invalid" });
  choose({ intent: "overwrite" });
  await read("en");
  if (reason === "cancel") choose({ intent: "cancel" });
  if (reason === "close") session.close();
  result(undefined, reason !== "invalid bundle");
  expect(repair).not.toHaveBeenCalled();
  expect(save).not.toHaveBeenCalled();
});

it.each([true, false])("복구 중 또는 자료 검사 중 발견한 최신 저장값을 보여 주고 재확정한다 (%s)", async (whileRepairing) => {
  const reply = deferred<LanguageSetting>();
  const repair = vi.fn(() => reply.promise);
  const { session, choose, read, result, latest, save } = windowSession(repair);
  session.online(true);
  session.ready();
  session.settings({ status: "invalid" });
  choose({ intent: "overwrite" });
  await read("en");
  if (!whileRepairing) session.settings(stored("ko", "latest"));
  result();
  if (whileRepairing) {
    expect(repair).toHaveBeenCalledTimes(1);
    reply.resolve(stored("ko", "latest"));
    await Promise.resolve();
  } else expect(repair).not.toHaveBeenCalled();
  expect(latest().state).toMatchObject({ applied: "en", temporary: "en", setting: stored("ko", "latest"), issue: "conflict" });
  expect(save).not.toHaveBeenCalled();
  choose({ intent: "overwrite" });
  expect(save).toHaveBeenCalledExactlyOnceWith("en", "latest");
});

it.each(["failure", "close", "new selection", "new setting"] as const)("복구 중 %s면 이전 선택을 새 판에 저장하지 않는다", async (reason) => {
  const reply = deferred<LanguageSetting>();
  const repair = vi.fn(() => reply.promise);
  const { session, choose, read, result, latest, save } = windowSession(repair);
  session.online(true);
  session.ready();
  session.settings({ status: "invalid" });
  choose({ intent: "overwrite" });
  await read("en");
  result();
  expect(repair).toHaveBeenCalledTimes(1);
  if (reason === "close") session.close();
  if (reason === "new selection") {
    choose({ intent: "open" });
    choose({ intent: "select", locale: "zh-Hant" });
    choose({ intent: "temporary" });
    await read("zh-Hant");
    result();
  }
  if (reason === "new setting") session.settings(stored("ko", "newer"));
  reply.resolve(reason === "failure" ? { status: "invalid" } : stored(null, "repaired"));
  await Promise.resolve();
  expect(save).not.toHaveBeenCalled();
  if (reason === "failure") expect(latest().state).toMatchObject({ temporary: "en", issue: "saveFailed", canRepair: true });
  if (reason === "new selection") expect(latest().state).toMatchObject({ temporary: "zh-Hant", setting: stored(null, "repaired") });
  if (reason === "new setting") expect(latest().state).toMatchObject({ temporary: "en", setting: stored("ko", "newer"), issue: "conflict" });
});

it("실패한 첫 조회 창을 취소하고 다시 열어도 사용자가 확정하기 전에는 자료를 받지 않는다", () => {
  const { session, choose, latest, reload, load, save } = windowSession();
  session.online(true);
  session.ready();
  session.settings({ status: "error" });
  choose({ intent: "cancel" });
  expect(latest().state).toMatchObject({ open: false, setting: { status: "error" }, applied: null });
  choose({ intent: "open" });
  expect(latest().state.open).toBe(true);
  expect(reload).toHaveBeenCalledTimes(1);
  expect(load).not.toHaveBeenCalled();
  expect(save).not.toHaveBeenCalled();
});

it("연결 전 저장 언어는 복구 시 시작하지만 오프라인 임시 선택은 다시 저장하지 않는다", async () => {
  const { session, choose, read, result, latest, load, save } = windowSession();
  session.ready();
  session.settings(stored("ko"));
  expect(load).not.toHaveBeenCalled();
  session.online(true);
  await read("ko");
  result();
  session.online(false);
  choose({ intent: "open" });
  choose({ intent: "temporary" });
  expect(latest().state).toMatchObject({ applied: "ko", temporary: "ko", online: false });
  choose({ intent: "open" });
  choose({ intent: "select", locale: "ja" });
  choose({ intent: "temporary" });
  expect(latest().state).toMatchObject({ applied: "ko", issue: "offline" });
  session.online(true);
  expect(load.mock.calls).toEqual([["ko"]]);
  expect(save).not.toHaveBeenCalled();
});

it("저장 실패에 남은 임시 언어를 복구·재접속·외부 변경이 덮지 않고 최신값을 보고 재확정한다", async () => {
  const { session, choose, read, result, latest, save, writes, load } = windowSession();
  session.online(true);
  session.ready();
  session.settings(stored(null));
  choose({ intent: "confirm" });
  await read("en");
  result();
  writes[0].resolve({ status: "error", setting: stored(null) });
  await Promise.resolve();
  expect(latest().state).toMatchObject({ applied: "en", temporary: "en", issue: "saveFailed", open: true });
  session.online(false);
  session.settings(stored("ko", "2"));
  session.ready();
  result();
  session.online(true);
  expect(load.mock.calls).toEqual([["en"]]);
  expect(save).toHaveBeenCalledTimes(1);
  choose({ intent: "saveAgain" });
  expect(latest().state).toMatchObject({ issue: "conflict", setting: stored("ko", "2"), temporary: "en" });
  expect(save).toHaveBeenCalledTimes(1);
  choose({ intent: "overwrite" });
  expect(save).toHaveBeenLastCalledWith("en", "2");
  writes[1].resolve({ status: "saved", setting: stored("en", "3") });
  await Promise.resolve();
  expect(latest().state).toMatchObject({ applied: "en", temporary: null, issue: null, open: false });
});

it("충돌에서 복귀하면 최신 저장 자료를 검증하고 어떤 값도 다시 저장하지 않는다", async () => {
  const { session, choose, read, result, latest, save, writes } = windowSession();
  session.online(true);
  session.ready();
  session.settings(stored(null));
  choose({ intent: "confirm" });
  await read("en");
  result();
  writes[0].resolve({ status: "error", setting: stored("zh-Hant", "2") });
  await Promise.resolve();
  expect(latest().state).toMatchObject({ issue: "conflict", setting: stored("zh-Hant", "2") });
  choose({ intent: "restore" });
  await read("zh-Hant");
  expect(latest().state.applied).toBe("en");
  result();
  expect(latest().state).toMatchObject({ applied: "zh-Hant", temporary: null, issue: null, open: false });
  expect(save).toHaveBeenCalledTimes(1);
});

it("먼저 시작한 저장은 직렬화하고 그 성공을 새 선택의 성공으로 보지 않는다", async () => {
  const { session, choose, read, result, latest, save, writes } = windowSession();
  session.online(true);
  session.ready();
  session.settings(stored(null));
  choose({ intent: "confirm" });
  await read("en");
  result();
  choose({ intent: "open" });
  choose({ intent: "select", locale: "ko" });
  choose({ intent: "confirm" });
  await read("ko");
  result();
  expect(save.mock.calls).toEqual([["en", "1"]]);
  writes[0].resolve({ status: "saved", setting: stored("en", "2") });
  await Promise.resolve();
  expect(latest().state).toMatchObject({ applied: "ko", temporary: "ko", setting: stored("en", "2") });
  expect(save.mock.calls).toEqual([["en", "1"], ["ko", "2"]]);
  writes[1].resolve({ status: "saved", setting: stored("ko", "3") });
  await Promise.resolve();
  expect(latest().state).toMatchObject({ applied: "ko", temporary: null, setting: stored("ko", "3") });
});

it("쓰기 답보다 먼저 전달된 외부 설정을 이전 판의 쓰기 성공 응답으로 덮지 않는다", async () => {
  const { session, choose, read, result, latest, save, writes } = windowSession();
  session.online(true);
  session.ready();
  session.settings(stored(null));
  choose({ intent: "confirm" });
  await read("en");
  result();
  session.settings(stored("zh-Hant", "3"));
  writes[0].resolve({ status: "saved", setting: stored("en", "2") });
  await Promise.resolve();
  expect(latest().state).toMatchObject({ applied: "en", temporary: "en", issue: "conflict", setting: stored("zh-Hant", "3") });
  choose({ intent: "overwrite" });
  expect(save).toHaveBeenLastCalledWith("en", "3");
});

it("수신 중 프레임이 바뀌어도 최신 확인만 저장한다", async () => {
  const { session, choose, read, result, data, load, save } = windowSession();
  session.online(true);
  session.ready();
  session.settings(stored(null));
  choose({ intent: "confirm" });
  await read("en");
  const prior = data().at(-1)!;
  session.ready();
  const replay = data().at(-1)!;
  expect(replay.generation).toBeGreaterThan(prior.generation);
  result(prior);
  expect(save).not.toHaveBeenCalled();
  result(replay);
  expect(load).toHaveBeenCalledExactlyOnceWith("en");
  expect(save).toHaveBeenCalledExactlyOnceWith("en", "1");
});

it("잘못된 wire 필드나 모르는 명령을 거부하고 이미 지나간 세대·요청은 무시한다", () => {
  const { session, latest, choose, messages, load } = windowSession();
  session.online(true);
  session.ready();
  session.settings(stored(null));
  const { generation, requestId } = latest();
  const intent: LanguageFromFrame = { type: "languageIntent", intent: "select", locale: "ko", generation, requestId };
  const candidate = { type: "languageData", generation, requestId, locale: "ko", json: "{}" };
  expect(fromFrameSchema.safeParse(intent).success).toBe(true);
  expect(isLanguageToFrame(latest())).toBe(true);
  expect(isLanguageToFrame(candidate)).toBe(true);
  expect(isLanguageToFrame({ ...candidate, json: {} })).toBe(false);
  expect(isLanguageToFrame({ ...latest(), state: { ...latest().state, setting: { status: "ready", locale: "ko-KR", revision: "r" } } })).toBe(false);
  for (const bad of [
    { ...intent, generation: 0 }, { ...intent, requestId: 1.1 }, { ...intent, locale: "KO" }, { ...intent, intent: "unknown" },
    { ...intent, intent: "confirm" }, { type: "languageResult", generation, requestId, locale: "ko", ok: 1 },
  ]) expect(fromFrameSchema.safeParse(bad).success).toBe(false);
  choose({ intent: "select", locale: "zh-Hant" });
  const count = messages.length;
  session.receive(intent);
  expect(messages).toHaveLength(count);
  session.ready();
  session.receive({ ...intent, requestId: latest().requestId });
  expect(latest().state.draft).toBe("zh-Hant");
  expect(load).not.toHaveBeenCalled();
});
