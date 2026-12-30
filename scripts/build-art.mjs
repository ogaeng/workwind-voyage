// art의 묶음 폴더마다 *.webp를 이름순으로 묶어 server/generated/art-<묶음>.ts로 쓴다.
import { mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const limit = 1_000_000;
const check = process.argv.includes("--check");

function fail(message) {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

export const packs = [["near", "artNear"], ["fog", "artFog"], ["crew", "artCrew"], ["far", "artFar"], ["off", "artOff"], ["dream", "artDream"]];
export function artJson(pack) {
  const dir = join(root, "art", pack);
  const names = readdirSync(dir).filter((f) => f.endsWith(".webp")).sort();
  const files = names.map((f) => {
    // 손실 없는 WebP: 21번째 바이트부터 14비트씩 가로-1, 세로-1이다.
    const webp = readFileSync(join(dir, f));
    if (webp.toString("latin1", 12, 16) !== "VP8L") throw new Error(`${f}: 손실 없는 WebP가 아닙니다.`);
    const bits = webp.readUInt32LE(21);
    return { name: f.slice(0, -5), w: (bits & 0x3fff) + 1, h: ((bits >>> 14) & 0x3fff) + 1, b64: webp.toString("base64") };
  });
  return JSON.stringify({ files });
}

const main = import.meta.main ?? (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url));
if (main) for (const [pack, constant] of packs) {
  const outPath = join(root, "server", "generated", `art-${pack}.ts`);
  const contents = `// scripts/build-art.mjs가 만든다. 손으로 고치지 않는다.\nexport const ${constant}: string = ${JSON.stringify(artJson(pack))};\n`;
  if (contents.length > limit) fail(`${pack} 그림 묶음이 ${limit}자를 넘었습니다(${contents.length}자). 그림을 줄여 주세요.`);

  if (check) {
    let current = null;
    try { current = readFileSync(outPath, "utf8"); } catch { /* 아직 없으면 다른 것으로 본다 */ }
    if (current !== contents) fail(`server/generated/art-${pack}.ts가 소스와 다릅니다. npm run build:art을 돌려 주세요.`);
    continue;
  }
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, contents);
}
