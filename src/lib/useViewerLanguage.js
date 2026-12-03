'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { VIEWER_LANGUAGE_PREF_KEY, normalizeViewerLocale, readViewerLanguagePreferences, writeViewerLanguagePreferences } from './viewerLanguage';

function readBrowserPreferences() {
  if (typeof window === 'undefined') return { values: readViewerLanguagePreferences(null), storageError: false };
  try { return { values: readViewerLanguagePreferences(window.localStorage), storageError: false }; }
  catch { return { values: readViewerLanguagePreferences(null), storageError: true }; }
}

const sameValues = (a, b) => a.uiLocale === b.uiLocale && a.explanationLocale === b.explanationLocale;

// serverDefaults(기본) — 서버 그림을 하이드레이션하는 첫 렌더는 서버와 같은 ko 기본값으로 그리고, 저장된 선택은 effect에서 읽는다.
// false — 브라우저가 처음 그리는 화면(로그인 뷰어 · 서버 본문이 없는 문서)은 첫 렌더에서 저장값을 바로 읽는다. effect에서 읽으면 첫 본문이
// 한국어 툴바로 한 번 칠해진 뒤 바뀌었다(LOCALE-FIRST-PAINT-001, 2026-12-03 KST 실측: 로그인 zh-CN 뷰어 12회 중 8회 · 3~6프레임).
// useViewerSettings의 serverDefaults와 같은 길이다(뷰어는 둘 다 !!ssrRow를 넘긴다).
export function useViewerLanguage({ serverDefaults = true } = {}) {
  const [state, setState] = useState(() => (serverDefaults
    ? { values: readViewerLanguagePreferences(null), storageError: false, ready: false }
    : { ...readBrowserPreferences(), ready: true }));
  const current = useRef(state.values);
  const pending = useRef({});

  useEffect(() => {
    const refresh = () => {
      const next = readBrowserPreferences();
      if (next.storageError) {
        setState(previous => ({ ...previous, storageError: true, ready: true }));
        return;
      }
      current.current = next.values;
      pending.current = {};
      // 첫 렌더에서 이미 같은 값을 읽었으면 다시 그리지 않는다.
      setState(previous => (previous.ready && !previous.storageError && sameValues(previous.values, next.values) ? previous : { ...next, ready: true }));
    };
    refresh();
    const onStorage = event => {
      if (event.key !== VIEWER_LANGUAGE_PREF_KEY && event.key !== null) return;
      try { if (event.storageArea && event.storageArea !== window.localStorage) return; }
      catch { setState(previous => ({ ...previous, storageError: true })); return; }
      refresh();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const update = useCallback((key, value) => {
    const previous = current.current;
    const resolved = typeof value === 'function' ? value(previous[key]) : value;
    const next = { ...previous, [key]: normalizeViewerLocale(resolved, previous[key]) };
    current.current = next;
    pending.current[key] = next[key];
    setState({ values: next, storageError: false, ready: true });
    try {
      // patch로 별도 설정의 다른 탭 변경과 아직 저장하지 못한 사용자 선택을 함께 보존한다.
      const persisted = writeViewerLanguagePreferences(window.localStorage, pending.current);
      current.current = persisted;
      pending.current = {};
      setState({ values: persisted, storageError: false, ready: true });
    } catch { setState({ values: next, storageError: true, ready: true }); }
  }, []);
  const setUiLocale = useCallback(value => update('uiLocale', value), [update]);
  const setExplanationLocale = useCallback(value => update('explanationLocale', value), [update]);
  // ready = 저장된 선택을 읽었다(서버가 그린 뷰어 본문의 감춤을 뗄 때 — VIEWER-SSR-001).
  return { ...state.values, setUiLocale, setExplanationLocale, storageError: state.storageError, ready: state.ready };
}
