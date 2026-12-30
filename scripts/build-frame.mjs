// 웹 화면(frame/)을 한 HTML로 묶어 client/generated/frame-html.ts로 쓴다.
import { build } from "esbuild";
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const outPath = join(root, "client", "generated", "frame-html.ts");

export async function frameHtml(entry, plugins) {
  const js = await build({
    entryPoints: [join(root, "frame", entry)],
    bundle: true,
    write: false,
    minify: true,
    format: "iife",
    target: "es2020",
    platform: "browser",
    legalComments: "none",
    charset: "utf8",
    plugins,
  });
  const css = await build({
    entryPoints: [join(root, "frame", "style.css")],
    bundle: true,
    write: false,
    minify: true,
    loader: { ".png": "dataurl" },
  });

  // 본문 안의 </script는 문서가 끊기지 않게 \/ 처리한다. $ 치환을 막으려고 replace에는 함수를 쓴다.
  const script = js.outputFiles[0].text.replace(/<\/script/gi, () => "<\\/script");
  const html = `<style>${css.outputFiles[0].text}</style><div id="app"></div><script>${script}</script>`;
  return html;
}

if (import.meta.main ?? (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url))) {
  const check = process.argv.includes("--check");
  const { buildContent } = await import("./build-content.mjs");
  await buildContent(check);
  const html = await frameHtml("main.ts");
  const contents = `// scripts/build-frame.mjs가 만든다. 손으로 고치지 않는다.\nexport const frameHtml: string = ${JSON.stringify(html)};\n`;

  if (check) {
    let current = null;
    try {
      current = readFileSync(outPath, "utf8");
    } catch {
      current = null;
    }
    if (current !== contents) {
      process.stderr.write("client/generated/frame-html.ts가 소스와 다릅니다. npm run build:frame을 돌려 주세요.\n");
      process.exit(1);
    }
    process.exit(0);
  }

  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, contents);
}
