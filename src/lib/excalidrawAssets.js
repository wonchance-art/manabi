// 설명판 · 노트(excalidraw) 글꼴을 같은 출처에서 받게 한다(EXCALIDRAW-FONTS-001, 2026-12-02 KST).
// excalidraw 0.18은 window.EXCALIDRAW_ASSET_PATH가 없으면 글꼴(Excalifont · Xiaolai CJK · Nunito · ComicShanns · Lilita · Cascadia …)을
// esm.sh에서 받았다 — 제3자 CDN 의존 · 사용자 IP 노출 · CSP font-src('self' data:) 위반(로컬 순회 실측 약 2,000건, report-only).
// 글꼴 파일은 저장소에 두지 않고 빌드 때 node_modules에서 public/vendor/excalidraw/<판>/fonts로 복사한다(scripts/copy-excalidraw-fonts.mjs —
// 판이 다르거나 원본이 없으면 빌드를 멈춘다). 판 번호가 경로에 들어가 있어 1년 immutable 캐시가 안전하다(이름에 해시 없는 파일도 있다).
// 이 모듈은 excalidraw를 import하는 파일에서 excalidraw보다 먼저 import한다 — 글꼴을 부르기 전에 경로가 서 있어야 한다.
export const EXCALIDRAW_VERSION = '0.18.1';
export const EXCALIDRAW_ASSET_PATH = `/vendor/excalidraw/${EXCALIDRAW_VERSION}/`;

if (typeof window !== 'undefined') window.EXCALIDRAW_ASSET_PATH = EXCALIDRAW_ASSET_PATH;
