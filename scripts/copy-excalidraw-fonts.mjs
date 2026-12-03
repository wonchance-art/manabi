#!/usr/bin/env node
// excalidraw 글꼴을 같은 출처로 — node_modules/@excalidraw/excalidraw/dist/prod/fonts → public/vendor/excalidraw/<판>/fonts
// (EXCALIDRAW-FONTS-001, 2026-12-02 KST). 저장소에는 두지 않는다(14MB, .gitignore). 빌드 진입점(scripts/next-build.mjs — 배포 · e2e 빌드)과
// predev가 부른다. 원본이 없거나 판이 src/lib/excalidrawAssets.js와 다르면 멈춘다 — 조용히 esm.sh로 돌아가지 않게.
import { cpSync, existsSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

export function expectedVersion(rootDir = root) {
  const m = readFileSync(join(rootDir, 'src/lib/excalidrawAssets.js'), 'utf8').match(/EXCALIDRAW_VERSION = '([^']+)'/);
  if (!m) throw new Error('[copy-excalidraw-fonts] src/lib/excalidrawAssets.js에 EXCALIDRAW_VERSION이 없다');
  return m[1];
}

function countFiles(dir) {
  return readdirSync(dir).reduce((n, name) => { const p = join(dir, name); return n + (statSync(p).isDirectory() ? countFiles(p) : 1); }, 0);
}

/** 복사하고 { version, files, dest }를 돌려준다. 실패는 throw. */
export function copyExcalidrawFonts({ rootDir = root, publicDir = join(rootDir, 'public') } = {}) {
  const pkg = join(rootDir, 'node_modules/@excalidraw/excalidraw');
  const src = join(pkg, 'dist/prod/fonts');
  if (!existsSync(src)) throw new Error(`[copy-excalidraw-fonts] 원본 글꼴이 없다: ${src}`);
  const installed = JSON.parse(readFileSync(join(pkg, 'package.json'), 'utf8')).version;
  const version = expectedVersion(rootDir);
  if (installed !== version) throw new Error(`[copy-excalidraw-fonts] 설치된 excalidraw ${installed} ≠ excalidrawAssets.js ${version} — 두 곳을 같이 올린다`);
  const files = countFiles(src);
  if (!files) throw new Error(`[copy-excalidraw-fonts] 원본 글꼴이 비어 있다: ${src}`);
  const base = join(publicDir, 'vendor/excalidraw');
  rmSync(base, { recursive: true, force: true }); // 옛 판 경로를 남기지 않는다
  const dest = join(base, version, 'fonts');
  cpSync(src, dest, { recursive: true });
  return { version, files, dest };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const { version, files, dest } = copyExcalidrawFonts();
    console.log(`[copy-excalidraw-fonts] excalidraw ${version} 글꼴 ${files}개 → ${dest}`);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
