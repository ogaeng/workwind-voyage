/** 그림 한 장에서 쓰는 것만. */
type Picture = { name: string; b64: string };

/** 묶음에서 쓸 수 있는 한 장만 골라 낸다. */
function picture(item: unknown): Picture | null {
  if (item === null || typeof item !== "object" || !("name" in item) || !("b64" in item)) return null;
  const name: unknown = item.name;
  const b64: unknown = item.b64;
  if (typeof name !== "string" || name === "") return null;
  if (typeof b64 !== "string") return null;
  return { name, b64 };
}

/**
 * art 묶음 JSON을 이름 → 그림으로 싼다.
 * 이상한 묶음과 깨진 그림은 빼고 절대 던지지 않는다.
 */
export function loadArt(json: string): Promise<Map<string, HTMLImageElement>> {
  // 묶음이 올 때까지 그림이 싣는 이를 기다려야 한다. withResolvers는 묶음 목표(es2020)에 없다.
  return new Promise((resolve) => {
    const map = new Map<string, HTMLImageElement>();
    let files: unknown;
    try {
      const parsed: unknown = JSON.parse(json);
      files = parsed !== null && typeof parsed === "object" && "files" in parsed ? parsed.files : undefined;
    } catch {
      resolve(map);
      return;
    }
    if (!Array.isArray(files)) {
      resolve(map);
      return;
    }
    let left = 0;
    for (const item of files) {
      const p = picture(item);
      if (p === null) continue;
      const img = new Image();
      left += 1;
      const done = (): void => {
        img.onload = img.onerror = null;
        left -= 1;
        if (left === 0) resolve(map);
      };
      img.onload = () => {
        map.set(p.name, img);
        done();
      };
      img.onerror = () => done();
      img.src = `data:image/webp;base64,${p.b64}`;
    }
    if (left === 0) resolve(map);
  });
}
