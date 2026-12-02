import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { EXCALIDRAW_ASSET_PATH, EXCALIDRAW_VERSION } from '../excalidrawAssets';
import { cspReportOnlyDirectives } from '../cspPolicy';
import { copyExcalidrawFonts } from '../../../scripts/copy-excalidraw-fonts.mjs';
import { sliceBetween } from './helpers/sliceBetween';
import loader from '../../../scripts/webpack/excalidraw-no-cdn-fallback-loader.cjs';

// EXCALIDRAW-FONTS-001(2026-12-02 KST) — 설명판 · 노트 글꼴이 esm.sh에서 오던 것을 같은 출처로 돌렸다
// (로컬 로그인 순회에서 font-src https://esm.sh report-only 보고 약 2,000건 — 제3자 CDN 의존 · 사용자 IP 노출).
// 글꼴은 저장소에 두지 않고 빌드 때 node_modules에서 복사한다(14MB). 원본이 없으면 빌드가 멈춘다.
const ROOT = path.resolve(__dirname, '../../..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const IMPORTERS = ['src/components/classroom/TeachingBoardCanvas.jsx', 'src/components/classroom/BoardPresentation.jsx'];

describe('excalidraw 글꼴 — 같은 출처', () => {
  it('① 글꼴 경로는 같은 출처의 판 경로다(제3자 주소 · 판 없는 경로 금지)', () => {
    expect(EXCALIDRAW_ASSET_PATH).toBe(`/vendor/excalidraw/${EXCALIDRAW_VERSION}/`);
    expect(EXCALIDRAW_ASSET_PATH.startsWith('/')).toBe(true);
    expect(EXCALIDRAW_ASSET_PATH).not.toMatch(/^\/\/|:\/\/|esm\.sh|unpkg|jsdelivr/);
  });

  it('판 번호가 설치된 excalidraw · package.json 고정 판과 같다(판을 올리면 둘을 같이)', () => {
    const pkg = JSON.parse(read('package.json'));
    expect(pkg.dependencies['@excalidraw/excalidraw']).toBe(EXCALIDRAW_VERSION);
    const lock = JSON.parse(read('package-lock.json'));
    expect(lock.packages['node_modules/@excalidraw/excalidraw'].version).toBe(EXCALIDRAW_VERSION);
  });

  it('excalidraw를 부르는 파일은 모두 excalidrawAssets를 먼저 import한다', () => {
    const users = [];
    const walk = (dir) => {
      for (const ent of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
        const rel = path.join(dir, ent.name);
        if (ent.isDirectory()) { if (ent.name !== '__tests__') walk(rel); }
        else if (/\.(jsx?|mjs)$/.test(ent.name) && /from '@excalidraw\/excalidraw'/.test(read(rel))) users.push(rel);
      }
    };
    walk('src');
    expect(users.sort()).toEqual([...IMPORTERS].sort());
    for (const file of IMPORTERS) {
      const src = read(file);
      const head = sliceBetween(src, "'use client';", "from '@excalidraw/excalidraw'");
      expect(head, file).toContain("import '@/lib/excalidrawAssets';");
    }
    expect(read('src/lib/excalidrawAssets.js')).toMatch(/window\.EXCALIDRAW_ASSET_PATH = EXCALIDRAW_ASSET_PATH/);
  });

  it('② CSP font-src는 같은 출처만 — esm.sh를 허용 목록에 넣어 덮지 않는다', () => {
    const font = new Map(cspReportOnlyDirectives({ NEXT_PUBLIC_SUPABASE_URL: 'https://x.supabase.co' })).get('font-src');
    expect(font).toBe("'self' data:");
    expect(read('src/lib/cspPolicy.js')).not.toMatch(/esm\.sh/);
  });

  it('③ 빌드 복사가 글꼴 파일을 판 경로에 만든다 — 원본이 없거나 판이 어긋나면 멈춘다', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'exfonts-'));
    try {
      const { version, files, dest } = copyExcalidrawFonts({ rootDir: ROOT, publicDir: tmp });
      expect(version).toBe(EXCALIDRAW_VERSION);
      expect(dest).toBe(path.join(tmp, 'vendor/excalidraw', EXCALIDRAW_VERSION, 'fonts'));
      expect(files).toBeGreaterThan(100);
      // excalidraw가 기본으로 부르는 손글씨 · 한중일 글꼴이 실제로 있다
      expect(fs.readdirSync(path.join(dest, 'Excalifont')).some((f) => f.endsWith('.woff2'))).toBe(true);
      expect(fs.readdirSync(path.join(dest, 'Xiaolai')).some((f) => f.endsWith('.woff2'))).toBe(true);

      const fake = fs.mkdtempSync(path.join(os.tmpdir(), 'exroot-'));
      fs.mkdirSync(path.join(fake, 'src/lib'), { recursive: true });
      fs.copyFileSync(path.join(ROOT, 'src/lib/excalidrawAssets.js'), path.join(fake, 'src/lib/excalidrawAssets.js'));
      expect(() => copyExcalidrawFonts({ rootDir: fake, publicDir: tmp })).toThrow(/원본 글꼴이 없다/);
      const pkgDir = path.join(fake, 'node_modules/@excalidraw/excalidraw');
      fs.mkdirSync(path.join(pkgDir, 'dist/prod/fonts/X'), { recursive: true });
      fs.writeFileSync(path.join(pkgDir, 'dist/prod/fonts/X/a.woff2'), '');
      fs.writeFileSync(path.join(pkgDir, 'package.json'), JSON.stringify({ version: '0.0.1' }));
      expect(() => copyExcalidrawFonts({ rootDir: fake, publicDir: tmp })).toThrow(/0\.0\.1 ≠/);
      fs.rmSync(fake, { recursive: true, force: true });
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('esm.sh 예비 주소를 빌드에서 뺀다 — Chrome은 받지 않는 예비 주소도 FontFace를 만들 때 CSP로 검사해 보고한다', () => {
    const dist = path.join(ROOT, 'node_modules/@excalidraw/excalidraw/dist');
    const defining = ['prod', 'dev'].flatMap((d) => fs.readdirSync(path.join(dist, d))
      .filter((f) => f.endsWith('.js'))
      .map((f) => path.join(dist, d, f))
      .filter((f) => fs.readFileSync(f, 'utf8').includes('ASSETS_FALLBACK_URL')));
    expect(defining.length).toBe(2); // prod · dev 각 한 파일
    for (const file of defining) {
      const src = fs.readFileSync(file, 'utf8');
      expect(src, file).toMatch(/\.push\(new URL\([^)]*ASSETS_FALLBACK_URL\)\)/);
      const out = loader.stripCdnFallback(src, file);
      expect(out, file).not.toMatch(/\.push\(new URL\([^)]*ASSETS_FALLBACK_URL\)\)/);
      expect(out.length, file).toBe(src.length - src.match(/[\w$]+\.push\(new URL\([^)]*ASSETS_FALLBACK_URL\)\)/)[0].length + 'void 0'.length);
    }
    // 모양이 바뀌면(못 찾음 · 두 번) 조용히 지나가지 않고 빌드를 멈춘다. 예비 주소가 없는 파일은 그대로.
    expect(() => loader.stripCdnFallback('x.ASSETS_FALLBACK_URL;', 'f.js')).toThrow(/0번/);
    expect(() => loader.stripCdnFallback('a.push(new URL(n,j.ASSETS_FALLBACK_URL));b.push(new URL(n,j.ASSETS_FALLBACK_URL))', 'f.js')).toThrow(/2번/);
    expect(loader.stripCdnFallback('let a=1', 'f.js')).toBe('let a=1');
    const rule = sliceBetween(read('next.config.mjs'), 'config.module.rules.push({', 'return config;');
    expect(rule).toContain("excalidraw-no-cdn-fallback-loader.cjs");
    expect(rule).toContain('(?:prod|dev)');
  });

  it('빌드 진입점 · dev가 복사를 부르고, 복사본은 저장소에 들어가지 않으며, 1년 immutable 캐시다', () => {
    expect(read('scripts/next-build.mjs')).toMatch(/copyExcalidrawFonts\(\);\n[^\n]*\n\s+process\.exitCode = await runNextBuild/);
    expect(JSON.parse(read('package.json')).scripts.predev).toMatch(/&& node scripts\/copy-excalidraw-fonts\.mjs$/);
    expect(read('.gitignore').split('\n')).toContain('/public/vendor/excalidraw/');
    const rule = sliceBetween(read('next.config.mjs'), "source: '/vendor/excalidraw/:path*'", '},');
    expect(rule).toContain("value: 'public, max-age=31536000, immutable'");
  });
});
