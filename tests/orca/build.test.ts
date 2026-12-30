import { it, expect } from "vitest";
import { execFileSync } from "node:child_process";
import { existsSync, linkSync, lstatSync, mkdirSync, readFileSync, readdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { readBundle } from "../../shared/copy/bundle";
import { LOCALES } from "../../shared/copy/locale";
import { language } from "../../shared/generated/language";
import { locales } from "../../server/generated/locales";

const packs = ["near", "fog", "crew", "far", "off", "dream"];
const build = (dir: string) => execFileSync(process.execPath, ["scripts/build-orca.mjs", dir]);

it("묶음에 원본 그림과 전용 입구, 지원 언어의 검수된 본문만 들어간다", () => {
  const dir = mkdtempSync(join(tmpdir(), "wv-package-"));
  try {
    build(dir);
    const manifest = JSON.parse(readFileSync(join(dir, "orca-plugin.json"), "utf8"));
    expect(manifest.contributes.settings.find(({ key }: { key: string }) => key === "language")).toMatchObject({
      default: "unset",
      enum: ["unset", ...LOCALES],
      enumLabels: [expect.any(String), ...LOCALES.map((locale) => language[locale].self)],
    });
    const files = readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile())
      .map((f) => relative(dir, join(f.parentPath, f.name))).sort();
    expect(files).toEqual([
      "worker.mjs", "panel.html", "orca-plugin.json", manifest.icon, "LICENSE", "LICENSE-zod",
      manifest.cover.path, ...manifest.screenshots.map((shot: { path: string }) => shot.path),
      ...packs.map((pack) => `art/${pack}.json`),
      ...LOCALES.map((locale) => `locales/${locale}.json`),
    ].sort());
    expect(readFileSync(join(dir, manifest.icon))).toEqual(readFileSync("art/brand/icon.png"));
    for (const image of [manifest.cover, ...manifest.screenshots]) {
      expect(image.alt.trim()).not.toBe("");
      expect(readFileSync(join(dir, image.path))).toEqual(readFileSync(image.path));
    }
    const panel = readFileSync(join(dir, "panel.html"), "utf8");
    expect(panel).toContain(`data:image/png;base64,${readFileSync("art/brand/workwind.png", "base64")}`);
    for (const pack of packs) {
      const { files } = JSON.parse(readFileSync(join(dir, "art", pack + ".json"), "utf8"));
      expect(files.map((f: { name: string }) => f.name + ".webp")).toEqual(
        readdirSync(join("art", pack))
          .filter((n) => n.endsWith(".webp"))
          .sort(),
      );
      for (const f of files) expect(f.b64).toBe(readFileSync(join("art", pack, f.name + ".webp"), "base64"));
    }
    const outputs = LOCALES.map((locale) => {
      const path = join(dir, "locales", `${locale}.json`);
      const json = readFileSync(path, "utf8");
      expect(Buffer.byteLength(json)).toBeLessThanOrEqual(1024 ** 2);
      expect(json).toBe(locales[locale]);
      const bundle = readBundle(json, locale);
      const text = bundle.entries.find(([key]) => key === "ports/salt/text")?.[1];
      expect(typeof text).toBe("string");
      return { path, json, text: String(text) };
    });
    for (const file of ["panel.html", "worker.mjs"]) {
      const entry = readFileSync(join(dir, file), "utf8");
      expect(entry).not.toMatch(/@getpaseo|window\.parent\.postMessage|\/Users\//);
      for (const { text } of outputs) expect(entry).not.toContain(text);
    }
    build(dir);
    for (const { path, json } of outputs) expect(readFileSync(path, "utf8")).toBe(json);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

it.each(["unknown", "root link", "parent link", "art link", "locales link", "locale file link", "hard link", "extra locale"] as const)(
  "%s 경로를 출력 파일을 쓰기 전에 거부한다", (entry) => {
    const temp = mkdtempSync(join(tmpdir(), "wv-package-"));
    try {
      const target = join(temp, "out"), outside = join(temp, "outside");
      const dir = entry === "parent link" ? join(target, "package") : target;
      mkdirSync(outside);
      const sentinel = join(outside, "keep");
      writeFileSync(sentinel, "unchanged");
      if (entry === "root link" || entry === "parent link") symlinkSync(outside, target, "dir");
      else {
        mkdirSync(dir);
        if (entry === "unknown") writeFileSync(join(dir, "old.txt"), "keep");
        if (entry === "art link") symlinkSync(outside, join(dir, "art"), "dir");
        if (entry === "locales link") symlinkSync(outside, join(dir, "locales"), "dir");
        if (entry === "hard link") linkSync(sentinel, join(dir, "panel.html"));
        if (entry === "locale file link" || entry === "extra locale") {
          const folder = join(dir, "locales");
          mkdirSync(folder);
          if (entry === "locale file link") symlinkSync(sentinel, join(folder, "en.json"), "file");
          else writeFileSync(join(folder, "fr.json"), "keep");
        }
      }
      expect(() => build(dir)).toThrow(/Unexpected Orca package entry/);
      expect(readFileSync(sentinel, "utf8")).toBe("unchanged");
      expect(readdirSync(outside)).toEqual(["keep"]);
      expect(existsSync(join(dir, "worker.mjs"))).toBe(false);
      if (entry === "hard link") expect(lstatSync(join(dir, "panel.html")).nlink).toBe(2);
    } finally {
      rmSync(temp, { recursive: true, force: true });
    }
  },
);
