import { build } from "esbuild";
import { copyFileSync, lstatSync, mkdirSync, realpathSync, writeFileSync, readdirSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { frameHtml } from "./build-frame.mjs";
import { artJson, packs } from "./build-art.mjs";
import { contentFiles, contentPlugin } from "./build-content.mjs";

const requested = resolve(process.argv[2] ?? "dist/orca");
const temp = resolve(tmpdir());
const fromTemp = relative(temp, requested);
// The OS temp directory itself can be behind an alias such as /var on macOS.
const dir = fromTemp && !isAbsolute(fromTemp) && fromTemp !== ".." && !fromTemp.startsWith(`..${sep}`)
  ? resolve(realpathSync(temp), fromTemp) : requested;
const languages = ["ko", "en", "zh-Hans", "zh-Hant", "ja"];
const expected = {
  root: ["worker.mjs", "panel.html", "orca-plugin.json", "icon.png", "cover.png", "gameplay.webp", "LICENSE", "LICENSE-zod"],
  art: packs.map(([pack]) => `${pack}.json`),
  locales: languages.map((locale) => `${locale}.json`),
};

function validateOutput() {
  for (let path = dirname(dir); path !== dirname(path); path = dirname(path)) {
    const info = lstatSync(path, { throwIfNoEntry: false });
    if (info !== undefined && !info.isDirectory()) throw Error(`Unexpected Orca package entry: ${path}`);
  }
  validateDirectory(dir, "root");
}

function validateDirectory(path, group) {
  const info = lstatSync(path, { throwIfNoEntry: false });
  if (info === undefined) return;
  if (!info.isDirectory()) throw Error(`Unexpected Orca package entry: ${relative(dir, path) || "."}`);
  for (const name of readdirSync(path)) {
    const child = join(path, name);
    if (group === "root" && (name === "art" || name === "locales")) {
      validateDirectory(child, name);
    } else {
      const file = lstatSync(child);
      if (!expected[group].includes(name) || !file.isFile() || file.nlink !== 1) {
        throw Error(`Unexpected Orca package entry: ${relative(dir, child)}`);
      }
    }
  }
}

validateOutput();
const { files: generated, json } = await contentFiles(false);
const plugins = [contentPlugin(generated)];
const worker = await build({
  entryPoints: ["orca/worker.ts"],
  write: false,
  bundle: true,
  platform: "node",
  target: "node22",
  format: "esm",
  minify: true,
  charset: "utf8",
  plugins,
});
const html = await frameHtml("orca.ts", plugins);
if (Buffer.byteLength(html) > 10 * 1024 ** 2) throw Error("Orca panel size");
validateOutput();
mkdirSync(join(dir, "art"), { recursive: true });
mkdirSync(join(dir, "locales"), { recursive: true });
writeFileSync(join(dir, "worker.mjs"), worker.outputFiles[0].contents);
writeFileSync(join(dir, "panel.html"), html);
for (const [pack] of packs) writeFileSync(join(dir, "art", pack + ".json"), artJson(pack));
for (const locale of languages) writeFileSync(join(dir, "locales", `${locale}.json`), json[locale]);
copyFileSync("orca/orca-plugin.json", join(dir, "orca-plugin.json"));
copyFileSync("art/brand/icon.png", join(dir, "icon.png"));
for (const image of ["cover.png", "gameplay.webp"]) copyFileSync(image, join(dir, image));
copyFileSync("LICENSE", join(dir, "LICENSE"));
copyFileSync("node_modules/zod/LICENSE", join(dir, "LICENSE-zod"));
const files = readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile());
const bytes = files.reduce((n, f) => n + statSync(join(f.parentPath, f.name)).size, 0);
if (files.length > 2000 || bytes > 50 * 1024 ** 2) throw Error("Orca package size");
console.log(`${files.length} files, ${bytes} bytes, HTML ${Buffer.byteLength(html)} bytes`);
