import { useLayoutEffect, useRef } from "react";
import type { Locale } from "../shared/copy/locale";
import type { LanguageSetting } from "../shared/frame-protocol";
import type { LanguageSaveResult } from "./language";

const error = { status: "error" } as const;

export type DeviceLanguageSettings = (
  | { status: "loading" | "error" }
  | { status: "invalid"; revision: string }
  | { status: "ready"; revision: string; values: { locale: Locale | null } }
) & {
  reload(): Promise<void>;
  save(values: { locale: Locale | null }, revision: string): Promise<boolean>;
  reset(): Promise<boolean>;
};

function languageSnapshot(device: DeviceLanguageSettings): LanguageSetting {
  return device.status === "ready" ? { status: "ready", locale: device.values.locale, revision: device.revision }
    : { status: device.status };
}

export function summaryLocale(status: LanguageSetting["status"], stored: Locale | null, last: Locale | null, recommended: Locale): Locale {
  if (status === "ready") return stored ?? recommended;
  if (status === "loading" || status === "error") return last ?? recommended;
  return recommended;
}

export function useSavedLocale(device: DeviceLanguageSettings, recommended: Locale): Locale {
  const last = useRef<Locale | null>(null);
  const stored = device.status === "ready" ? device.values.locale : undefined;
  useLayoutEffect(() => {
    if (stored !== undefined) last.current = stored;
  }, [stored]);
  return summaryLocale(device.status, stored ?? null, last.current, recommended);
}

export type LanguageSettings = {
  reload(): Promise<void>;
  save(locale: Locale, revision: string): Promise<LanguageSaveResult>;
  repair(): Promise<LanguageSetting>;
  observe(next: DeviceLanguageSettings): void;
  close(): void;
};

export type LanguageWriteLock = (signal: AbortSignal, run: () => Promise<boolean>) => Promise<boolean>;

/** SDK의 reload()에는 값이 없으므로 완료 이후 React가 커밋한 스냅샷을 사용한다. */
export function createLanguageSettings(
  publish: (setting: LanguageSetting) => void,
  afterCommit: (done: () => void) => void,
  lock?: LanguageWriteLock,
): LanguageSettings {
  const abort = lock === undefined ? undefined : new AbortController();
  let device: DeviceLanguageSettings | null = null;
  let last: LanguageSetting | null = null;
  let opened = false, closed = false;
  let reading: Promise<void> | null = null;
  let mutation: { kind: "save"; result: Promise<LanguageSaveResult> }
    | { kind: "repair"; result: Promise<LanguageSetting> }
    | null = null;

  function emit(next: LanguageSetting): void {
    if (closed || (last?.status === next.status && (next.status !== "ready" ||
      (last.status === "ready" && last.revision === next.revision && last.locale === next.locale)))) return;
    last = next;
    publish(next);
  }

  async function read(): Promise<boolean> {
    if (device === null) return false;
    try {
      await device.reload();
      if (closed) return false;
      // Promise.withResolvers is not available in every supported React Native runtime.
      await new Promise<void>(afterCommit);
      return !closed;
    } catch {
      return false;
    }
  }

  function reload(): Promise<void> {
    if (closed) return Promise.resolve();
    if (mutation) return mutation.result.then(reload);
    if (reading) return reading;
    reading = read().then((ok) => {
      reading = null;
      opened = true;
      if (mutation === null) emit(ok && device !== null ? languageSnapshot(device) : error);
    });
    return reading;
  }

  async function persist(
    target: { status: "ready" | "invalid"; revision: string },
    write: (source: DeviceLanguageSettings) => Promise<boolean>,
  ): Promise<boolean> {
    const run = async () => {
      const source = device;
      return !closed && source?.status === target.status && source.revision === target.revision && await write(source);
    };
    // 잠금에는 SDK 호출만 넣는다. React가 새 스냅샷을 커밋하기 전에 반드시 반환한다.
    // Web Locks가 없으면 SDK의 판 비교는 같은 JS 런타임에서만 직렬화된다.
    try {
      return lock && abort ? await lock(abort.signal, run) : await run();
    } catch {
      return false;
    }
  }

  async function write(locale: Locale, revision: string): Promise<LanguageSaveResult> {
    if (!await read() || device === null) {
      last = error;
      return { status: "error", setting: error };
    }
    const source = languageSnapshot(device);
    let saved = false;
    let setting = source;
    if (source.status === "ready" && source.revision === revision) {
      saved = await persist(source, (current) => current.save({ locale }, revision));
      if (closed) return { status: "error" };
      const confirmed = await read();
      if (closed) return { status: "error" };
      setting = confirmed && device !== null ? languageSnapshot(device) : error;
    }
    // 쓰기 결과에 포함한 판은 구독으로 중복 전달하지 않는다.
    last = setting;
    return saved && setting.status === "ready" && setting.locale === locale
      ? { status: "saved", setting } : { status: "error", setting };
  }

  function save(locale: Locale, revision: string): Promise<LanguageSaveResult> {
    if (closed) return Promise.resolve({ status: "error" });
    if (mutation) return mutation.result.then(() => save(locale, revision));
    if (reading) return reading.then(() => save(locale, revision));
    const result = write(locale, revision).finally(() => { mutation = null; });
    mutation = { kind: "save", result };
    return result;
  }

  async function resetInvalid(): Promise<LanguageSetting> {
    const checked = !closed && await read();
    if (!checked || closed || device === null) return error;
    if (device.status !== "invalid") return languageSnapshot(device);
    await persist(device, (current) => current.reset());
    const rechecked = !closed && await read();
    return rechecked && !closed && device !== null ? languageSnapshot(device) : error;
  }

  function repair(): Promise<LanguageSetting> {
    if (closed) return Promise.resolve(error);
    if (mutation) return mutation.kind === "repair" ? mutation.result : mutation.result.then(repair);
    const result = (reading ?? Promise.resolve()).then(resetInvalid).then((setting) => {
      last = setting;
      return setting;
    }).finally(() => { mutation = null; });
    mutation = { kind: "repair", result };
    return result;
  }

  return {
    reload, save, repair,
    observe(next: DeviceLanguageSettings): void {
      if (closed) return;
      device = next;
      if (opened && !reading && !mutation) emit(languageSnapshot(next));
    },
    close(): void {
      closed = true;
      device = null;
      abort?.abort();
    },
  };
}
