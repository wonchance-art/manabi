// excalidraw 글꼴의 esm.sh 예비 주소를 빌드에서 뺀다(EXCALIDRAW-FONTS-001, 2026-12-02 KST).
// excalidraw 0.18은 EXCALIDRAW_ASSET_PATH(같은 출처 /vendor/excalidraw/<판>/)를 첫 주소로 쓰고도 esm.sh 주소를 늘 덧붙인다
// (ExcalidrawFontFace.createUrls — 공개되지 않은 정적 값이라 런타임에서 끌 수 없다). Chrome은 FontFace를 만들 때 src의 모든 주소를
// CSP로 검사해, 받지도 않는 esm.sh 주소마다 font-src 보고를 낸다(로컬 e2e 실측: 같은 출처 글꼴이 정상이어도 설명판 · 노트 한 번에 수백 건).
// 같은 출처 글꼴이 없으면 브라우저 기본 글꼴로 그린다 — 제3자로 조용히 돌아가지 않는다(오케스트레이터 조건 12/2).
// 고정 판(0.18.1)의 그 한 줄만 고친다. 글꼴 예비 주소를 정의한 파일에서 그 줄을 정확히 한 번 찾지 못하면 빌드를 멈춘다 —
// excalidraw를 올렸는데 모양이 바뀌었다면 이 로더도 같이 본다(계약: src/lib/__tests__/excalidrawFonts.test.js).
const FALLBACK_PUSH = /\b[\w$]+\.push\(new URL\(\s*[\w$]+\s*,\s*[\w$]+\.ASSETS_FALLBACK_URL\s*\)\)/g;

function stripCdnFallback(source, file = '(excalidraw)') {
  if (!source.includes('ASSETS_FALLBACK_URL')) return source;
  const hits = source.match(FALLBACK_PUSH) || [];
  if (hits.length !== 1) {
    throw new Error(`[excalidraw-no-cdn-fallback] ${file}: esm.sh 예비 주소 줄을 ${hits.length}번 찾았다(정확히 1번이어야 한다) — excalidraw 판이 바뀌었으면 로더를 같이 고친다`);
  }
  return source.replace(FALLBACK_PUSH, 'void 0');
}

module.exports = function excalidrawNoCdnFallbackLoader(source) {
  return stripCdnFallback(source, this.resourcePath);
};
module.exports.stripCdnFallback = stripCdnFallback;
