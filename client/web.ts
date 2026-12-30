import type { LanguageWriteLock } from "./language-settings";

type WebLocks = {
  request(name: string, options: { signal: AbortSignal }, run: () => Promise<boolean>): Promise<boolean>;
};

// Device settings are shared across hosts in one browser profile. Do not key the lock by host.
const lockName = "workwind-voyage:device:language";

export function webLanguageWriteLock(platform: string): LanguageWriteLock | undefined {
  if (platform !== "web") return;
  const browser = globalThis as typeof globalThis & { navigator?: { locks?: WebLocks } };
  const locks = browser.navigator?.locks;
  if (typeof locks?.request !== "function") return;

  return async (signal, run) => {
    let started = false;
    try {
      return await locks.request(lockName, { signal }, () => {
        started = true;
        return run();
      });
    } catch (cause) {
      // A browser may expose the API while disallowing it in this context.
      if (!started && !signal.aborted && cause instanceof Error &&
        (cause.name === "SecurityError" || cause.name === "NotSupportedError")) return run();
      throw cause;
    }
  };
}
