import { build } from "esbuild";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");

async function withBundle(input, useBundle) {
  const dir = mkdtempSync(join(tmpdir(), "voyage-content-"));
  try {
    const outfile = join(dir, "source.mjs");
    await build({
      ...input,
      outfile,
      bundle: true,
      platform: "node",
      format: "esm",
    });
    return useBundle(await import(pathToFileURL(outfile).href));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function withSource(useSource) {
  return withBundle({ entryPoints: [join(here, "i18n", "source.ts")] }, useSource);
}

export async function contentFiles(includeServer = true) {
  return withBundle({ entryPoints: [join(here, "i18n", "runtime.ts")] }, ({ runtimeFiles }) => runtimeFiles(includeServer));
}

export async function buildContent(check) {
  const { files } = await contentFiles();
  for (const [path, contents] of Object.entries(files)) {
    const out = join(root, path);
    let current;
    try {
      current = readFileSync(out, "utf8");
    } catch (err) {
      if (err.code !== "ENOENT") throw err;
    }
    if (current === contents) continue;
    if (check) throw new Error(`${path}가 소스와 다릅니다. node scripts/build-content.mjs를 실행해 주세요.`);
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, contents);
  }
}

export function contentPlugin(files) {
  return {
    name: "workwind-content",
    setup(build) {
      build.onResolve({ filter: /\/generated\// }, ({ path, resolveDir }) => {
        const target = resolve(resolveDir, path.endsWith(".ts") ? path : `${path}.ts`);
        if (Object.hasOwn(files, relative(root, target))) return { path: target, namespace: "workwind-content" };
      });
      build.onLoad({ filter: /.*/, namespace: "workwind-content" }, ({ path }) => ({
        contents: files[relative(root, path)],
        resolveDir: dirname(path),
        loader: "ts",
      }));
    },
  };
}

const usage = `사용법: node scripts/build-content.mjs [--list | --messages | --check | --brief |
  --validate <en|zh-Hans|zh-Hant|ja> <pilot|all> | --review <en|zh-Hans|zh-Hant|ja> <pilot|all> |
  --preview <ko|en|zh-Hans|zh-Hant|ja> <pilot|all> | --export <ko|en|zh-Hans|zh-Hant|ja>]`;

const commands = new Map(Object.entries({
  "--brief": "export const run = briefRows;",
  "--validate": `
    import { loadTranslations } from "./i18n/translations";
    import { reviewRows } from "./i18n/review";
    export function run(locale, scope) {
      const rows = briefRows();
      return reviewRows(locale, rows, scope, loadTranslations(locale, rows, scope));
    }`,
  "--review": `
    import { loadTranslations } from "./i18n/translations";
    import { checkReview, reviewRows } from "./i18n/review";
    export function run(locale, scope) {
      const rows = briefRows();
      const data = loadTranslations(locale, rows, scope);
      checkReview(locale, rows, scope, data);
      return reviewRows(locale, rows, scope, data);
    }`,
  "--preview": `
    import { loadTranslations } from "./i18n/translations";
    import { preview } from "./i18n/preview";
    export function run(locale, scope) {
      const rows = briefRows();
      return locale === "ko" ? preview("ko", rows, scope) : preview(locale, rows, scope, loadTranslations(locale, rows, scope));
    }`,
  "--export": `
    import { exportLocale } from "./i18n/export";
    export function run(locale) { return exportLocale(locale, briefRows()); }`,
}));

async function main(args) {
  const [option, locale, scope] = args;
  if (option === undefined || (option === "--check" && args.length === 1)) {
    await buildContent(option === "--check");
    return;
  }
  if ((option === "--list" || option === "--messages") && args.length === 1) {
    const rows = await withSource(({ sourceRows, messageRows }) => option === "--list" ? sourceRows() : messageRows());
    process.stdout.write(`${JSON.stringify(rows, null, 2)}\n`);
    return;
  }

  const validScope = scope === "pilot" || scope === "all";
  let valid;
  switch (option) {
    case "--brief": valid = args.length === 1; break;
    case "--validate":
    case "--review":
    case "--preview": valid = args.length === 3 && validScope; break;
    case "--export": valid = args.length === 2; break;
  }
  if (!valid) throw new Error(usage);
  const entry = {
    stdin: {
      contents: `
        import { briefRows } from "./i18n/brief";
        export { isLocale } from "../shared/copy/locale";
        export { isTarget } from "./i18n/translations";
        ${commands.get(option)}`,
      resolveDir: here,
    },
  };
  const result = await withBundle(entry, ({ run, isLocale, isTarget }) => {
    const allowed = option === "--brief" ||
      (option === "--export" ? isLocale(locale) : isTarget(locale) || (option === "--preview" && locale === "ko"));
    if (!allowed) throw new Error(usage);
    return run(locale, scope);
  });
  process.stdout.write(option === "--preview" ? result : `${JSON.stringify(result, null, option === "--export" ? 0 : 2)}\n`);
}

if (import.meta.main ?? (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url))) {
  try {
    await main(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
}
