'use client';
import TeachingWord,{WordDisplayControls,useWordAppearance} from '../components/classroom/TeachingWord';
import TextbookAnnotations from '../components/classroom/TextbookAnnotations';
import {createClassSaveIntent} from '../lib/classSaveIntent';
import {classStudyContext,classStudyNeighborHref,studySelection} from '../lib/classStudy';

import { useState, useRef, useEffect, useLayoutEffect, useMemo, useCallback, useId, useSyncExternalStore, cloneElement, isValidElement, Fragment } from 'react';
import { useParams, useSearchParams, useRouter, usePathname } from 'next/navigation';
import { authEntryHref } from '../lib/authRedirect';
import { focusIfFree } from '../lib/focusAfterAction';
import {isStudyNote} from '@/lib/studyNoteIdentity';
import useLibraryActivity from '@/components/library/useLibraryActivity';
import LibrarySaveButton from '@/components/library/LibrarySaveButton';
import {materialActivity} from '@/lib/libraryActivity';
import { passageOf, sourcePassageHref, passageLocation, correctPassageToken } from '@/lib/sourcePassage';
import { takePassageAnalysis } from '@/lib/passageAnalysis';
import { composerOf, shouldReadComposerOriginal, studiesOwnText } from '@/lib/materialComposer';
import Link from 'next/link';
import { LibraryReturnLink } from '@/components/web/LibraryReaderLink';
import { readerReturnHref, readerReturnTarget } from '../lib/libraryReturn';
import ActionIcon from '../components/ActionIcon';
import ViewerReferenceExample from '../components/viewer/ViewerReferenceExample';
import { useQuery, useQueries, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { fetchVocabularyLearningRows, yieldToMain } from '../lib/vocabularyLearningRows';
import { buildReaderSections, lineIndexOfTokens, readerLineGroups, sectionOfLine, sectionedPagePosition, sectionedPercent, warmLineEnd } from '../lib/readerSections';
import { buildVocabularyWordIndex, countVocabularyDueInMaterial, findIndexedVocabulary, isIndexedVocabularyDue } from '../lib/vocabularyDueIndex';
import { writeStudySource } from '../lib/studySourceHandoff';
import SaveContextButton, { saveContext } from '../components/learning/SaveContextButton';
import ReadingSourceFocus from '../components/learning/ReadingSourceFocus';
import { classSentenceEnd, classAnchorAt } from '../lib/classSource';
import { textbookStream } from '../lib/textbookAnnotations';
import OfflineNotice from '../components/OfflineNotice';
import { useReadingTimer } from '../lib/useReadingTimer';
import { countReadableChars } from '../lib/readingTimer';
import { useReadingPacer } from '../lib/useReadingPacer';
import { dwellMs, defaultTargetCpm, paceHint } from '../lib/readingPacer';
import { pdfViewerHref } from '../lib/pdfRangeBridge';
import { fetchReadingSpeedRows } from '../lib/readingSpeedRows';
import { recentCpm, suggestTargetCpm } from '../lib/readingSpeedHistory';
import { comprehensionRatio, ladderLabel, ladderTargetCpm, nextLadderStep } from '../lib/pacerLadder';
import { computeHeadingLevels } from '../lib/headingHeuristics';
import { useAuth } from '../lib/AuthContext';
import { useToast } from '../lib/ToastContext';
import Spinner from '../components/Spinner';
import Button from '../components/Button';
import { dueChapterSet, filterNote, filterScan, loadPatternIndex, scanTokens, supportsPatterns } from '../lib/patternIndex';
import { fetchDuePatternRows } from '../lib/patternRows';
import { weakChapterSet } from '../lib/weaknessProfile';
import { fetchWeaknessRows } from '../lib/weaknessRows';
import { recordActivity } from '../lib/streak';
import { useTTS } from '../lib/useTTS';
import { useViewerSettings } from '../lib/useViewerSettings';
import { useViewerLanguage } from '../lib/useViewerLanguage';
import { useViewerExplanation } from '../lib/useViewerExplanation';
import { buildViewerWordPrompt, parseViewerExplanation, formatViewerExplanation, VIEWER_EXPLANATION_VERSION } from '../lib/viewerExplanation';
import { ViewerUiLocaleProvider } from '../lib/viewerLocaleContext';
import { viewerLanguageInfo } from '../lib/viewerLanguage';
import { useLearningCapabilities } from '../lib/useLearningCapabilities';
import { koreanReadingSource, learningSourceRevision } from '../lib/learningSources';
import { translateViewerText } from '../lib/viewerMessages';
import { serializeReviewScope } from '../lib/reviewScopeUrl';
import { useViewerQuiz } from '../lib/useViewerQuiz';
import { useReanalyze } from '../lib/useReanalyze';
import { useReanalyzeUI } from '../lib/useReanalyzeUI';
import { useReadingCompletion } from '../lib/useReadingCompletion';
import { useInlineReview, patchVocabWordsCache } from '../lib/useInlineReview';
import { insertConfirmedVocabulary, preservePendingVocabularyReviews, refreshVocabWordsCards, VOCAB_WORDS_STALE_MS, vocabWordsFromLearningCache } from '../lib/viewerVocabularyCache';
import { useMaterialComments } from '../lib/useMaterialComments';
import { friendlyToastMessage, failureMessage } from '../lib/errorMessage';
import { SAVE_GRADES, VOCAB_UPSERT, buildVocabRow, cardSaveReading } from '../lib/vocabIO';
import { legacyGradePreviews, levelRowProjection, levelWordStatus } from '../lib/levelWordStatus';
import { useVocabularyExclusions } from '../lib/useVocabularyExclusions';
import { exclusionWord, findVocabularyExclusion } from '../lib/vocabularyExclusion';
import { callGemini } from '../lib/gemini';
import { fetchWordDetailText, peekWordDetailText, fetchSharedDetailText } from '../lib/wordDetail';
import { announcedProgress } from '../lib/announceProgress';
import { pinyinToneClass } from '../lib/pinyinTone';
import { splitRuby, KANA_RE, kuruNextTexts, baseFormReading } from '../lib/splitRuby';
import { kanaSpellingReading } from '../lib/jaKanaSpelling';
import { pickedRangeOf } from '../lib/headwordPick';
import { pickableSentenceUnits, adjacentSentence } from '../lib/sentenceNav';
import { fitDivisor, isFitLang, fitLongHeadword, longHeadSplitAt } from '../lib/fitWord';
import { charDetail, charEtym, isInspectableChar, materialWordsWithChar, wordsWithChar } from '../lib/charInspect';
import { fetchSynAnt, peekSynAnt, synAntEligible } from '../lib/synAnt';
import ReportMaterialButton from '../components/ReportMaterialButton';
import { conversationOf, tokensByLineIndex } from '../lib/conversation/conversationShape';
import { openConversationFor, startTopicConversation, trashConversation } from '../lib/conversation/conversationClient';
import { invalidateLibrary } from '../lib/libraryOperations';
import { useOutputWords } from '../lib/useOutputWords';
import ViewerBottomSheet from '../components/ViewerBottomSheet';
import ListenControls from '../components/ListenControls';
import { formatDetail } from '../lib/wordDetailFormat';
import { useSeriesNeighbors } from '../lib/useSeriesNeighbors';
import { useTitleEdit } from '../lib/useTitleEdit';
import { useTokenRangeSelect } from '../lib/useTokenRangeSelect';
import { usePdfRangeMutation } from '../lib/usePdfRangeMutation';
import { useReadProgress } from '../lib/useReadProgress';
import { useGroupReadPush } from '../lib/useGroupReadPush';
import { useScrollRestore } from '../lib/useScrollRestore';
import { useReaderLayout, readerVisibleBounds, useSelectedTokenVisibility } from '../lib/useReaderLayout';
import { usePagedReader, pagerFor, overlayOrigin } from '../lib/usePagedReader';
import { flushSync } from 'react-dom';
import { listenSentenceRanges, listenSentenceTokens } from '../lib/listenFollow';
import { analysisTokenLine } from '../lib/analysisCoverage';
import { captureReadingAnchor, anchorCardHead, headScrolled } from '../lib/readingViewport';
import PageBar, { PageStrips } from '../components/viewer/PageBar';
import { pinyinCellFormula, pinyinFontReady, rootFontPx, settlePinyinCell, watchPinyinCell } from '../lib/pinyinLayout';
import { hasKinsoku, zhKinsokuMarks, zhKinsokuStyle } from '../lib/zhGrid';
import { ZhText, useZhGridRuns } from '../components/viewer/ZhText';
import ReaderToken from '../components/viewer/ReaderToken';
import { readerFontFamily } from '../lib/viewerPreferences';
import { textbookThemeStyle } from '../lib/textbookTheme';
import HunCell from '../components/viewer/HunCell';
import ViewerModal from '../components/viewer/ViewerModal';
import dynamic from 'next/dynamic';
import { lazyPanel } from '../lib/lazyPanel';
import '../components/viewer/reader-controls.css';
import '../components/viewer/sentence-move-bar.css';
const ChineseSerif = dynamic(() => import('../components/viewer/ChineseSerif'), {ssr:false});
// 조건부 패널은 열 때만 받는다(VIEWER-LAZY-PANELS-001) — 첫 로드 page 청크에서 뺀다. 목록·조건은 viewerLazyPanels.test.js가 고정.
// 자료 본문(문장·단어창·시트)은 정적 그대로다. 자료는 클라이언트에서 받으므로 아래 패널 중 서버 렌더되는 것은 없다.
// next/dynamic이 아니라 lazyPanel — Suspense fallback 뒤 내용 공개가 약 300ms 묶여 첫 열림이 늦어지는 것을 피한다(lazyPanel.js 실측).
// 받는 동안: 창·패널은 null(열린 뒤 그려지므로 빈 자리 0), 화면 전체를 바꾸는 둘(원문 보기·대화)은 직전과 같은 「불러오는 중」.
const ViewerSettings = lazyPanel(() => import('../components/viewer/ViewerSettings'));
const ViewerHanjaPopover = lazyPanel(() => import('../components/viewer/ViewerHanjaPopover'));
const ReadingTest = lazyPanel(() => import('../components/ReadingTest'));
const DictationPicker = lazyPanel(() => import('../components/DictationPicker'));
const DictationPanel = lazyPanel(() => import('../components/DictationPanel'));
const ConversationThread = lazyPanel(() => import('../components/conversation/ConversationThread'), {fallback:<Spinner message="자료 불러오는 중…" />});
const OriginalMaterialReader = lazyPanel(() => import('@/components/materials/OriginalMaterialReader'), {fallback:<div className="page-container"><Spinner message="자료 불러오는 중…" /></div>});
const SAVED_ROW_FOCUS_MS = 10000; // 등급을 누른 뒤 저장 줄로 초점을 잇는 시한(FOCUS-AFTER-ACTION-001 C1) — 느린 저장도 덮고, 오래 지난 뒤 끼어들지 않는다.
// 수업 기능(숨김) — 일반 독자는 받지 않는다. 각 문은 그 부품이 스스로 null/fallback을 내는 필요조건만 본다(정밀 판정은 부품 안).
// 수업 부품을 받는 동안에도 일반 단어창 시트(fallback)를 그대로 그린다 — 부품이 판정 전에 내는 것과 같다.
const ClassroomReaderPanel = lazyPanel(() => import('../components/classroom/ClassroomReader'), {fallback:props=>props.fallback()});
const ClassSourceFocus = lazyPanel(() => import('../components/classroom/ClassSourceFocus'));
const ClassCopyNotice = lazyPanel(() => import('../components/classroom/ClassCopyNotice'));
// ClassroomReader는 수업 맥락(context)과 로그인 사용자가 없으면 판정 없이 fallback(일반 단어창 시트)을 그린다 — 그 경우를 여기서 바로 그린다.
function ClassroomReader(props) {
  if (props.context && props.user?.id) return <ClassroomReaderPanel {...props} />;
  return typeof props.fallback === 'function' ? props.fallback() : props.fallback;
}
// 누른 뒤에만 그리는 부품 · 쓰는 모듈(VIEWER-JS-001) — 첫 로드 page 청크에서 뺀다. 목록 · 조건 · 미리 받는 때는 viewerLazyPanels.test.js가 고정.
// 열리는 조건은 그대로다. 미리 받기: 완료 창(읽기 완료 — 끊긴 채로도 열린다)은 모든 독자에게, 고치기 부품 · 경계 흐름은 이 자료 소유자에게만
// 첫 렌더 뒤 유휴 시간에 받아 둔다(받아 두면 워커의 정적 조각 캐시에도 남는다 — 끊긴 채 처음 열어도 오류 화면으로 바뀌지 않는다).
const ViewerQuizModal = lazyPanel(() => import('./ViewerQuizModal'));
const SourceEditModal = lazyPanel(() => import('./SourceEditModal'));
const TokenEditPanel = lazyPanel(() => import('./TokenEditPanel'));
const ViewerSenseReview = lazyPanel(() => import('../components/viewer/ViewerSenseReview'));
const PatternCard = lazyPanel(() => import('../components/PatternCard'));
const ViewerArtCard = lazyPanel(() => import('../components/viewer/ViewerArtCard'));
const PhoneFrame = lazyPanel(() => import('../components/conversation/PhoneFrame'), {fallback:<Spinner message="자료 불러오는 중…" />});
const loadBoundaryEdit = () => import('../components/viewer/ViewerBoundaryEdit');
const BoundaryMergeConfirm = lazyPanel(() => loadBoundaryEdit().then(m => m.BoundaryMergeConfirm));
const BoundaryMergeRow = lazyPanel(() => loadBoundaryEdit().then(m => m.BoundaryMergeRow));
const BoundaryPendingList = lazyPanel(() => loadBoundaryEdit().then(m => m.BoundaryPendingList));
const BoundarySplitPanel = lazyPanel(() => loadBoundaryEdit().then(m => m.BoundarySplitPanel));
// 경계 편집 흐름(묶기 · 나누기 · 되돌리기 계산과 쓰기 — 분석 엔진을 함께 끌고 온다)은 소유자에게만 받는다. 받기 전에는 진입점이 없다.
const BOUNDARY_FLOW = deferredModule(() => import('../lib/boundaryEditFlow'));
const loadTurnModel = () => import('../lib/conversation/turnModel');
import { hunRubyCells } from '../lib/viewerHunRuby';
import { sentenceAroundToken, sentenceAroundTerm, clipSentenceToBudget, SENTENCE_LINE_BUDGET_TIGHT } from '../lib/viewerSentenceLine';
import { buildSenseList, senseListCount } from '../lib/viewerSenseList';
import { nextReviewForSavedWord } from '../lib/viewerNextReview';
import { viewerJapaneseGlyphTable } from '../lib/viewerJapaneseReference';
import { glyphRows } from '../lib/glyphColumn';
import { loadJaWordsTable, prefetchGlyphTables } from '../lib/glyphTables';
import { sentencePanelBelongsToLine } from '../lib/viewerSentenceScope';
import { prepareViewerSaveUndo, undoViewerSave } from '../lib/viewerSaveUndo';
import { contextualMeaning, refreshViewerToken, referenceMatchesContext, createViewerRequestGate, viewerCacheKey, viewerCommandAllowed } from '../lib/viewerReliability';
import { clearAnalysisCache, readAnalysisCache, writeAnalysisCache } from '../lib/viewerAnalysisCache';
import { SENTENCE_TX_FAILED, SENTENCE_TX_LOGIN_REQUIRED, SENTENCE_TX_QUERY, canonicalSentence, classifySentenceOpen, fetchSentenceTranslation, peekSentenceTranslationKey,
  sentenceBookMeaning, sentencePrefetchLimiter, sentenceTranslationKey, sentenceTranslationQuery, sentenceTxStats } from '../lib/sentenceTranslation';
import { sentencePanelTokenIds, sentenceTranslationParts, sentenceWordGlosses } from '../lib/viewerSentenceGlosses';
import { patternLevelTag, patternListHref, patternSlug, resolvePatternCards, sentencePatternMarks, splitPatternSection } from '../lib/sentencePattern';
import { loadSentencePatternIndex, sentencePatternCandidates } from '../lib/sentencePatternScan';
import { fetchSavedPatternRows, patternStatus, savePatternReview } from '../lib/patternSave';
import { StatusPill } from '../components/levels/word/WordParts';
import { locateLineTokens } from '../lib/viewerSentenceLine';
import { useSentencePrefetch } from '../lib/useSentencePrefetch';
import { isLocalId, parseLocalId, chaptersForLocalNav, isTeamRoot, viewerRouteId } from '../lib/classBoard';
import { adoptViewerSeed, discardEarlyMaterial, loadMaterial, notFoundRetryKey, startEarlyMaterial, viewerSeedAdopted } from '../lib/viewerMaterial';
import { releaseViewerSsrHold, viewerSsrHeld, viewerSsrPaintDone, viewerSsrRow, viewerSsrStale } from '../lib/viewerSsr';
import { readIndexCache } from '../lib/classClient';
import { useRefVocabEntry, useZhRefPopoverIndex } from '../lib/refVocabIndex';
import { zhHskLevelOf, zhHskLevelLabel } from '../lib/zhHskLevel';
import { useZhHskLevels } from '../lib/useZhHskLevels';
import { loadHanjaPanelTable, onIdle, prefetchHanjaPanel, pinyinPerChar } from '../lib/viewerHanjaPanel';
import { hanjaTableNamesFor, loadHanjaTable, preloadHanjaTables } from '../lib/hanjaTables';
import { useTokenDictPrefetch } from '../lib/useTokenDictPrefetch';
import { tokenDictPrefetchEnabled, tokenDictQueryKey, tokenDictKeyOf, prefetchTokenDict } from '../lib/tokenDictPrefetch';
import { knownWordsLang } from '../lib/knownWords';
import { useKnownWords } from '../lib/useKnownWords';
import { knownWordKeys, normalizeKnownWord, knownWordSetOf } from '../lib/knownWordControl';
import { mergeKnownIntoIndex } from '../lib/knownWords';
import { materialFit, FIT_MIN_TYPES } from '../lib/materialFit';
import { recordVocabEncounters } from '../components/world/vocabEncounters';
import { syncVocabEncounters } from '../components/world/vocabEncounterSync';
import { encounterLookupLang, loadMetWordKeys, loadRefVocabLookup } from '../lib/refVocabLookup';
import { normalizeRefWordKey } from '../lib/refWordNormalize';
import { displayReading } from '../lib/erhuaDisplay';
import { isWordToken, opensWordCard, wordStateOf, wordStateExtraClass } from '../lib/wordState';
import { buildReaderChunks, chunkCardToken, chunkPatternEntry } from '../lib/jaReaderChunks';
import { isJaNaAdjective, jaNaNounUseAt } from '../lib/jaNaAdjectives';
import { TTS_RATES, ttsOptsFor, pronHiddenFor, nextTtsRate } from '../lib/readingSheet';
import { getBook } from '../lib/bookMeta';
import ViewerGlyphColumn from '../components/viewer/ViewerGlyphColumn';
import ViewerJapaneseMore from '../components/viewer/ViewerJapaneseMore';
import { senseCorrectionFor, revertCorrections, applyTokenCorrections } from '../lib/tokenEditOptions';
import { senseReviewItems, senseReviewDismissKey, senseReviewOptions, keepSenseCorrection, needsMeaningCheck, isBoundarySuggestion } from '../lib/viewerSenseReview';
import { dismissedBoundaryForms } from '../lib/boundaryEdits';
import {
  BoundaryEditError, boundaryEditContext, boundaryEntryAllowed, boundaryReasonHidden, boundaryReasonMessage, koreanBoundaryPiece, koreanSplitEntryAllowed,
} from '../lib/boundaryEditGate';
import { deferredModule, useDeferredModule } from '../lib/deferredModule';
import { koreanFormula, koreanMorphemes } from '../lib/koreanBoundarySplit';
import TokenPosLabel from './TokenPosLabel';
import TokenRangeGrips from './TokenRangeGrips';
import ViewerComments from './ViewerComments';
import ViewerGuestBanner from '../components/viewer/ViewerGuestBanner';
import { langNameKo, splitSentenceAroundWord, detectLang } from '../lib/constants';
import { attributionParts, literatureAttributionParts, materialSource, pdSiteAttributionParts, standardEbooksAttributionParts, wikisourceAttributionParts } from '../lib/videoAttribution';
import { isCanonicalLiteratureMaterial } from '../lib/literatureCanonicalProvider';
import { literatureChapterLabel, literatureChapterTitle } from '../lib/literatureDisplay';
import { useCanonicalLiterature, useLiteratureWork, useScriptVariant } from '../lib/useCanonicalLiterature';
import { scriptVariantSurfaces, variantPieces } from '../lib/scriptVariant';
import { isArtBookMaterial } from '../lib/artBookProvider';
import { useArtBookChapter } from '../lib/useArtBookChapter';
import { revertInlineGrade } from '../lib/inlineGradeUndo';
import { reducedMotion } from '../lib/reducedMotion';
import { applyThemeColor, readerThemeColor } from '../lib/themeColor';

// 공부 모드 지원 언어 키 — REF_LANGS를 직접 import하면 교재 콘텐츠 전체가 클라 번들에 딸려 온다(1.8MB).
// 실사용은 '이 자료 언어로 세션 생성 가능한가' 멤버십 체크 1곳뿐이라 정적 키 집합으로 대체한다.
// 키는 REF_LANGS와 반드시 일치(user_vocabulary.language·/study 규약).
const STUDY_LANGS = new Set(['Japanese', 'English', 'French', 'Chinese']);

// 자료 조회 · 조기 조회 등록부는 lib/viewerMaterial(서재 카드도 같은 것을 띄운다 — VIEWER-ENTRY R1). 직접 진입은 이 모듈이 평가될 때
// (하이드레이션 전) 주소의 자료를 띄운다(VIEWER-FIRST-TOKEN-001). 서재에서 이미 같은 자료를 띄웠으면 등록부가 그것을 그대로 둔다.
// 서버가 본문을 실어 온 문서(VIEWER-SEED-001)면 띄우지 않는다 — 첫 렌더가 그 행을 등록부에 넣는다(adoptViewerSeed). 그 행을 쓰지 못하는 경우
// (옛 문서 · 끊김 · 다른 계정)는 등록부가 그 자리에서 새로 받는다. 실어 오지 않았으면 지금처럼 띄운다.
if (typeof window !== 'undefined' && !viewerSeedAdopted(window.location.pathname)) startEarlyMaterial(window.location.pathname);

// 서버 · 하이드레이션 렌더는 참, 그 뒤 렌더는 거짓(VIEWER-SSR-001 — 「듣기」는 서버 그림처럼 있다고 보고 붙는다).
const noopSubscribe = () => () => {};
const hydrationSnapshot = () => true;
// 이 문서의 서버 그림(VIEWER-SSR-001)을 화면에 붙였다(커밋). 그 전의 렌더는 하이드레이션이든, 하이드레이션 전에 위쪽 상태(계정 확인 등)가
// 바뀌어 React가 서버 HTML을 버리고 새로 그리는 렌더든 같은 행으로 그린다 — 새로 그리는 렌더가 불러오기 그림으로 돌아가면 본문이
// 사라졌다 다시 붙었다(서버 응답 500ms 지연 · CPU×4 실측). 붙인 뒤의 마운트(뒤로 가기로 다시 그린 첫 문서의 조각 · 화면 이동)는 지금 그대로.
let documentSsrCommitted = false;

// 단어창 훈음 루비 셀의 기준 칸 — 카드 병음 칸 폭(reader-controls.css `.word-fit ruby[data-pinyin] {width:max(1em,3.1rem)}`
// = 3.1rem ≈ 49.6px). 이 폭 안에 드는 훈음은 한 줄 그대로, 넘으면 그 칸만 벌리고(--hun-n) ×1.6을 넘으면 훈/음 두 줄.
// 훈 칸은 표제어 글자(32px)의 2배(64px)까지만 벌린다 — 넘친 훈은 말줄임, 글자를 누르면 한자 창에 전체(뷰어 점검 E3, 오너 승인 2026-10-23 KST).
// 기본 3배(글자 칸 49.6px 기준 149px)는 潺潺처럼 이웃 글자 사이를 132px까지 벌렸다. 급수 목록(LEVEL_HUN_PX)은 그대로.
const HUN_RUBY_CELL = Object.freeze({ glyphPx: 49.6, maxSpreadRatio: 64 / 49.6 });
// 자형 열(正 · 日)이 없는 카드 — 비중국어 · 시트 닫힘(AE-R3 PR②).
const NO_GLYPH = Object.freeze({ zheng: null, ja: null });

// 가나만(히라가나·가타카나·장음) — ja 읽기 2차 조회에서 가나 표면은 표면 자체가 읽기다
const KANA_ONLY = /^[\u3040-\u30ffー]+$/;

// 받은 snapshot의 투영은 나눠 돌고(sliced), 색인은 다음 작업에서 만든다(VIEWER-INDEX-001, 2026-11-02 KST). 3,000단어 계정은 응답 → 투영 →
// 색인이 CPU×4 약 0.15초 한 덩어리였다(그중 3할은 색인이 같은 snapshot을 다시 투영한 몫 — 이제 시각만 옮겨 적는다, projectVocabularyLearningRows).
// 결과 색인은 전과 같다(계약 vocabularyProjectReuse). 저장 표시는 전처럼 이 읽기가 끝난 다음 그려진다 — 전에도 본문 뒤 응답을 기다렸다.
async function fetchUserVocabWords(userId, signal) {
  const projected = await fetchVocabularyLearningRows(userId, { signal, sliced: true });
  await yieldToMain();
  if (signal?.aborted) throw signal.reason || new DOMException('Aborted', 'AbortError');
  return buildVocabularyWordIndex(projected);
}

function findSavedVocab(savedWords, token, language) {
  return findIndexedVocabulary(savedWords, token, language);
}

function isTokenSaved(savedWords, token, language) {
  return !!findSavedVocab(savedWords, token, language);
}
function isTokenDue(savedWords, token, language) {
  return isIndexedVocabularyDue(savedWords, findSavedVocab(savedWords, token, language));
}
function isTokenInlineDue(savedWords, token, language) {
  return isIndexedVocabularyDue(savedWords, findSavedVocab(savedWords, token, language), { legacyOnly: true });
}

function gradeSaveKey(scope, token) {
  return `${scope}:${token?.sep_link || token?.base_form || token?.text || ''}`;
}

// 번역문 속 숫자 자리(앱 손맛 ① 수집 팝) — 언어마다 숫자 위치가 달라(「N개 수집」·「已收集 N个」) 번역문을 자리표로
// 받은 뒤 쪼개 숫자만 감싼다. 자리표가 없으면(번역문이 숫자를 안 쓰면) 문구 그대로.
const COUNT_SLOT = '\u2063';
function withCountSlot(text, node) {
  const [before, ...rest] = String(text).split(COUNT_SLOT);
  return rest.length ? <>{before}{node}{rest.join(COUNT_SLOT)}</> : text;
}

async function upsertViewerVocabulary(row, options = VOCAB_UPSERT) {
  // 반환 = 새로 들어간 행의 id. `ignoreDuplicates`라 **새로 넣었을 때만** [{ id }], 이미 있던
  // 단어면 [] — W R1 undo의 「되돌릴 게 있는가」 판정이 이 사실 하나에 선다(원래 있던 행은
  // 지우면 안 된다).
  const { data, error } = await supabase.from('user_vocabulary').upsert(row, options).select('*');
  if (error) throw error;
  return data || [];
}

// undo 안내 라벨 — 표기용일 뿐이고 동작은 metaKey || ctrlKey 양쪽을 다 받는다.
const UNDO_KEY_LABEL = typeof navigator !== 'undefined'
  && /mac|iphone|ipad/i.test(navigator.userAgentData?.platform || navigator.platform || '') ? '⌘Z' : 'Ctrl+Z';

// 한국어 기본 마크업을 유지하는 공통 글자 슬롯. 번역은 내용만 바꾸며 요소·속성·동작은 공유한다.
function ViewerLabelSlot({locale, text, children}) {
  return locale === 'ko' || !isValidElement(children) ? children : cloneElement(children, {}, text);
}

// 단어 토큰의 키보드 초점 자리. 바깥 .word-token은 문장 지정 막대(.line-pick)와 단어 조작
// (.surface[role=button])을 형제로 담는 비대화형 틀이라 초점을 받지 못한다(#1323).
// 분석 실패 토큰은 단어 조작이 없으므로 줄 머리 막대로 물러난다.
const tokenFocusTarget = el => el?.querySelector('.surface[role="button"]') ?? el?.querySelector('.line-pick') ?? null;
// 문장 단어 목록(「단어」 탭) — 뜻 있는 낱말만, 같은 어휘(기본형)는 한 번. 재분석 결과와 손님의 자료 토큰이 같은 규칙을 쓴다.
const DRAG_PUNCT = /^[\s。、！？!?,.:;""''（）()「」『』【】…·\-\/]+$/;
function collectDragTokens(list) {
  const tokens = [], seen = new Set();
  for (const t of list) {
    if (!t?.text?.trim() || !t.meaning) continue;
    if (t.pos === '기호' || DRAG_PUNCT.test(t.text)) continue;
    const key = t.base_form || t.text;
    if (seen.has(key)) continue;
    seen.add(key);
    tokens.push(t);
  }
  return tokens;
}

const VIEWER_FALLBACK_TITLE = '자료 뷰어 · manabi';

// 본문 귀환 · 인용 주소 — 그 낱말로 바로 가므로 첫 쪽 먼저 그리기(VIEWER-WARM-001)를 하지 않는다(useScrollRestore가 되돌리기를 건너뛰는 목록과 같다).
const WARM_SOURCE_PARAMS = ['sourceToken', 'sourceText', 'sourceContext', 'sourceEntry', 'sourceQuote'];
// seed = 서버가 첫 HTML에 실은 본문(VIEWER-SEED-001, viewer/[id]/page.jsx) — 하이드레이션 때 한 번 등록부에 넣는다(adoptViewerSeed).
export default function ViewerPage({ seed } = {}) {
  // 주소 조각은 인코딩된 채 온다(Next 15) — 팀 사본 local:<id>를 알아보려면 풀어서 쓴다(viewerRouteId).
  const id = viewerRouteId(useParams().id);
  const noteRouter = useRouter();
  const originalParams = useSearchParams();
  // 로그인 뒤 이 자료 · 이 위치(returnTo 등 질의 포함)로 돌아온다 — 검증은 authEntryHref 규칙에 맡긴다.
  const viewerPath = usePathname();
  const viewerQuery = originalParams?.toString();
  const signInHref = authEntryHref(viewerQuery ? `${viewerPath}?${viewerQuery}` : viewerPath);
  const studyContext=classStudyContext(originalParams);
  const classToolbarTarget=useRef(null);
  const [classStudyActive,setClassStudyActive]=useState(false);
  const [classBoardLayout,setClassBoardLayout]=useState('');
  const classBoardTarget=useRef(null),classBoardHeaderTarget=useRef(null);
  const [classBoardRatio,setClassBoardRatio]=useState(60);
  const [classPresenting,setClassPresenting]=useState(false);
  const { user, profile, refreshProfileAfterActivity, isAdmin, loading: authLoading } = useAuth();
  // 「←」 복귀 — 확인된 손님이 맥락 없이 열면 산책(/discover). 로그인 확인 중 · 회원 · returnTo가 있으면 지금 그대로(readerReturnTarget).
  const guestReader = !user && !authLoading;
  const backTarget = readerReturnTarget(originalParams.get('returnTo'), { guest: guestReader });
  const toast = useToast();
  const queryClient = useQueryClient();

  const { speak, stop:stopSpeech, supported: browserTtsCapable } = useTTS();
  // 서버 그림은 소리 기능이 있다고 보고 그린다(VIEWER-SSR-001) — 하이드레이션이 같은 값으로 붙고, 그 뒤 실제 값으로 바뀐다.
  const browserTtsSupported = useSyncExternalStore(noopSubscribe, () => browserTtsCapable, hydrationSnapshot);
  useEffect(()=>()=>stopSpeech(),[id,stopSpeech]);

  // 띄워 둔 조회(서재 누름 · 직접 진입)는 캐시가 빈 첫 조회에서만 받아 쓴다 — 캐시가 있으면(교정 뒤 invalidate · 분석 폴링 · 다시 받기)
  // 늘 새로. 마운트 때 캐시가 이미 있으면(신선해서 조회 안 함) 그 id의 것을 버린다 — 누른 순간(교정 전) 응답이 고아로 남지 않게.
  // 서버가 실은 본문은 첫 렌더(하이드레이션)에서 등록부에 넣는다 — 아래 조회가 효과에서 시작하기 전에. 문서 하나에 한 번 · 계정 대조는 등록부가 본다.
  const seedAdoption = useRef(null);
  useState(() => { if (typeof window !== 'undefined') seedAdoption.current = adoptViewerSeed(seed, id); });
  // 서버가 본문까지 그린 문서(VIEWER-SSR-001 — 손님의 분석된 공개 자료, lib/viewerSsr)는 첫 렌더(하이드레이션)가 그 행으로 그려야 서버 그림과
  // 맞는다. 받아들임의 계정 대조는 비동기라 기다리지 않는다 — 공개 행이라 누가 받아도 같은 행이고, 대조 결과가 다른 행이면 아래 효과가 바꿔 낀다.
  // 받아들이지 못한 문서(기기에 남은 옛 문서 · 끊김)는 첫 그림 전 판정이 이미 본문을 감췄고 아래 효과가 지금처럼 새로 받는다.
  // 서버 그림을 붙인 뒤의 마운트(뒤로 가기로 다시 그린 첫 문서의 조각 · 화면 이동)는 지금 그대로다(documentSsrCommitted).
  const ssrRow = typeof window === 'undefined' || !documentSsrCommitted ? viewerSsrRow(seed, id, originalParams) : null;
  const ssrFirst = useRef(ssrRow);
  // 화면 언어 — 서버가 본문을 그린 문서만 하이드레이션 기본값(ko)으로 그리고, 그 밖은 첫 렌더에서 저장값을 읽는다(LOCALE-FIRST-PAINT-001 —
  // 읽기 설정 useViewerSettings와 같은 기준). 예전엔 늘 효과에서 읽어 로그인 뷰어의 첫 본문이 한국어 툴바로 한 번 칠해졌다.
  const languageSettings = useViewerLanguage({ serverDefaults: !!ssrRow });
  const { uiLocale, explanationLocale } = languageSettings;
  const vt = useCallback((text, values) => translateViewerText(uiLocale, text, values), [uiLocale]);
  useLayoutEffect(() => { if (ssrFirst.current) documentSsrCommitted = true; }, []);
  // 첫 쪽 먼저 그리기(VIEWER-WARM-001 — lib/readerSections warmLineEnd). 브라우저가 본문을 그리는 자료(로그인 · 서버 그림이 없는 문서)의 첫 본문
  // 그림만 앞 줄 몇 개 — 서버가 본문을 그린 문서(손님 공개 자료)는 하이드레이션이 서버 그림과 맞아야 해서 그대로 전부다(검색에 실리는 본문도 그대로).
  // 본문 귀환 · 문장 인용 주소(source*)는 그 낱말로 바로 가야 해서 처음부터 전부. 읽던 곳 되돌리기는 다 그린 뒤로 미룬다(useScrollRestore ready).
  // warmDoneId = 첫 그림을 끝낸 자료 — 다른 자료로 옮기면 그 자료의 첫 본문에서 다시 한 번.
  const [warmDoneId, setWarmDoneId] = useState(() => (ssrRow ? id : null));
  const bodyWarm = warmDoneId !== id && !WARM_SOURCE_PARAMS.some(k => originalParams.has(k));
  const warmSliced = useRef(false), warmTimer = useRef(null);
  useEffect(() => { if (queryClient.getQueryData(['material', id]) !== undefined) discardEarlyMaterial(id); }, [id, queryClient]);
  const { data: material, isLoading, error, refetch } = useQuery({
    queryKey: ['material', id],
    initialData: ssrRow ?? undefined,
    initialDataUpdatedAt: ssrRow ? seed.servedAt : undefined,
    queryFn: () => loadMaterial(id, { cached: queryClient.getQueryData(['material', id]) !== undefined }), // 계정 = 화면 계정(knownAccount — 등록부 기본값)
    refetchInterval: (query) => {
      const d = query.state.data;
      const s = d?.processed_json?.status || d?.status;
      return s === 'analyzing' ? 4000 : false;
    },
  });

  const [ssrRefetching, setSsrRefetching] = useState(false);
  useEffect(() => {
    const row = ssrFirst.current, adoption = seedAdoption.current;
    if (!row) return undefined;
    if (viewerSsrStale(seed)) { setSsrRefetching(true); refetch().finally(() => setSsrRefetching(false)); return undefined; }
    if (!adoption) return undefined; // 버려진 하이드레이션 시도가 이미 받아들였다(기기 사본 남기기도 그쪽이 했다)
    let alive = true;
    adoption.promise.then((next) => { if (alive && next && next !== row) queryClient.setQueryData(['material', id], next); }, () => {});
    return () => { alive = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- 문서 하나에 한 번(하이드레이션 직후)

  // 비로그인 책 장(BOOK-GUEST-GATE-1) — DB가 anon에게 책 장 행을 숨겨 NOT_FOUND가 된다. 공개 책 장이면 「로그인이 필요해요」로
  // 안내한다(목록용 함수는 제목·책 정보만 준다 — 본문 없음). 로그인하고 돌아오면 같은 장을 다시 읽어 온다.
  const guestBookGate = !user && error?.code === 'NOT_FOUND' && /^\d+$/.test(String(id));
  const { data: guestBook, isLoading: guestBookLoading } = useQuery({
    queryKey: ['guest-book-chapter', id],
    enabled: guestBookGate,
    queryFn: async () => {
      const { data, error: catalogError } = await supabase.rpc('public_book_catalog', { p_id: Number(id) });
      return catalogError ? null : data?.[0] || null;
    },
  });
  // 로그인한 계정이 NOT_FOUND를 받으면 그 자료 · 그 계정으로 **한 번만** 다시 받는다(손님 때 숨겨진 책 장 → 로그인 · 세션 복원 직후 RLS 대비).
  // 예전에는 다시 받는 동안 오류가 비워졌다가 다시 NOT_FOUND가 되어 이 효과가 또 돌았다 — 볼 수 없는 · 없는 자료를 열면 「자료 불러오는 중…」에서
  // 끝나지 않고 약 2초마다 다시 받았다(로그인 감사 2026-10-25 KST 실측). 그 뒤에는 아래 「자료를 찾을 수 없어요」 안내.
  const notFoundRetried = useRef(null);
  useEffect(() => {
    const key = notFoundRetryKey(id, user?.id, error?.code);
    if (!key || notFoundRetried.current === key) return;
    notFoundRetried.current = key;
    refetch();
  }, [id, user?.id, error?.code, refetch]);

  const materialLang = material?.processed_json?.metadata?.language || 'Japanese';
  // The legacy editor writes one unlocalized meaning into the document/dictionary.
  // Korean reading saves use the separate atomic, confirmed-meaning path.
  const legacyTokenEditingAllowed = materialLang !== 'Korean';
  const legacyTokenEditingAllowedRef = useRef(legacyTokenEditingAllowed);
  legacyTokenEditingAllowedRef.current = legacyTokenEditingAllowed;
  // AD-R3 §7.5 한국어 나누기(오너 B안) — 아래 진입점 판정(koreanSplitAllowed)이 렌더마다 채운다. 경계 쓰기 mutation의 한국어 문.
  const koreanSplitAllowedRef = useRef(false);
  const languageInfo = viewerLanguageInfo(materialLang);
  const ttsSupported = browserTtsSupported && languageInfo?.capabilities.speech === 'supported';
  const effectiveExplanationLocale = languageInfo?.explanationLocales.includes(explanationLocale) ? explanationLocale : 'ko';
  const learningCapabilities = useLearningCapabilities(materialLang);
  const learningStorageSupported = learningCapabilities.save;
  // 아오조라 정본 책 — 출처 줄은 정본 대조표와 원문 해시가 맞을 때만(가짜 크레딧 차단), 원문 수정은 막는다(AOZORA-P0-2).
  const canonicalLiterature = useCanonicalLiterature(material);
  const canonicalLiteratureLocked = isCanonicalLiteratureMaterial(material);
  // 「그림 한 장 읽기」 큐레이션 책(ART-P0-3) — 작품 카드는 카탈로그 해시 대조를 통과한 장만, 원문 수정은 정본 책처럼 막는다.
  // 아오조라 잠금과 따로 둔다: canonicalLiteratureLocked는 일본어 「뜻 확인 필요」 검수도 켜는데, 그건 큐레이션 책 범위가 아니다.
  const artBookChapter = useArtBookChapter(material);
  const artBookLocked = isArtBookMaterial(material);
  const [koreanSources, setKoreanSources] = useState({ scope: '', byToken: {} });
  const koreanSourceScope = useMemo(() => materialLang === 'Korean' ? JSON.stringify([id, material?.raw_text, material?.processed_json]) : '',
    [materialLang, id, material?.raw_text, material?.processed_json]);
  useEffect(() => {
    if (!koreanSourceScope) return;
    let alive = true;
    const [materialId, rawText, json] = JSON.parse(koreanSourceScope);
    learningSourceRevision(rawText).then(sourceRevision => Promise.all(Object.entries(json?.dictionary || {}).map(async ([tokenId, token]) =>
      [tokenId, await koreanReadingSource({ materialId, rawText, sourceRevision, token: { ...token, id: tokenId } })])))
      .then(entries => { if (alive) setKoreanSources({ scope: koreanSourceScope, byToken: Object.fromEntries(entries) }); })
      .catch(() => { if (alive) setKoreanSources({ scope: koreanSourceScope, byToken: {} }); });
    return () => { alive = false; };
  }, [koreanSourceScope]);
  const [koreanSaveConflict, setKoreanSaveConflict] = useState(null);
  useEffect(() => setKoreanSaveConflict(null), [id, user?.id, effectiveExplanationLocale]);
  useEffect(()=>{if(isStudyNote(material))noteRouter.replace(`/notes/${id}`);},[material,id,noteRouter]);
  const [activeModal, setActiveModal] = useState(null);
  // 읽기 설정(Aa)과 학습 메뉴는 듣기를 끊지 않는다 — 속도를 바꾸러 열면 듣던 자리를 잃고 처음부터였다(뷰어 점검 2026-10-23).
  // 소리를 내는 창(받아쓰기 · 읽기 확인 등)은 지금처럼 끊는다.
  const speechStopKind = activeModal && !['settings','activities'].includes(activeModal.kind) ? activeModal.kind : null;
  useEffect(()=>{stopSpeech();},[speechStopKind,stopSpeech]);
  const [paceRunning, setPaceRunning] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [fontStatus,setFontStatus] = useState('idle');
  const modal = name => activeModal?.kind === name;
  const changeModal = (name,value) => setActiveModal(value ? {kind:name, ...(typeof value === 'string'?{value}:{})} : null);
  const settingsOpen=modal('settings'), setSettingsOpen=value=>changeModal('settings',value);
  const sourceEditOpen=modal('source'), setSourceEditOpen=value=>changeModal('source',value);
  const dictationPickerOpen=modal('dictationPick'), setDictationPickerOpen=value=>changeModal('dictationPick',value);
  const dictationSentence=modal('dictation')?activeModal.value:null, setDictationSentence=value=>changeModal('dictation',value);
  const showReadingTest=modal('reading'), setShowReadingTest=value=>changeModal('reading',value);
  const dictationDrafts=useRef(new Map());
  // 자료 · 계정이 바뀌면 창을 닫는다. 단, 같은 자료에서 손님(null) → 계정은 로그인 복원이다(아래 resetScope와 같은 규칙) —
  // 조기 조회 자료가 복원(whenDocumentParsed, 최대 3초)보다 먼저 그려져, 그 사이 연 「학습」 창이 복원 순간 저절로 닫혔다
  // (소유자에게 「자료 관리」가 끝내 안 보임 · 뷰어 e2e 흔들림의 원인 · 2026-10-26 KST 실측). 실제 계정 교체(A → 손님 · A → B)는 그대로 닫는다.
  const modalScope=useRef(null);
  useEffect(()=>{
    const prev=modalScope.current,next={id,user:user?.id??null};
    modalScope.current=next;
    if(prev&&prev.id===next.id&&prev.user===null)return;
    setActiveModal(null);setPaceRunning(false);dictationDrafts.current.clear();
  },[id,user?.id]);
  useEffect(()=>{setActiveModal(prev=>prev?.kind==='source'?prev:null);setPaceRunning(false);dictationDrafts.current.clear();},[material?.raw_text,material?.processed_json]);
  // Custom hooks
  const settings = useViewerSettings(materialLang, { serverDefaults: !!ssrRow });
  const { fontSize,lineGap,charGap,showHanjaKo,showToneColors,wordStateHl,showPatterns,patternFilter,
    focusMode,setFocusMode,autoPace,paceCpm,paceStep,setPaceStep,theme,fontFamily,pronDisplay,
    autoSpeakOnClick,ttsRate,pinyinSize } = settings;
  // 첫 그림 전 판정이 서버 그림을 감췄으면(VIEWER-SSR-001 — 설정 · 화면 언어가 기본이 아님 · 옛 문서 등) 저장값 · 새 자료를 다 그린 뒤 뗀다.
  // 뷰어를 떠날 때도 뗀다(다음 화면이 감춰진 채 남지 않게).
  useLayoutEffect(() => {
    if (ssrFirst.current && viewerSsrHeld() && settings.hydrated && languageSettings.ready && !ssrRefetching) releaseViewerSsrHold();
  }, [settings.hydrated, languageSettings.ready, ssrRefetching]);
  useEffect(() => () => { if (ssrFirst.current) releaseViewerSsrHold(); }, []);
  // 어두운 읽기 테마는 머리까지 어둡다 — 휴대폰 표시줄 · 주소창도 같은 색으로, 떠나면 셸 종이로 되돌린다(PWA-SHELL-001 ⑩).
  useEffect(() => applyThemeColor(document, readerThemeColor(theme)), [theme]);

  const settingsTrigger = useRef(null);
  const quiz = useViewerQuiz();
  const { quizState, completionModal, setCompletionModal, generateQuiz,
          handleQuizAnswer, advanceQuiz, finishQuiz, closeQuiz } = quiz;

  const [selectedToken, setSelectedToken] = useState(null);
  const selectedTokenRef=useRef(selectedToken);selectedTokenRef.current=selectedToken;
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const detailGate = useRef(createViewerRequestGate());
  const selectionGate = useRef(createViewerRequestGate());
  const saveScopeRef = useRef('');
  saveScopeRef.current = `${user?.id || ''}:${id}`;

  // ④ 글자 탐색 — 카드의 큰 단어에서 탭한 한자({ ch, key, reading }). 단어가 바뀌면 리셋.
  const [inspectChar, setInspectChar] = useState(null);
  const [commentInput, setCommentInput] = useState('');
  const [pendingGradeSaves, setPendingGradeSaves] = useState(() => new Set());
  const savingGrade = useRef(new Set());
  const saveAnim = pendingGradeSaves.has(gradeSaveKey(saveScopeRef.current, selectedToken));
  // 앱 손맛 ①(오너 「처음에 하려던 앱처럼 효과」 2026-10-16) — 방금 담은 토큰 하나. 저장이 확인된 뒤에만 붙고
  // 효과 길이(≤0.3초)보다 조금 길게 두었다가 뗀다 — 다시 그려도 재생되지 않게 일회성. 저장·채점 호출은 그대로다.
  const [justSaved, setJustSaved] = useState(null);
  const justSavedTimer = useRef(0);
  const markJustSaved = useCallback((tokenId) => {
    clearTimeout(justSavedTimer.current);
    setJustSaved(tokenId ?? null);
    justSavedTimer.current = setTimeout(() => setJustSaved(null), 400);
  }, []);
  useEffect(() => () => clearTimeout(justSavedTimer.current), []);
  const gradeAction = useRef(0);
  const inlineGradeRequests = useRef(new Set());
  const [pendingInlineGrades, setPendingInlineGrades] = useState(() => new Set());
  const [inlineSaving, setInlineSaving] = useState({});
  const { titleEditing, setTitleEditing, titleDraft, setTitleDraft, updateTitleMutation } = useTitleEdit(id, toast);
  // 제목 편집을 닫으면(Esc · 취소 · 저장) 초점을 「제목 편집」 버튼으로 — 페이지 맨 앞으로 떨어졌다(뷰어 점검 2026-10-23).
  const titleEditRef = useRef(null), titleWasEditing = useRef(false);
  useEffect(() => {
    if (titleEditing) { titleWasEditing.current = true; return; }
    if (!titleWasEditing.current) return;
    titleWasEditing.current = false;
    if (!document.activeElement || document.activeElement === document.body) titleEditRef.current?.focus({ preventScroll: true });
  }, [titleEditing]);

  // 기존 자료의 한국어 단일 설명 캐시는 그대로 읽는다. 여러 설명 언어를 지원하는
  // 어댑터만 locale을 추가하여 새 지역 해설이 기존 캐시와 섞이지 않게 한다.
  const cacheScope = useMemo(() => languageInfo?.explanationLocales.length > 1
    ? [user?.id || 'guest', id, materialLang, effectiveExplanationLocale, material?.raw_text, material?.processed_json]
    : [user?.id || 'guest', id, materialLang, material?.raw_text, material?.processed_json],
    [user?.id, id, materialLang, effectiveExplanationLocale, languageInfo, material?.raw_text, material?.processed_json]);
  // 자료 · 계정 · 언어가 바뀌면 고른 단어와 창을 닫는다. 단, 같은 자료에서 손님(null) → 계정은 바뀐 게 아니라 로그인 복원이다 —
  // 조기 조회 자료(startEarlyMaterial)가 복원(whenDocumentParsed, 최대 3초)보다 먼저 그려지므로, 그 사이 누른 단어를 닫으면
  // 탭이 사라진다(뷰어 e2e 흔들림의 원인 · 2026-10-21 KST 실측). 손님 때 받은 단어 풀이에는 계정 데이터가 없다.
  const resetScope = useRef(null);
  useEffect(() => { const detail = detailGate.current, selection = selectionGate.current; return () => { detail.cancel(); selection.cancel(); }; }, []);
  useEffect(() => {
    const prev = resetScope.current, next = { id, materialLang, user: user?.id ?? null };
    resetScope.current = next;
    if (!prev || (prev.id === next.id && prev.materialLang === next.materialLang && prev.user === null)) return;
    detailGate.current.cancel();
    selectionGate.current.cancel();
    setSelectedToken(null);
    setIsSheetOpen(false);
    setLeftPanelLoading(false);
    setDragAnalyzing(false);
    setLeftPanelResult('');
    setWordDetail(null);
  }, [id, user?.id, materialLang]);
  useEffect(() => {
    detailGate.current.cancel(); selectionGate.current.cancel();
    setWordDetail(null); setLeftPanelLoading(false); setDragAnalyzing(false); setLeftPanelResult('');
    setSelectedToken(selected => {
      const fresh = refreshViewerToken(selected, material?.processed_json);
      // 덩어리를 고른 채 본문이 갱신되면(뜻 · 경계 수정) 같은 자리의 덩어리로 다시 고른다 — 첫 조각만 남지 않게.
      const chunk = fresh && selected?.__chunk && materialLang === 'Japanese'
        ? buildReaderChunks(material.processed_json.sequence, material.processed_json.dictionary).get(selected.id) : null;
      return chunk ? { ...chunkCardToken(material.processed_json.dictionary, chunk).token, id: selected.id } : fresh;
    });
  }, [material?.raw_text, material?.processed_json]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { detailGate.current.cancel(); }, [selectedToken]);

  useLibraryActivity(materialActivity(material,passageOf(material)||originalParams.get('study')==='1'?'study':'text',null,null,user?.id),!!material&&!isLoading&&!error&&!shouldReadComposerOriginal(material,originalParams)&&!conversationOf(material)); // 대화(v2-Z)는 「읽던 곳」 기록을 남기지 않는다 — 서재 「대화」 묶음이 입구

  // 자료 언어의 BCP 47 태그 — :lang() 폰트 규칙(zh=SC·ja=JP)의 스위치.
  const contentLangTag = materialLang === 'Chinese' ? 'zh-Hans' : languageInfo?.code;

  // 🈁 월드에서 만난 말(rfc-vocab-encounter, 목업 C) — 단어 목록에 조용한 점 하나만 얹는다.
  // 담김은 기존 저장 ✓ 표시가, 익힘은 레퍼런스 어휘의 필터(목업 D)가 담당하므로 여기선 만남만.
  // 집합은 대조 키(§4.7 정규화 — fr 관사형 접기, ja·en·zh는 원문 그대로)로 든다.
  const metCode = { Japanese: 'ja', French: 'fr', Chinese: 'zh', English: 'en' }[materialLang];
  const [metWordSet, setMetWordSet] = useState(() => new Set());
  // 표기 차이로 만난 토큰 text → 저작 표기(main) — 점 대조가 기록과 같은 열쇠를 쓴다(ja 읽기 2차 조회)
  const [metMainByText, setMetMainByText] = useState(() => new Map());
  useEffect(() => {
    setMetWordSet(metCode ? loadMetWordKeys(metCode) : new Set());
  }, [metCode]);
  // 서버 정본 동기화(§4.5) — 로그인 시 쌍방 병합(5분 스로틀). 다른 기기에서 온 만남이 있을 때만
  // 진입 스냅샷을 한 번 다시 뜬다(세션 중 점 번짐 금지 원칙은 그대로 — 내 드래그는 반영 안 됨).
  // 자료가 오기 전 materialLang은 기본값 'Japanese'다 — 그때 돌리면 다른 언어(ja)를 받고 그 언어의 5분 스로틀까지 써 버린다
  // (서재 → 중국어 자료 진입 실측: ja · zh 두 번씩, 2026-10-17 KST). 자료가 온 뒤 그 언어로 한 번.
  const materialReady = !!material;
  useEffect(() => {
    if (!user?.id || !metCode || !materialReady) return undefined;
    let cancel = false;
    (async () => {
      if (await syncVocabEncounters(supabase, user.id, metCode) && !cancel) {
        setMetWordSet(loadMetWordKeys(metCode));
      }
    })();
    return () => { cancel = true; };
  }, [user?.id, metCode, materialReady]);
  // 지정(막대·드래그·이동) 문장 기록. 노트 저장은 더 이상 이것을 읽지 않는다 — 해설을 만든 문장(grammar.forText)을
  // 쓴다(AE-R2 §5.2). 지정 경로의 기록 자체는 focusMode 계약이 고정하고 있어 그대로 둔다.
  const [, setSelectedRangeText] = useState('');

  // 저장 · 만기 색인 — 단어장 글자 칸과 같은 키 · 같은 신선도(VOCAB_WORDS_STALE_MS, 앱 기본 2분). 단어장이 막 받은 같은 snapshot이 있으면
  // 그것으로 시작한다(vocabWordsFromLearningCache — 신선할 때만, 받은 시각 그대로). 서재에서 자료를 하나씩 열 때 다시 받지 않는다(F3③).
  // 첫 화면에서는 본문이 그려진 다음에 받는다(VIEWER-VOCAB-AFTER-PAINT-001) — 단어 3,000개 계정은 이 색인 만들기(투영)가 CPU×4 약 0.11초로,
  // 자료 요청 · 제목 · 본문 그리기와 같은 바쁜 구간(하이드레이션 1.3~2.6초)에 끼어 제목이 늦었다. 저장 표시는 본문 뒤 한 프레임 늦게 붙는다.
  // 일찍 보낸 읽기(VOCAB-EARLY-001)는 그대로 날아가 있고(15초 안에 넘겨받는다), 캐시에 있으면(initialData) 지금처럼 바로 쓴다.
  const [vocabAfterPaint, setVocabAfterPaint] = useState(false);
  useEffect(() => {
    if (vocabAfterPaint || (!materialReady && !error)) return;
    let timer;
    const frame = requestAnimationFrame(() => { timer = setTimeout(() => setVocabAfterPaint(true), 0); });
    return () => { cancelAnimationFrame(frame); clearTimeout(timer); };
  }, [vocabAfterPaint, materialReady, error]);
  const { data: savedWordsData, error: savedWordsError, refetch: refetchSavedWords } = useQuery({
    queryKey: ['vocab-words', user?.id],
    queryFn: async ({ signal }) => preservePendingVocabularyReviews(await fetchUserVocabWords(user.id, signal),
      queryClient.getQueryData(['vocab-words', user.id])),
    enabled: !!user && vocabAfterPaint,
    staleTime: VOCAB_WORDS_STALE_MS,
    initialData: () => vocabWordsFromLearningCache(queryClient, user?.id),
    initialDataUpdatedAt: () => queryClient.getQueryState(['vocab', user?.id, 'learning'])?.dataUpdatedAt, // 위 색인을 만든 snapshot의 받은 시각
  });

  const savedWords = useMemo(() => savedWordsError
    ? { ...savedWordsData, complete: false }
    : savedWordsData || { byKey: new Map(), surfaces: new Set(), bases: new Set() }, [savedWordsData, savedWordsError]);

  const exclusionState = useVocabularyExclusions();

  // PDF 출처 메타 (있으면)
  const { data: sourcePdf } = useQuery({
    queryKey: ['source-pdf', material?.source_pdf_id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('uploaded_pdfs')
        .select('id, title, page_count, storage_path, language, level')
        .eq('id', material.source_pdf_id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!material?.source_pdf_id,
  });

  // PDF 출처 자료의 다음 페이지 범위 분석 mutation
  const nextRangeMutation = usePdfRangeMutation({ material, sourcePdf, user, toast });

  const { data: readingProgress } = useQuery({
    queryKey: ['reading-progress', user?.id, id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('reading_progress')
        // last_token_idx: 다시 열 때 읽던 토큰(쪽 넘김이면 그 토큰의 쪽)으로 — useScrollRestore가 읽는 값인데
        // 예전 select에 빠져 있어 운영에서는 복원이 한 번도 돌지 않았다(e2e 모의 응답은 행 전체를 돌려줘 가려졌다).
        .select('is_completed, last_token_idx')
        .eq('user_id', user.id)
        .eq('material_id', id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  });

  // 시리즈 navigation: 같은 시리즈 prev/next + 시리즈/레벨 완주 안내 + 진척도
  const { prevLesson, nextLesson, seriesEndCard, seriesPosition } = useSeriesNeighbors(id, material?.title);

  // 책 챕터 목록(P1) — metadata.book이 있으면 같은 key의 형제 챕터를 불러 내비를 만든다
  const bookMeta = getBook(material?.processed_json?.metadata);
  // 정본 문학책(AOZORA-P0-5) — 원문이 정본과 대조된 장만, 제목·형제 이름을 대조표에서 읽는다(「과」 대신 一·二 / 1/2).
  // 저장된 자료 제목이 예전 표기(「鼻 — 1편」)여도 화면은 정본 표기를 따른다.
  const literatureBook = useLiteratureWork(bookMeta?.key, !!canonicalLiterature);
  const literatureTitleOf = (order) => (literatureBook ? literatureChapterTitle(literatureBook, order) : null);
  const viewerTitle = literatureTitleOf(bookMeta?.order) || material?.title;
  // 서버 제목 조회가 2.5초 제한에 걸리거나 세션 없이 돌면 탭 제목이 기본값으로 남는다(NAV-CONVERSATION-001-PROD,
  // M09 #1337 6184301047 — 서재에서 처음 열 때만, 새로고침하면 정상). 자료를 읽은 뒤 기본값일 때만 본문 제목으로 바꾼다.
  useEffect(() => {
    if (viewerTitle && document.title === VIEWER_FALLBACK_TITLE) document.title = `${viewerTitle} · manabi`;
  }, [viewerTitle]);
  const { data: bookChapters } = useQuery({
    queryKey: ['book-chapters', bookMeta?.key, material?.owner_id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('reading_materials')
        .select('id, title, processed_json->status, processed_json->metadata->book')
        .filter('processed_json->metadata->book->>key', 'eq', bookMeta.key)
        .eq('owner_id', material.owner_id);
      if (error) throw error;
      return (data || [])
        .map((r) => ({ id: r.id, title: r.title, status: r.status, order: Number(r.book?.order) || 0 }))
        .sort((a, b) => a.order - b.order || Number(a.id) - Number(b.id));
    },
    enabled: !!bookMeta?.key && !material?.__local,
    staleTime: 1000 * 60,
  });
  // 팀 사본(v2-AB R2)의 형제 과는 팀 목록 캐시에서 — 링크는 팀 페이지(?open=)를 거친다(받기 단일 소유).
  const navChapters = material?.__local
    ? chaptersForLocalNav(readIndexCache(material.__team)?.index, material.__team)
    : bookChapters;
  const navId = material?.__local ? parseLocalId(id) : id;
  const bookNav = (() => {
    if (!bookMeta || !navChapters?.length) return null;
    const idx = navChapters.findIndex((c) => c.id === Number(navId) || String(c.id) === String(navId));
    if (idx === -1) return null;
    return {
      title: bookMeta.title,
      pos: idx + 1,
      total: navChapters.length,
      prev: idx > 0 ? navChapters[idx - 1] : null,
      next: idx < navChapters.length - 1 ? navChapters[idx + 1] : null,
      // 이어 적기(#1077 5520128974) — 마지막 과의 「다음 →」 자리에 「다음 과 적기」(내 책만)
      key: bookMeta.key,
      canAppend: !!user?.id && material?.owner_id === user.id && !canonicalLiteratureLocked, // 정본 책(네 출처 모두)은 이어 적지 않는다
    };
  })();

  // 형제 내비 **한 문법**(뷰어 정돈 A안, #1077 5547935464) — 교재 시리즈(useSeriesNeighbors)와 책 챕터
  // (bookNav)가 같은 모양·같은 자리(경로 줄). 예전엔 시리즈는 헤더의 ◀ 3/20 ▶, 책은 본문 위 **채워진
  // 바** 50px였다. 이름은 툴팁에만 — H1이 이미 「책 — 과」·시리즈 챕터 제목을 들고 있어 화면에 찍으면
  // 중복이다(v2-Q ③과 같은 규칙을 책에도). 책이 시리즈보다 먼저 — 둘 다인 자료는 없다(책=사용자 등록·시리즈=정본).
  const siblingNav = bookNav
    ? {
        kind: 'book', label: `《${bookNav.title || '제목 없는 교재'}》`,
        pos: bookNav.pos, total: bookNav.total,
        prev: bookNav.prev && literatureBook ? { ...bookNav.prev, title: literatureTitleOf(bookNav.prev.order) } : bookNav.prev,
        next: bookNav.next && literatureBook ? { ...bookNav.next, title: literatureTitleOf(bookNav.next.order) } : bookNav.next,
        // 정본 문학책은 작가 목차면 「장」, manabi가 나눈 것이면 「부분」 — 교재의 「과」를 쓰지 않는다. 화면 읽기 프로그램에는
        // 목적지까지 읽어 준다(「다음 장: ごん狐 — 二」).
        ...(literatureBook
          ? (() => {
            const [prevLabel, nextLabel] = literatureBook.division === 'heading' ? ['이전 장', '다음 장'] : ['이전 부분', '다음 부분'];
            return {
              prevLabel: bookNav.prev ? `${prevLabel}: ${literatureTitleOf(bookNav.prev.order)}` : prevLabel,
              nextLabel: bookNav.next ? `${nextLabel}: ${literatureTitleOf(bookNav.next.order)}` : nextLabel,
            };
          })()
          // 아오조라 밖 정본 책(Standard Ebooks · 위키문헌 · 전자책 사이트)은 저장된 장 제목이 곧 정본 장 이름이다(빌드가 정한다).
          : canonicalLiteratureLocked
            ? { prevLabel: bookNav.prev ? `이전 장: ${bookNav.prev.title}` : '이전 장', nextLabel: bookNav.next ? `다음 장: ${bookNav.next.title}` : '다음 장' }
            : { prevLabel: '이전 과', nextLabel: '다음 과' }),
      }
    : (prevLesson || nextLesson)
      ? {
          kind: 'series', label: seriesPosition ? `${seriesPosition.level} ${seriesPosition.series}` : '',
          pos: seriesPosition?.current ?? null, total: seriesPosition?.total ?? null, prev: prevLesson, next: nextLesson,
          prevLabel: '이전 편', nextLabel: '다음 편',
        }
      : null;

  const { data: nextMaterial } = useQuery({
    queryKey: ['next-material', id, material?.processed_json?.metadata?.language],
    queryFn: async () => {
      const lang = material?.processed_json?.metadata?.language;
      // 이미 읽은 자료 ID 가져오기
      const { data: readIds, error: readIdsError } = await supabase
        .from('reading_progress')
        .select('material_id')
        .eq('user_id', user.id)
        .eq('is_completed', true);
      if (readIdsError) throw readIdsError;
      const doneSet = new Set((readIds || []).map(r => r.material_id));
      doneSet.add(id); // 현재 자료도 제외

      // 추천 후보는 메타만 필요 — processed_json 통짜(자료당 수백 KB)를 10행씩 끌지 않는다
      // (jsonb 경로 선택 — 책 챕터 쿼리 선례. 전수 조사 쿼리 다이어트).
      let query = supabase
        .from('reading_materials')
        .select('id, title, status:processed_json->>status, language:processed_json->metadata->>language, level:processed_json->metadata->>level')
        .eq('visibility', 'public')
        .neq('id', id)
        .limit(10);

      const { data, error } = await query;
      if (error) throw error;
      if (!data?.length) return null;

      // 같은 언어 → 같은 레벨 우선 필터
      const level = material?.processed_json?.metadata?.level;
      const candidates = data
        .filter(m => !doneSet.has(m.id) && m.status === 'completed')
        .sort((a, b) => {
          const aLang = a.language === lang ? 0 : 1;
          const bLang = b.language === lang ? 0 : 1;
          if (aLang !== bLang) return aLang - bLang;
          const aLevel = a.level === level ? 0 : 1;
          const bLevel = b.level === level ? 0 : 1;
          return aLevel - bLevel;
        });

      return candidates[0] || null;
    },
    enabled: !!user && !!completionModal,
    staleTime: 1000 * 60 * 5,
  });

  // 댓글 로직 (훅)
  // 비공개 자료는 작성자만 연다(아래 접근 제어) — 토론 상대가 없으니 카드도 조회도 없다(뷰어 정돈 A안).
  const materialComments = useMaterialComments({
    materialId: id, user, toast, enabled: !!material && material.visibility !== 'private',
  });
  const comments = materialComments.comments;
  const addCommentMutation = materialComments.addMutation;
  const deleteCommentMutation = materialComments.deleteMutation;

  // addMutation 성공 시 입력창 리셋 처리
  useEffect(() => {
    if (addCommentMutation.isSuccess) setCommentInput('');
  }, [addCommentMutation.isSuccess]);

  // 유창성 측정(v2-I R1a) — 카드·시트가 열려 있는 동안은 멈춘다: 사전을 찾는 시간을
  // 빼지 않으면 "많이 찾아볼수록 느린 독자"가 되어 숫자가 학습을 왜곡한다(설계 §1).
  // 이번 읽기에서 페이서가 한 번이라도 문장을 넘겼나 — 완독 detail의 paced가 여기서 온다.
  // 페이서로 읽은 속도는 '내가 낸 속도'가 아니라 '내가 설정한 속도'라, 표식 없이 섞이면
  // 유창성 지표가 자기 설정값을 되비추는 거울이 된다(설계 §8).
  const pacedRef = useRef(false);

  const readingTimer = useReadingTimer({
    enabled: !!user && !!material && !shouldReadComposerOriginal(material, originalParams),
    paused: isSheetOpen || !!selectedToken || !!activeModal,
  });

  const markCompleteMutation = useReadingCompletion({
    materialId: id, user, profile, fetchProfile: refreshProfileAfterActivity,
    material, generateQuiz,
    toast,
    // 완독 순간의 순수 읽기 시간·글자수 — 기록 여부 판정은 훅이 한다.
    readingMetricInput: () => ({
      ms: readingTimer.readMs(),
      chars: countReadableChars(material?.raw_text),
      paced: pacedRef.current,
    }),
  });

  // ── AD-R3 PR③ 「이 자료」 한 단어로 묶기 · 나누기 상태(설계서 docs/manabi-viewer-v2-ad-r3.md §4.1·§6) ──
  // boundaryPanel = {kind:'drag', key}(드래그 확인 줄) | {kind:'neighbor', tokenId, side}(⋯ 옆 단어와 묶기) | {kind:'split', tokenId}.
  // boundaryUndo = 「묶었어요/나눴어요 · 되돌리기」 — 그 토큰을 다시 열 때까지. boundaryPendingOpen = 재분석 알림 [보기] 목록.
  const [boundaryPanel, setBoundaryPanel] = useState(null);
  const [boundaryUndo, setBoundaryUndo] = useState(null);
  const [boundaryPendingOpen, setBoundaryPendingOpen] = useState(false);
  // 재분석에서 적용하지 못한 경계(pending)는 목업 문구 + [보기] → [문장] 탭 자리 목록(설계서 §6.3 마지막 목업).
  const showPendingBoundaries = (count) => toast(<span>{vt('분석을 다시 했어요. 직접 고친 단어 경계 {count}개는 이번 분석에 적용하지 못했어요.', { count })}{' '}
    <button type="button" className="btn btn--ghost btn--sm" style={{ pointerEvents: 'auto' }}
      onClick={() => { setSenseReviewIds(null); setBoundaryPendingOpen(true); setSentenceTabSignal(s => s + 1); }}>{vt('보기')}</button></span>, 'warning', 10000);

  // 재분석 로직 + UI
  const reanalyze = useReanalyze({ materialId: id, material, refetch, toast, explanationLocale: effectiveExplanationLocale, onPendingBoundaries: showPendingBoundaries });
  // 대화 모드(v2-Z Z-R1 ③) — 대화 하나 = 내 비공개 자료 한 건. 본문 자리에 말풍선을 펴고, 토큰·단어창·저장은 이 뷰어 그대로다.
  const conversation = conversationOf(material);
  const outputWords = useOutputWords(materialLang, { enabled: !!conversation });
  const [conversationOpening, setConversationOpening] = useState(false);
  const openConversation = useCallback(async ({ fresh = false } = {}) => {
    if (!user?.id || !material?.id || conversationOpening) return;
    setConversationOpening(true);
    try {
      const own = conversationOf(material);
      const cid = own && !own.parentId
        ? await startTopicConversation({ topic: own.topic, language: own.language, level: own.level })
        : await openConversationFor({ userId: user.id, parentId: own ? own.parentId : material.id, fresh: fresh || !!own });
      noteRouter.push(`/viewer/${cid}?returnTo=${encodeURIComponent(own ? (originalParams.get('returnTo') || '/materials') : `/viewer/${id}`)}`);
    } catch (cause) {
      toast(cause?.code === 'daily_limit' ? '오늘은 여기까지 · 내일 다시' : '대화를 열지 못했어요. 잠시 뒤 다시 해 주세요.', 'error');
    } finally {
      setConversationOpening(false);
    }
  }, [user?.id, material, conversationOpening, noteRouter, id, toast, originalParams]);
  // 머리 ⋯ → 지우기(Z-R2) = 서재 휴지통. 옮긴 뒤 들어온 곳(없으면 서재)으로 돌아간다.
  const deleteConversation = useCallback(async () => {
    try {
      await trashConversation(id);
      await invalidateLibrary(queryClient, user?.id);
      queryClient.invalidateQueries({ queryKey: ['conversation-rooms', user?.id] });
      toast('휴지통으로 옮겼어요.', 'success');
      noteRouter.push(readerReturnHref(originalParams.get('returnTo')));
    } catch (cause) {
      toast(friendlyToastMessage(cause), 'error');
    }
  }, [id, queryClient, user?.id, toast, noteRouter, originalParams]);
  // 받은 턴 · 채운 줄을 끼우는 계산(turnModel)은 대화 부품이 이미 받은 조각에 있다 — 여기서 그 조각을 쓴다(첫 로드 page 청크 밖).
  const handleConversationTurn = useCallback(async (body) => {
    const { applyTurnResult } = await loadTurnModel();
    let merged = false;
    queryClient.setQueryData(['material', id], (prev) => {
      const next = applyTurnResult(prev, body);
      merged = !!next;
      return next || prev;
    });
    if (!merged) refetch();
  }, [queryClient, id, refetch]);
  // 못 한 줄 자동 채우기(CONV-CHAT-001) — 받은 토큰을 실패 토큰 자리에 끼운다. 캐시가 어긋났으면 다시 불러온다.
  const handleConversationFill = useCallback(async (body) => {
    const { applyFillResult } = await loadTurnModel();
    let merged = false;
    queryClient.setQueryData(['material', id], (prev) => {
      const next = applyFillResult(prev, body);
      merged = !!next;
      return next || prev;
    });
    if (!merged) refetch();
  }, [queryClient, id, refetch]);
  const reanalyzeMutation = reanalyze.mutation;
  const startPassageMutation = reanalyzeMutation.mutate;
  useEffect(() => {
    if (!passageOf(material) || !user?.id || material.owner_id !== user.id) return;
    const timer = setTimeout(() => {
      if (takePassageAnalysis(user.id, material.id)) startPassageMutation({ resume: true });
    }, 0);
    return () => clearTimeout(timer);
  }, [material, user?.id, startPassageMutation]);
  const stopReanalysis = reanalyze.stop;
  const isStaleAnalysis = reanalyze.stale;
  const missingLineCount = reanalyze.missingIndices.length;
  const {
    reanalyzePanel, setReanalyzePanel,
    // setSelectedParas: 「문단 골라 분석」을 열 때 선택을 비운다 — 훅이 돌려주지 않아 버튼이 ReferenceError였다(no-undef 전수, 2026-10-17 KST).
    selectedParas, setSelectedParas, paragraphs,
    togglePara, requestFullReanalyze, startFullReanalyze, startPartialReanalyze,
  } = useReanalyzeUI({ reanalyze, material, toast, panel:modal('manage')?activeModal.value:null, onPanelChange:value=>changeModal('manage',value) });

  // ③ 원문 수정(오너 승인) — 소유자 전용, 저장 시 바뀐 줄만 재분석(sourceEdit.js 계획).

  const handleSourceEditSave = async (plan) => {
    if (composerOf(material) || canonicalLiteratureLocked || artBookLocked) return;
    if (!plan || plan.noop) { setSourceEditOpen(false); return; }
    if (!plan.ok) { toast(plan.reason, 'error'); return; }
    if (plan.expectedRaw !== material.raw_text || JSON.stringify(plan.expectedJson) !== JSON.stringify(material.processed_json)) {
      toast('편집하는 동안 자료가 바뀌었어요. 초안을 보관한 뒤 다시 열어 주세요.', 'error'); return;
    }
    try {
      await reanalyzeMutation.mutateAsync({
        selectedLineIndices: plan.selected,
        rawTextOverride: plan.newText,
        baseJsonOverride: plan.remapped,
      });
      setSourceEditOpen(false);
    } catch { /* mutation reports the error; keep the editor draft */ }

  };

  // 읽기 진행률 바 — readerRef는 본문 컨테이너에 부착
  // readerEl = 본문 요소(콜백 ref, READER-MOUNT-001). 본문은 자료보다 늦게 붙을 수 있다(계정 확인 중 골격 · 비공개 판정 — PRIVATE-GATE-AUTH-001).
  // 본문을 붙을 때 한 번 읽는 효과(진행률 스크롤 · 화면 높이 변수 · 시트 첫 자리)는 자료만 보면 본문이 없는 판에 걸리고 다시 걸 계기가 없었다 —
  // readerEl을 함께 본다.
  const [readerEl,setReaderEl] = useState(null);
  const { readerRef, readProgress: scrollReadProgress } = useReadProgress(material, readerEl);
  const attachReader = useCallback(node => { readerRef.current = node; setReaderEl(node); }, [readerRef]);
  const {keepPosition:keepReadingPosition,layoutVersion,cancelPosition:cancelReadingPosition} = useReaderLayout(readerRef, material?.processed_json, readerEl);
  // 병음 칸(ZH-SSR-001): 재지 않고 글꼴 상수 식(pinyinCellFormula)으로 낸다 — 서버 그림 · 하이드레이션 첫 렌더(둘 다 기본 설정 · 뿌리 16px)가
  // 같은 값이라 중국어 본문도 서버가 그린다. 예전에는 서버 값 44px을 붙은 뒤에 잰 47px로 바꾸며 본문이 다시 흘렀다(운영 실측 폰 · PC 47px).
  const [pinyinCell,setPinyinCell] = useState(() => pinyinCellFormula(fontSize, pinyinSize));
  // 본문을 처음 그리는 렌더에서 병음 칸을 미리 정한다(VIEWER-RENDER-001) — 그리고 난 뒤 효과에서 바꾸면 칸 변수(--pinyin-cell, .viewer-layout에서
  // 상속)가 바뀌어 본문 낱말 전부의 스타일 · 배치를 한 번 더 계산했다(1,280낱말 · CPU×4 실측 약 0.25초). 다시 보는 때(글꼴 조각 · 창 크기)는
  // 아래 watchPinyinCell — 잰 값은 안전망이다(settlePinyinCell). 하이드레이션 렌더(서버가 본문을 실은 문서)는 서버 값과 같아야 하므로 건너뛴다.
  const hydrated = useRef(false);
  useEffect(() => { hydrated.current = true; }, []);
  const pinyinPrimed = useRef('');
  const pinyinPrimeKey = materialLang === 'Chinese' && hydrated.current ? `${fontSize}|${pinyinSize}` : '';
  if (pinyinPrimeKey && pinyinPrimed.current !== pinyinPrimeKey) {
    pinyinPrimed.current = pinyinPrimeKey;
    const cell = pinyinCellFormula(fontSize, pinyinSize, rootFontPx(window, document));
    if (cell !== pinyinCell) setPinyinCell(cell);
  }
  // 중국어 격자(ZH-GRID-001): 낱말 사이 간격 없이 칸마다 같은 자간, 반각 묶음은 칸 수로 올림.
  const zhGrid = materialLang === 'Chinese';
  useZhGridRuns(readerRef, zhGrid);
  // 번체로 읽기(LIT-SRC-WS-1) — 정본 대조를 통과한 번체 사본이 있는 책에서만. 토큰 자리마다 같은 길이의 번체 글자를 보인다
  // (단어 카드·저장·복습·문장 지정은 간체 token.text 그대로). 어긋나면 null — 간체로 보인다.
  const zhHant = useScriptVariant(material);
  const scriptSurfaces = useMemo(() => (zhGrid && zhHant && settings.zhScript === 'hant'
    ? scriptVariantSurfaces(material?.processed_json, material?.raw_text, zhHant) : null),
  [zhGrid, zhHant, settings.zhScript, material?.processed_json, material?.raw_text]);
  // 병음 칸 폭 — 본문이 늦게 붙어도(비공개 안내가 먼저 그려진 판) 재고, 병음 글꼴 조각이 받아지면 다시 잰다(PINYIN-CELL-RACE-001, pinyinLayout.js).
  useEffect(()=>{
    if(materialLang!=='Chinese')return undefined;
    const root = () => readerRef.current;
    return watchPinyinCell({win:window,doc:document,root:()=>readerRef.current,pinyinRem:pinyinSize,fontRem:fontSize,onCell:cell => setPinyinCell(settlePinyinCell(cell,
      pinyinCellFormula(fontSize, pinyinSize, rootFontPx(window, document)), pinyinFontReady({win:window,doc:document,root,pinyinRem:pinyinSize})))});
  },[materialLang,fontSize,pinyinSize,material?.id,readerRef,readerEl]);

  // 아는 단어 표시와 복습 보호 상태는 같은 DB 트랜잭션으로 바뀐다.
  const knownLangCode = knownWordsLang(materialLang, learningCapabilities.known);
  // 아는 단어도 자료가 온 뒤 그 언어로 — 기본값(ja)으로 먼저 받으면 중국어 자료에서 ja · zh 두 번 나갔다(위 만남 동기화와 같은 원인).
  const knownState = useKnownWords(knownLangCode, !!knownLangCode && materialReady);
  const knownWordSet = useMemo(() => knownWordSetOf(knownState.data, exclusionState.data, knownLangCode), [knownState.data, exclusionState.data, knownLangCode]);

  // 스크롤 위치 저장(debounce 2s) + 재진입 시 자동 복원
  const { saveScrollPosition, tokenRefs, positionError, retryPosition } = useScrollRestore({ user, materialId: id, material, readingProgress, readerRef, ready: !bodyWarm });

  // 쪽 넘김 보기(READER-PAGED-001 — 기본, Aa 「보기」에서 스크롤 선택). 쪽 번호는 저장하지 않는다: 사용자가 쪽을
  // 넘기면 그 쪽 첫 토큰 번호를 지금과 같은 reading_progress.last_token_idx로 저장하고, 다시 열면 그 토큰의 쪽으로 간다.
  // 수업 모드는 교재 열이 스스로 스크롤하는 화면(칠판·도크)이라 스크롤 보기 그대로 둔다.
  const [pagesEl,setPagesEl] = useState(null);
  const pageBarRef = useRef(null), pagedGuard = useRef({}), pagedInitialAnchor = useRef(null);
  // 문장을 지정한 동안(접힌 문장 막대 · 문장 이동 막대가 바닥에 뜬다)은 쪽 상자 아래에 그 막대 자리를 비워 쪽 막대를 막대 위로 올린다
  // (뷰어 점검 A3, 오너 승인 2026-10-23 KST) — 예전엔 접힌 막대가 쪽 넘김 버튼을 덮었다. 지정이 이어지는 동안은 단어창을 열고 닫아도
  // 자리를 그대로 둬 쪽이 다시 흐르지 않는다(지정을 시작 · 해제할 때 한 번씩만 흐른다). 막대 높이는 뜬 막대에서 잰다.
  const [sentenceReserve, setSentenceReserve] = useState(false);
  const sentenceReserveRef = useRef(false), sentenceBarSpace = useRef(64);
  sentenceReserveRef.current = sentenceReserve;
  const readerView = settings.readerView === 'scroll' ? 'scroll' : 'paged';
  // 대화(CONV-CHAT-001 ②)는 채팅앱처럼 이어 스크롤한다 — 쪽으로 나누지 않는다.
  const pagedActive = readerView === 'paged' && !classStudyActive && !conversation;
  // 자동 진행은 세로 흐름(휠·터치 감지·문장 스크롤)에 맞춘 기능이라 쪽 넘김 보기에서는 끈다(설계 §4 P0) — 스크롤 보기는 그대로.
  const autoPaceOn = autoPace && !pagedActive;
  // 듣기 따라가기(뷰어 감사 목업 6 · 1단계) — 읽는 **문장**의 토큰(listenTokens)에 은은한 밑줄을 긋고 그 쪽으로 넘긴다.
  // 멈춤은 사람이 쪽을 넘길 때(onUserPage)만 — 그 듣기가 끝날 때까지 따라가지 않고(listenFollowOff) [지금 문장으로]가 뜬다
  // (listenStopped). 자동 이동이 거절되면(누르는 중 · 시트 · 범위 지정 · 키 차단 — pager.reveal auto) 그 문장 이동만 건너뛴다.
  // listenActive = 듣는 중(문장을 못 이은 문장이어도) — 손으로 넘기면 멈춤이 늘 걸리게. listenIndex = 지금 읽는 문장 번호.
  const [listenTokens, setListenTokens] = useState(null);
  const [listenStopped, setListenStopped] = useState(false);
  const listenActive = useRef(false), listenFollowOff = useRef(false), listenIndex = useRef(null);
  // 긴 글의 쪽 넘김은 구간 단위로 그린다(VIEWER-SECTIONS-001, 설계 · 쪽 막대 목업 오너 승인 2026-10-29 KST). 본문 칸 수에 비례해 느려지므로
  // (3,619칸 LCP 5.3 s · 낱말 누름 0.76 s 실측) 지금 구간의 줄만 그리고, 구간 끝에서 넘기면 다음 · 앞 구간으로 바꿔 끼운다(전자책 리더가 한 장씩
  // 그리는 방식). 줄은 문장 목록과 같은 규칙(readerLineGroups). 짧은 글(1,200칸 미만) · 스크롤 보기 · 수업은 지금 그대로 전부 그린다.
  const readerLines = useMemo(() => readerLineGroups(material?.processed_json?.sequence, material?.processed_json?.dictionary), [material?.processed_json]);
  const allSections = useMemo(() => buildReaderSections(readerLines), [readerLines]);
  const readerSections = pagedActive ? allSections : null;
  const tokenLine = useMemo(() => lineIndexOfTokens(readerLines), [readerLines]);
  const [sectionIdx, setSectionIdx] = useState(0);
  const section = readerSections ? Math.min(sectionIdx, readerSections.length - 1) : 0;
  const sectionOfToken = useCallback(tokenId => (allSections && tokenLine.has(tokenId) ? sectionOfLine(allSections, tokenLine.get(tokenId)) : null), [allSections, tokenLine]);
  const [sectionPageCounts, setSectionPageCounts] = useState([]);
  // sectionMoved = 사람이 구간을 옮겼다(그 뒤로는 읽던 곳 · 본문 귀환의 첫 구간 고르기가 끼어들지 않는다). sectionAnchor = 바꿔 끼운 구간에서 설 자리.
  // sectionWaiters = 다른 구간의 낱말을 기다리는 이동(본문 귀환 · 듣기 따라가기 · 문장 이동) — 그 구간을 그린 직후 낱말 요소를 넘긴다.
  const sectionMoved = useRef(false), sectionAnchor = useRef(null), sectionWaiters = useRef([]);
  useEffect(() => { setSectionIdx(0); setSectionPageCounts([]); sectionMoved.current = false; }, [id]);
  const pager = usePagedReader({
    enabled: pagedActive, pages: pagesEl, barRef: pageBarRef, resetKey: id,
    layoutKey: `${fontSize}|${lineGap}|${charGap}|${fontFamily}|${pronDisplay}|${pinyinSize}|${pinyinCell}|${fontStatus}|${uiLocale}|${wordStateHl}|${showPatterns}|${sentenceReserve}|${section}`,
    initialAnchor: () => { const el = pagedInitialAnchor.current; pagedInitialAnchor.current = null; return el?.isConnected ? { kind: 'element', el } : null; },
    onUserPage: anchor => {
      // 듣는 중에 손으로 넘겼다 — 이번 듣기 동안 따라가기 · 강조를 멈춘다(듣기 자체는 계속).
      if (listenActive.current) { listenFollowOff.current = true; setListenTokens(null); setListenStopped(true); }
      const tokenId = anchor?.el?.dataset?.sourceToken, index = tokenId ? material?.processed_json?.sequence?.indexOf(tokenId) : -1;
      if (index >= 0) saveScrollPosition(index);
    },
    // 구간 끝을 넘는 넘김 — 다음 구간은 첫 쪽, 앞 구간은 마지막 쪽에 선다(그 쪽 첫 낱말을 읽던 곳으로 남긴다).
    onEdge: dir => {
      if (!readerSections) return false;
      const next = section + dir;
      if (next < 0 || next >= readerSections.length) return false;
      sectionMoved.current = true;
      sectionAnchor.current = { anchor: dir > 0 ? { kind: 'start' } : { kind: 'tail', fromEnd: 0 }, save: true };
      setSectionIdx(next);
      return true;
    },
    // 밀기는 글자를 끌어 고르는 중이거나 단어창·보조 패널이 열려 있으면 무시한다(설계 §2).
    canSwipe: () => !pagedGuard.current.dragging && !pagedGuard.current.sheetOpen,
    canKey: () => !pagedGuard.current.blocked,
    // 자동 이동(듣기 따라가기)은 시트 · 드래그 범위 지정 · 키 차단 중에 진다 — 누르는 중은 pager가 직접 본다(reveal auto).
    canAutoReveal: () => { const g = pagedGuard.current; return !(g.sheetOpen || g.dragging || g.blocked); },
    bottomGap: () => {
      const layout = pagesEl?.closest('.viewer-layout'), base = parseFloat(getComputedStyle(layout || pagesEl).paddingBottom) || 12;
      if (!sentenceReserveRef.current || !layout) return base;
      // 바닥 막대가 없고 넓은 화면(옆 패널)이면 비울 자리가 없다. 좁은 화면에서 시트가 펼쳐져 막대를 대신하는 동안은 잰 값을 그대로 둔다.
      const bar = layout.querySelector('.viewer-inspector.is-collapsed, .sentence-move-bar');
      if (!bar && layout.getBoundingClientRect().width >= 1120) return base;
      return Math.max(base, sentenceBarSpace.current);
    },
  });
  // 서버가 그린 본문의 미리 그린 쪽 표시(VIEWER-SSR-001)는 쪽 제어기가 제 표시를 그린 뒤(같은 커밋 — 그리기 전) 뗀다.
  useLayoutEffect(() => { if (ssrFirst.current && (pager.ready || !pagedActive)) viewerSsrPaintDone(); }, [pager.ready, pagedActive]);
  // 진행률 소비처(진행 막대·그룹 같이 읽기 push)는 같은 값을 받는다 — 쪽 넘김이면 쪽 기준(설계 §4).
  // 쪽 넘김의 진도는 readProgress — 듣기 따라가기의 자동 이동은 진도를 올리지 않는다(따라가기 전 듣기는 쪽을 안 옮겨 진도 불변).
  // 앞 줄만 그린 동안(VIEWER-WARM-001)의 쪽 수는 글 전체가 아니다 — 그 진도(1 / 3쪽 = 33%)가 그룹 같이 읽기 최대값(useGroupReadPush)에 남지 않게 0.
  const readProgress = bodyWarm && material ? 0 : pagedActive
    ? (readerSections ? Math.round(sectionedPercent(readerSections, section, pager.readProgress)) : pager.readProgress)
    : scrollReadProgress;
  // 구간을 바꿔 끼운 직후 — 설 자리를 쪽 제어기에 넘기고 같은 틱에 다시 잰다(다음 프레임으로 미루면 옛 쪽 위치에 새 구간이 한 번 그려진다).
  // 사람이 넘긴 것이면 그 쪽 첫 낱말을 읽던 곳으로 남기고, 그 구간을 기다리던 이동에는 낱말 요소를 준다(이동은 그 뒤 자기 쪽으로 — reveal).
  useLayoutEffect(() => {
    const controller = pager.controller?.();
    const pending = sectionAnchor.current; sectionAnchor.current = null;
    if (controller) {
      if (pending) controller.anchor = pending.anchor;
      controller.relayout();
      if (pending?.save) controller.goTo(controller.state.page, { user: true });
    }
    for (const waiter of sectionWaiters.current.splice(0)) { const el = tokenRefs.current[waiter.tokenId]; waiter.resolve(el?.isConnected ? el : null); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section]);
  // 첫 쪽 먼저 그리기의 마무리(VIEWER-WARM-001). 매 커밋 뒤 칠하기 전에 본다(가벼운 비교뿐 — 끝나면 바로 빠진다).
  //  · 이번 그림이 앞 줄만 그리지 않았으면(짧은 글 · 분석 중 원문 · 대화 · 수업 등) 끝낸다 — 되돌리기가 기다리지 않게.
  //  · 앞 줄로 첫 쪽(쪽 넘김: 둘째 쪽이 생김 · 스크롤: 화면 아래를 넘김)이 안 차면 칠하기 전에 바로 전부 — 빈 아래쪽이 한 번도 보이지 않는다.
  //  · 찼으면 한 번 칠한 뒤(다음 프레임 → 작업 하나 뒤) 나머지를 붙인다. 쪽 제어기는 본문 변화를 보고 다시 잰다(지금 쪽 · 기준 글자 그대로).
  useLayoutEffect(() => {
    if (!bodyWarm || !material) return;
    if (!warmSliced.current) { setWarmDoneId(id); return; }
    // 쪽 상자는 DOM에서 읽는다 — 본문과 같은 커밋에 처음 붙으면 pagesEl(상태)은 이 커밋에서 아직 null이다(불러오기 그림 → 본문 첫 커밋).
    const reader = readerRef.current, pagesNode = pagesEl || reader?.closest?.('[data-reader-pages]'), filled = pagedActive
      ? !!pagesNode && pagesNode.scrollWidth > pagesNode.clientWidth + 1
      : !!reader && reader.getBoundingClientRect().bottom > window.innerHeight;
    if (!filled) { setWarmDoneId(id); return; }
    if (warmTimer.current) return;
    const done = () => { warmTimer.current = null; setWarmDoneId(id); };
    const frame = requestAnimationFrame(() => { const t = setTimeout(done, 0); warmTimer.current = { cancel: () => clearTimeout(t) }; });
    warmTimer.current = { cancel: () => cancelAnimationFrame(frame) };
  });
  useEffect(() => () => { warmTimer.current?.cancel(); warmTimer.current = null; }, [id]);
  // 나머지를 붙인 커밋에서 바로 다시 잰다 — 다음 프레임(본문 변화 감시)까지 미루면 앞 줄만큼의 쪽 수(「1 / 3쪽」)가 한 프레임 보인다.
  const warmWas = useRef(false);
  useLayoutEffect(() => { if (warmWas.current && !bodyWarm) pager.controller?.()?.relayout(); warmWas.current = bodyWarm && !!material; });
  // 지나온 구간의 쪽 수 — 쪽 막대 「N쪽」 · 「N / 전체쪽」(목업 승인).
  // 쪽 수는 제어기에서 읽는다 — 구간을 바꾼 첫 그리기의 pager.count는 아직 앞 구간 값이다(제어기는 위 배치 효과에서 이미 다시 쟀다).
  useEffect(() => {
    const state = readerSections ? pager.controller?.()?.state : null;
    if (!state?.ready) return;
    setSectionPageCounts(prev => (prev[section] === state.count ? prev : Object.assign([...prev], { [section]: state.count })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readerSections, pager.ready, pager.count, section]);
  // 다른 구간의 낱말 요소 — 지금 구간이면 바로, 다른 구간이면 그 구간을 그린 뒤. 없으면 null.
  const sectionTokenElement = useCallback(tokenId => {
    const el = tokenRefs.current[tokenId];
    if (el?.isConnected) return Promise.resolve(el);
    const target = readerSections ? sectionOfToken(tokenId) : null;
    if (target == null || target === section) return Promise.resolve(null);
    sectionMoved.current = true;
    return new Promise(resolve => { sectionWaiters.current.push({ tokenId, resolve }); setSectionIdx(target); });
  }, [readerSections, sectionOfToken, section, tokenRefs]);
  // 첫 구간 고르기 — 본문 귀환(sourceToken) · 읽던 곳(last_token_idx)의 낱말이 든 구간에서 연다(사람이 구간을 옮기기 전까지).
  useEffect(() => {
    if (!allSections || sectionMoved.current || typeof window === 'undefined') return;
    const seq = material?.processed_json?.sequence, idx = readingProgress?.last_token_idx;
    const tokenId = [new URLSearchParams(window.location.search).get('sourceToken'), Number.isInteger(idx) ? seq?.[idx] : null].find(t => t && tokenLine.has(t));
    if (tokenId) setSectionIdx(sectionOfToken(tokenId) ?? 0);
  }, [allSections, readingProgress, material?.processed_json, tokenLine, sectionOfToken]);
  // 쪽 막대 — 구간이 있으면 앞 · 뒤 구간까지 넘길 수 있고, 표시는 글 전체 기준(목업 승인).
  const pageBarPager = (() => {
    // 첫 쪽 먼저 그리는 동안(VIEWER-WARM-001)은 쪽 수가 아직 앞 줄만큼이다 — 틀린 「1 / 6쪽」 대신 자리만 둔다(나머지를 붙이면 바로 바뀐다).
    if (bodyWarm && material) return { ...pager, labelText: '\u00a0' };
    if (!readerSections) return pager;
    const pos = sectionedPagePosition({ section, page: pager.page, counts: readerSections.map((_, i) => sectionPageCounts[i]),
      percent: sectionedPercent(readerSections, section, pager.progress) });
    return { ...pager, hasPrev: pager.page > 0 || section > 0, hasNext: pager.page < pager.count - 1 || section < readerSections.length - 1,
      labelText: pos.count ? vt('{page} / {count}쪽 · {percent}%', pos) : pos.page ? vt('{page}쪽 · {percent}%', pos) : `${pos.percent}%` };
  })();
  // 그룹 같이 읽기 진도 push(§4.3) — 이번 주 지정 자료일 때만, 실패 조용히
  useGroupReadPush(material?.id, user?.id, readProgress);
  // 보기 전환 — 스크롤 → 쪽이면 지금 화면 맨 위 글자를 첫 기준으로 넘긴다(쪽 → 스크롤은 훅이 기준 글자를 가운데로 데려온다).
  // 쪽 → 스크롤 → 쪽 왕복: 가운데로 데려온 그 글자가 아직 화면에 있으면 그 글자로 돌아간다 — 맨 위 글자는 앞 쪽 글이라
  // 왕복마다 한 쪽씩 앞으로 밀렸다(뷰어 점검 2026-10-23).
  const viewSwitchAnchor = useRef(null);
  const changeReaderView = next => {
    if (next === readerView) return;
    if (next === 'scroll') {
      const anchor = pager.controller?.()?.anchor, target = anchor?.el || anchor?.range?.startContainer;
      const el = target?.nodeType === 1 ? target : target?.parentElement;
      viewSwitchAnchor.current = el?.closest?.('[data-source-token]') || null;
    }
    if (next === 'paged' && readerRef.current) {
      const bounds = readerVisibleBounds(readerRef.current);
      const kept = viewSwitchAnchor.current?.isConnected ? viewSwitchAnchor.current : null, rect = kept?.getBoundingClientRect();
      viewSwitchAnchor.current = null;
      pagedInitialAnchor.current = (rect && rect.bottom > bounds.top && rect.top < bounds.bottom ? kept : null)
        || captureReadingAnchor(readerRef.current, bounds.top, bounds.bottom)?.element || null;
      // 긴 글이면 그 글자가 든 구간부터 그린다(VIEWER-SECTIONS-001) — 같은 줄 상자(key = 글 전체 줄 번호)가 남아 기준 글자도 그대로다.
      const anchorSection = sectionOfToken(pagedInitialAnchor.current?.closest?.('[data-source-token]')?.dataset?.sourceToken);
      if (anchorSection != null) { sectionMoved.current = true; setSectionIdx(anchorSection); }
    }
    settings.setReaderView(next);
  };
  const [sourceFocusId, setSourceFocusId] = useState(null);
  const [restoredClassSource,setRestoredClassSource]=useState(null);
  useEffect(()=>setRestoredClassSource(null),[id]);
  const classResumeSelection=useRef(null);
  useEffect(()=>{
    const tokenId=originalParams.get('sourceToken');
    const scope=`${id}:${tokenId}`;
    if(originalParams.get('classSaved')!=='1'||originalParams.get('sourceQuote')||!tokenId||classResumeSelection.current===scope)return;
    const token=material?.processed_json?.dictionary?.[tokenId];
    if(!token||(originalParams.get('sourceQuote')&&originalParams.get('sourceQuote')!==token.text))return;
    classResumeSelection.current=scope;setSelectedToken({...token,id:tokenId});setIsSheetOpen(true);
  },[id,material,originalParams]);


  // 단어 저장 카운트 (복습 유도용)
  const saveCountRef = useRef(0);

  // W R1 — 키 `1`~`4` = 등급 저장, `Ctrl/⌘+Z` = 마지막 저장 취소(새로 넣은 행만). 문서 리스너
  // 하나(VocabPage 수동 추가 다이얼로그의 keydown 관용구 — 마운트 등록·언마운트 해제). 가드:
  // 입력 요소 포커스(편집·코멘트·검색)·조합키·카드 닫힘·이미 저장 상태에서는 발동하지 않고,
  // 입력 요소 안의 ⌘Z는 브라우저 기본 undo를 가로채지 않는다. 핸들러는 ref로 읽어 렌더마다
  // 리스너를 갈아 끼우지 않는다.
  const lastSaveRef = useRef(null);
  const keyHandlersRef = useRef({});
  useEffect(() => {
    function onKeyDown(e) {
      const h = keyHandlersRef.current;
      if (lastSaveRef.current?.expiresAt < Date.now()) lastSaveRef.current = null;
      if (lastInlineGradeRef.current?.expiresAt < Date.now()) lastInlineGradeRef.current = null;
      const inField = e.target?.closest?.('input, textarea, select, [contenteditable="true"], [role="textbox"]');
      if ((e.key === 'z' || e.key === 'Z') && (e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey) {
        if (inField || h.blocked || e.isComposing || e.repeat || e.defaultPrevented || (!lastSaveRef.current && !lastInlineGradeRef.current)) return;
        const inViewer = e.target?.closest?.('.viewer-3col, .toast-container')
          || (e.target === document.body && document.querySelector('.viewer-3col'));
        if (!inViewer) return;
        e.preventDefault(); h.undo?.(); return;
      }
      if (!viewerCommandAllowed(e, { cardOpen: h.cardOpen, blocked: h.blocked })) return;
      if (e.metaKey || e.ctrlKey || e.altKey || !/^[1-4]$/.test(e.key)) return;
      if (h.inlineDue) { e.preventDefault(); h.gradeInline?.(Number(e.key)); return; }
      if (!h.saveLocked) { e.preventDefault(); h.addToVocab?.(Number(e.key)); }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);
  const lastInlineGradeRef = useRef(null);
  const undoBusy = useRef(false);
  useEffect(() => { lastSaveRef.current = null; lastInlineGradeRef.current = null; }, [id, user?.id]);
  useEffect(() => { gradeAction.current += 1; }, [id, user?.id]);

  // 본문 낱말(ReaderToken, memo)에 넘기는 고정 함수(VIEWER-TAP-PERF-001) — 매 렌더 새 함수면 memo가 깨져 낱말 수백 개가
  // 모두 다시 그려진다. 부를 때는 이번 렌더의 handleTokenClick · 문장 지정을 그대로 쓴다(ref는 렌더마다 갱신).
  const tokenClickRef = useRef(null);
  const onReaderTokenClick = useCallback((token, tokenId) => tokenClickRef.current?.(token, tokenId), []);
  const linePickRef = useRef(null);
  const onReaderLinePick = useCallback((lineHead) => linePickRef.current?.(lineHead), []);
  const handleTokenClick = (token, tokenId) => {
    // 일본어 덩어리(JA-UNITS-001 C2): 조각 칸 어디를 눌러도 덩어리 전체를 고른다 — 카드 토큰은 덩어리 표면 · 덩어리 기본형, id는 첫 조각.
    const chunk = readerChunks?.get(tokenId);
    if (chunk) ({ token, id: tokenId } = chunkCardToken(material.processed_json.dictionary, chunk));
    setRestoredClassSource(null);
    if (token.pos === '개행') return;
    // 집중 모드 단일 규칙(오너 확정 2026-08-20): 지정 문장 '밖' 탭 = 순수 이동 — 지정만
    // 옮기고 카드·분석·발화·시트 없음, 뜻이 필요하면 지정된 문장 '안'에서 한 번 더 탭.
    // '안' 탭 = 아래 기존 단어 카드. 지정 없음(발동 대기)도 같은 규칙의 특수형(모든 탭이
    // 밖 = 첫 탭이 문장 지정). 문장 단위가 아닌 줄(막대 없는 2자 미만)은 무시 — 카드
    // 폴백을 두면 첫 탭이 곧장 카드를 띄우는 뒷문이 된다.
    if (focusMode) {
      const line = sentenceOfToken.get(tokenId) || null;
      if (!line) return;
      if (line.key !== pickedKey) {
        tokenRange.clearRange();
        setPickedKey(line.key);
        setSelectedRangeText(line.text);
        clearAnalysisPanels(); // 이전 문장 분석이 낡은 채 남지 않게 — 순수 이동과 동일 원칙
        return;
      }
    }
    // 문장부호는 카드를 열지 않는다(집중 모드의 문장 지정은 위에서 그대로 받는다).
    if (!opensWordCard(token)) return;
    // 탭 규칙은 두 단계다(Y 설계 ③ — 발음 공개 단계 제거, 오너 확정 2026-09-05):
    // ① 집중 모드 문장 밖 = 이동(위에서 이미 return) → ② 그 외 단어 카드. 발음이 가려진
    // 단어도 첫 탭에 카드가 열린다(카드가 발음을 보여 준다).
    detailGate.current.cancel();
    selectionGate.current.cancel();
    setLeftPanelLoading(false);
    setDragAnalyzing(false);
    const t = { ...token, id: tokenId };
    // 다른 줄 단어 = [문장] 탭의 앞 문장 번역은 이 카드의 문장이 아니다 — 비워서 남지 않게(AE-R2 §1.2).
    // 같은 줄(막대 문장·그 줄 안 드래그)은 그 줄의 번역이라 둔다. 수업 모드는 자기 경로를 유지한다.
    if (!classStudyActive && !sentencePanelBelongsToLine(leftPanelText, ctxSentenceOf(t))) {
      setLeftPanelText('');
      setLeftPanelResult('');
    }
    resetWordPanelScroll();
    setSelectedToken(t);
    setIsSheetOpen(true);
    setDragTokens(null);
    setWordDetail(null);
    setInspectChar(null);
    // 집중 모드에서는 단어 열람이 지정을 풀지 않는다 — 풀리면 다음 탭이 다시 '문장
    // 지정'으로 바뀌는 플립플롭이 생긴다(오너 확정 스펙의 동반 수정).
    if (!focusMode) setPickedKey(null);
    setIsEditingToken(false); // 다른 단어로 넘어가면 편집 패널 접기
    tokenRange.clearRange(); // 범위 지정 이펙트와 상호 배타
    setRightSheetSignal(s => s + 1);
    if (settings.autoSpeakOnClick && ttsSupported && t.text) {
      speak(t.text, materialLang, { ...ttsOptsFor(ttsRate), preferBrowser: true });
    }
    // 클릭한 토큰 인덱스를 스크롤 위치로 저장
    const json = material?.processed_json;
    if (json?.sequence) {
      const idx = json.sequence.indexOf(tokenId);
      if (idx >= 0) saveScrollPosition(idx);
    }
  };
  tokenClickRef.current = handleTokenClick;

  // ② 리스트 단어 탭 → 팝업 대신 단어 카드가 리스트 위에(오너 승인). 문장 컨텍스트
  // (리스트·막대 지정·집중 어둡기)를 유지해야 하므로 dragTokens·pickedKey는 건드리지 않는다.
  const resetWordPanelScroll = () => {
    for (const panel of document.querySelectorAll('.viewer-inspector [data-panel="right"]')) panel.scrollTop = 0;
  };
  const handleListWordClick = (t) => {
    detailGate.current.cancel();
    resetWordPanelScroll(); // 동일한 단어·문맥을 다시 선택해도 카드가 화면 위에 보이도록.
    t = { ...t, __viewerSentence: ctxSentenceOf(t) ?? leftPanelText, __viewerMaterialId: String(id) };
    setSelectedToken({ ...t });
    setIsSheetOpen(true);
    setWordDetail(null);
    setInspectChar(null);
    setIsEditingToken(false);
    setRightSheetSignal(s => s + 1);
  };

  const closeWordCard = () => {
    // 초점은 카드를 연 단어 조작(.surface[role=button])으로 돌려준다(#1323).
    // 단어 없이 문장 패널만 닫으면 그 문장의 막대(.line-pick)로 — 없으면 초점이 페이지 맨 앞으로 떨어졌다(뷰어 점검 2026-10-23).
    const lineHead=pickedSentence?tokenRefs.current[pickedSentence.firstTokenId]:null;
    const trigger=tokenFocusTarget(selectedToken?.id?tokenRefs.current[selectedToken.id]:null)
      ??lineHead?.querySelector('.line-pick')??tokenFocusTarget(lineHead);
    trigger?.focus({preventScroll:true});
    detailGate.current.cancel();
    setIsSheetOpen(false);
    setSelectedToken(null);
    setWordDetail(null);
    setInspectChar(null);
    setIsEditingToken(false);
    setSenseReviewIds(null); // AD-R4 「뜻 확인 필요」 목록도 시트와 함께 닫는다
    setBoundaryPendingOpen(false);
  };

  // ④ 같은 글자 재탭 = 닫기, 다른 글자 = 교체
  const closeInspectChar = useCallback(() => setInspectChar(null), []);
  const toggleInspectChar = (ch, key, reading) => {
    setInspectChar(prev => (prev?.key === key ? null : { ch, key, reading }));
  };

  // ⑤ 유의어·반의어 칩 — 탭하면 그 단어의 카드로 교체(handleListWordClick 재사용, 새 상태 없음)
  const renderSynAntChips = (list) => list.map((x) => (
    <button
      key={x.w}
      className="syn-ant__chip"
      lang={contentLangTag}
      onClick={() => handleListWordClick({ text: x.w, base_form: x.w, meaning: x.ko, furigana: x.r, pos: '', __viewerSentence: ctxSentenceOf(selectedToken) ?? leftPanelText, __viewerMaterialId: String(id) })}
    >
      <span>{x.w}</span>
      {x.r && <span className="syn-ant__r pinyin-text">{x.r}</span>}
      {x.ko && <span className="syn-ant__ko">{x.ko}</span>}
    </button>
  ));

  // 카드는 패널 맨 위에 붙는다 — 리스트를 내려 본 뒤 탭해도 보이도록 스크롤 복귀
  // (데스크톱 우측 패널 + 모바일 시트 섹션, 둘 다 렌더 사본이라 전부 복귀).
  useEffect(() => {
    if (!selectedTokenRef.current || !isSheetOpen) return;
    for (const el of document.querySelectorAll('.viewer-inspector .reader-card-body')) { el.scrollTop = 0; delete el.dataset.headScroll; }
    resetWordPanelScroll();
    const frame = requestAnimationFrame(() => {
      for (const card of document.querySelectorAll('.word-detail-card')) {
        if (card.getClientRects().length) { card.focus({ preventScroll: true }); break; }
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [selectedToken?.id, selectedToken?.text, isSheetOpen]);

  // ⑤ 유의어·반의어(오너 승인) — 내용어만(synAntEligible),
  // localStorage 캐시라 단어당 1회 초소형 호출. 늦게 온 응답이 다른 단어에 붙지 않게 가드.
  // AE-R1 「더 알아보기」(VIEWER-V2-ROUNDS-001 §2.1): AI로 새로 만드는 것이라 요청 버튼이다. 이미 만든 결과(캐시)가
  // 있으면 카드를 열 때 버튼 대신 바로 보인다 — 캐시 확인은 localStorage만(네트워크 0). 접기(details)는 없다.
  const [synAntRequest,setSynAntRequest]=useState(0); // 0 = 요청 전(캐시만), n = [비슷한 말 찾기] n번째 누름
  useEffect(()=>setSynAntRequest(0),[selectedToken?.id,selectedToken?.text]);
  const [synAnt, setSynAnt] = useState(null);
  useEffect(() => {
    if (!selectedToken || !isSheetOpen || !synAntEligible(selectedToken, materialLang)) {
      setSynAnt(null);
      return undefined;
    }
    let alive = true;
    // 손님은 캐시만 본다 — AI는 서버가 401로 막으니 요청하지 않고 로그인 안내를 보인다(목업 viewer-audit §1, 번역 칸과 같은 규칙).
    if (!synAntRequest || !user?.id) {
      setSynAnt(null);
      peekSynAnt(selectedToken, materialLang)
        .then((r) => { if (alive && r) setSynAnt({ loading: false, ...r }); })
        .catch(() => {});
      return () => { alive = false; };
    }
    setSynAnt({ loading: true, syn: [], ant: [] });
    fetchSynAnt(selectedToken, materialLang)
      .then((r) => { if (alive) setSynAnt({ loading: false, ...r }); })
      .catch(() => { if (alive) setSynAnt({ loading: false, error: true, syn: [], ant: [] }); });
    return () => { alive = false; };
  }, [selectedToken, isSheetOpen, materialLang, synAntRequest, user?.id]);

  // AE-R1(VIEWER-V2-ROUNDS-001 §2.1 「없어지는 것」·§3): 단어 탭의 문맥 설명 버튼(이 문장에서는…)과 그 설명 상태를 걷었다.
  // /api/explain token 분기·ctxExplain.js는 AD-R4가 대신할 때까지 남는다(suspect 기록이 비는 것은 정본 §3이 감수).
  // 번역·단어 설명의 요청 문맥은 아래 훅을 평가하기 전에 준비한다.
  const [leftPanelText, setLeftPanelText] = useState('');
  const [leftPanelResult, setLeftPanelResult] = useState('');
  const [leftPanelLoading, setLeftPanelLoading] = useState(false);
  const selectedSentenceRef = useRef(''); selectedSentenceRef.current = leftPanelText;
  const explainSelectedSentenceRef = useRef(null);
  // 문장 이동(▲/▼) — 지정 가능한 문장 목록. 렌더의 lineGroups와 같은 규칙으로
  // sequence에서 파생한다(문장 막대와 단위 동조 — sentenceNav 계약 참조).
  const sentences = useMemo(() => {
    const seq = material?.processed_json?.sequence;
    const dict = material?.processed_json?.dictionary;
    if (!seq?.length || !dict) return [];
    const rawLines = material?.raw_text?.split('\n') ?? [];
    return pickableSentenceUnits(readerLineGroups(seq, dict), rawLines, { dictionary: dict, language: materialLang });
  }, [material?.processed_json, material?.raw_text, materialLang]);
  // 토큰 → 그 토큰이 든 문장(지정 · 단어 카드 문맥 · 저장 출처 문장이 같은 문장을 쓴다).
  const sentenceOfToken = useMemo(() => {
    const map = new Map();
    for (const sentence of sentences) for (const tokenId of sentence.tokenIds) map.set(tokenId, sentence);
    return map;
  }, [sentences]);
  const sentencesByLine = useMemo(() => {
    const map = new Map();
    for (const sentence of sentences) {
      if (!map.has(sentence.rawIdx)) map.set(sentence.rawIdx, []);
      map.get(sentence.rawIdx).push(sentence);
    }
    return map;
  }, [sentences]);

  // 본문 토큰의 원문 줄(문단) — 카드 문장 줄이 그 안에서 누른 자리를 찾는다(cardSentenceOf).
  const lineTextOf = (tok) => {
    const m = typeof tok?.id === 'string' ? tok.id.match(/^(?:id|failed)_(\d+)_/) : null;
    return m ? material?.raw_text?.split('\n')[Number(m[1])] || null : null;
  };
  const ctxSentenceOf = (tok) => {
    // 본문은 그 토큰이 든 한 문장(마침표까지 — 오너 선택 2026-10-24 KST, 지정 · [문장] 탭 · 저장 출처가 같은 문장),
    // 문장 단위가 없는 줄(2자 미만)은 원문 줄, 무id 리스트·칩은 카드가 열린 당시의 문맥을 유지한다.
    if (typeof tok?.id === 'string' && /^(?:id|failed)_\d+_/.test(tok.id)) return sentenceOfToken.get(tok.id)?.text || lineTextOf(tok);
    return tok?.__viewerMaterialId === String(id) ? tok.__viewerSentence ?? null : null;
  };
  // AE-R1 문장 줄(VIEWER-V2-ROUNDS-001 §2.1): 줄 번호 → 그 줄 토큰(json.sequence 순서). 누른 자리를 문자열 검색이 아니라
  // 토큰 순서로 찾아 같은 단어가 여러 번 나와도 누른 곳 하나만 칠한다(sentenceAroundToken).
  // 일본어 누르는 덩어리(JA-UNITS-001 C2) — 분석 결과 · 토큰 id · 본문 칸은 그대로, 누름과 선택만 덩어리로.
  const readerChunks = useMemo(() => {
    const pj = material?.processed_json;
    if (materialLang !== 'Japanese' || !pj?.sequence || !pj?.dictionary) return null;
    return buildReaderChunks(pj.sequence, pj.dictionary);
  }, [material?.processed_json, materialLang]);
  const lineTokensByIndex = useMemo(() => {
    const seq = material?.processed_json?.sequence, dict = material?.processed_json?.dictionary;
    const lines = new Map();
    if (!Array.isArray(seq) || !dict) return lines;
    for (const tokenId of seq) {
      const m = /^(?:id|failed)_(\d+)_/.exec(tokenId);
      const token = dict[tokenId];
      if (!m || !token || token.pos === '개행') continue;
      const line = Number(m[1]);
      if (!lines.has(line)) lines.set(line, []);
      lines.get(line).push({ id: tokenId, text: token.text });
    }
    return lines;
  }, [material?.processed_json]);
  const cardSentenceOf = (tok, tight = false) => {
    const line = lineTextOf(tok) ?? ctxSentenceOf(tok);
    if (!tok || !line) return null;
    const m = typeof tok.id === 'string' ? /^(?:id|failed)_(\d+)_/.exec(tok.id) : null;
    const tokens = m ? lineTokensByIndex.get(Number(m[1])) || [] : [];
    let lineTokens = tokens, index = m ? tokens.findIndex((t) => t.id === tok.id) : -1;
    // 덩어리를 고르면 문장 줄도 덩어리 전체를 칠한다(첫 조각 자리 + 덩어리 표면).
    const chunk = tok.__chunk;
    if (chunk && index >= 0) {
      const rest = new Set(chunk.ids.slice(1));
      lineTokens = tokens.filter((t) => !rest.has(t.id)).map((t) => (t.id === chunk.ids[0] ? { ...t, text: chunk.surface } : t));
      index = lineTokens.findIndex((t) => t.id === tok.id);
    }
    const found = index >= 0
      ? sentenceAroundToken({ line, tokens: lineTokens, index, language: materialLang, term: tok.text })
      : sentenceAroundTerm({ line, term: tok.text, language: materialLang });
    return found ? clipSentenceToBudget(found, tight ? { budget: SENTENCE_LINE_BUDGET_TIGHT } : undefined) : null;
  };
  // 문형 한 줄의 팝오버(Q6 — 비모달, 접힘 0). 다른 단어로 가면 닫는다.
  const [patternOpen, setPatternOpen] = useState(false);
  useEffect(() => { setPatternOpen(false); }, [selectedToken?.id, selectedToken?.text]);
  // [문장] 탭 패턴 카드가 둘일 때 원문 표시가 따르는 카드(목업 U 4판). 탭 문장이 바뀌면 첫 카드로.
  const [sentencePatternPick, setSentencePatternPick] = useState(0);
  useEffect(() => { setSentencePatternPick(0); }, [leftPanelText]);
  const preserveOpenWord = !classStudyActive && !studyContext && !material?.__local
    && !/^\/class\//.test(originalParams.get('returnTo') || '') && !!selectedToken && isSheetOpen;
  // AD-R3 §7.5 한국어 나눈 조각 — 뜻은 저장된 형태 분석 설명뿐이다. 문맥 설명 오버레이(AI)·단어장 저장·등급을 붙이지 않는다.
  const koreanPieceSelected = materialLang === 'Korean' && !!selectedToken?.id && !!koreanBoundaryPiece(material?.processed_json, selectedToken.id);
  // 일본어 문형 덩어리(かもしれない · なければならない) — 단어장 등급 대신 문법 복습 담기(JA-UNITS-001 C2).
  const jaPatternSelected = materialLang === 'Japanese' && selectedToken?.__chunk?.kind === 'pattern';
  const noWordSave = koreanPieceSelected || jaPatternSelected;
  const localizedWord = useViewerExplanation({token: selectedToken, sentence: ctxSentenceOf(selectedToken) ?? leftPanelText,
    locale: effectiveExplanationLocale, sourceLocale: selectedToken?.meaningLocale || selectedToken?.explanationLocale || material?.processed_json?.metadata?.explanationLocale || 'ko',
    scope: cacheScope, enabled: materialLang === 'Korean' && isSheetOpen && !koreanPieceSelected});
  const koreanSaveDisplayScope = useRef('');
  koreanSaveDisplayScope.current = JSON.stringify([user?.id, id, effectiveExplanationLocale, selectedToken?.id, selectedToken?.text, material?.raw_text]);
  useEffect(() => {
    detailGate.current.cancel(); selectionGate.current.cancel();
    setLeftPanelLoading(false); setDragAnalyzing(false); setLeftPanelResult('');
    setWordDetail(null);
    if (selectedSentenceRef.current) explainSelectedSentenceRef.current?.(selectedSentenceRef.current, true);
  }, [effectiveExplanationLocale]);

  // 이합사 시각 연동(R4b 오너 확정 2026-08-30: 연동 띠 + 각괘선 아치 — 카드 문구는 A안
  // 현행 유지): zh에서 이합사 조각(base_form 2자 ≠ 표면)을 탭하면, 같은 줄의 파트너
  // 글자에 옅은 띠(word-token--sep-linked)를 켜고 조각 상단→파트너 상단으로 각괘선
  // (수직→수평→수직, 높이 7px)을 한 번만 그린다. 표면·조판 불변 — 밴드 계약(0.58em
  // 산식)의 잉크 상단 좌표만 읽는다. 리사이즈로 낡은 아치는 다음 탭에서 다시 그려진다.
  const sepArcRef = useRef(null);
  const [sepLink, setSepLink] = useState(null); // { partnerIds: string[] }
  useEffect(() => {
    const svg = sepArcRef.current;
    if (svg) svg.innerHTML = '';
    const tok = selectedTokenRef.current;
    // 이합사 O 조각은 sep_link(VO)를 들고 온다 — 歉을 눌러도 道로 호를 긋는다(2026-09-02 오너 보고).
    const base = tok?.sep_link || tok?.base_form;
    if (materialLang !== 'Chinese' || !tok?.id || !base || base === tok.text || [...base].length !== 2) {
      setSepLink(null);
      return;
    }
    const partner = [...base].find((ch) => !tok.text.includes(ch));
    const m = typeof tok.id === 'string' ? tok.id.match(/^(?:id|failed)_(\d+)_/) : null;
    if (!partner || !m) { setSepLink(null); return; }
    const linePrefix = new RegExp(`^(?:id|failed)_${m[1]}_`);
    const partnerIds = Object.entries(tokenRefs.current)
      .filter(([tid, el]) => el && el.isConnected && tid !== tok.id && linePrefix.test(tid) && el.dataset.text === partner)
      .map(([tid]) => tid);
    setSepLink(partnerIds.length ? { partnerIds } : null);
    const anchorEl = tokenRefs.current[tok.id];
    const partnerEl = tokenRefs.current[partnerIds[0]];
    const area = readerRef.current;
    if (!svg || !anchorEl || !partnerEl || !area || !partnerIds.length) return;
    const areaRect = overlayOrigin(area); // 쪽 넘김이면 다단 상자 좌표(본문 영역은 단마다 쪼개진다)
    const inkTop = (el) => {
      const s = el.querySelector('.surface');
      if (!s) return null;
      const r = s.getBoundingClientRect();
      const textNode=[...s.childNodes].find(n=>n.nodeType===Node.TEXT_NODE) || s.querySelector('ruby')?.firstChild;
      const range=document.createRange();
      if(textNode)range.selectNodeContents(textNode);
      const ink=textNode?range.getBoundingClientRect():r;
      return { x: r.left - areaRect.left + r.width / 2, y: ink.top - areaRect.top };
    };
    const a = inkTop(anchorEl);
    const b = inkTop(partnerEl);
    if (!a || !b) return;
    const top = Math.min(a.y, b.y) - 7; // 각괘선 높이 7px(오너 확정)
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', `M ${a.x} ${a.y} L ${a.x} ${top} L ${b.x} ${top} L ${b.x} ${b.y}`);
    svg.appendChild(path);
    if (!reducedMotion()) {
      const len = path.getTotalLength();
      path.style.strokeDasharray = String(len);
      path.style.strokeDashoffset = String(len);
      path.style.transition = 'stroke-dashoffset 0.5s ease-out';
      requestAnimationFrame(() => requestAnimationFrame(() => { path.style.strokeDashoffset = '0'; }));
    }
  }, [selectedToken?.id, selectedToken?.text, selectedToken?.base_form, selectedToken?.sep_link, materialLang, layoutVersion, fontSize, charGap, lineGap, pinyinCell, fontFamily, fontStatus, readerRef, tokenRefs]);

  // 왼쪽 패널: 번역 + 맥락

  // 단어 상세 AI 설명
  const [wordDetail, setWordDetail] = useState(null); // { detail, loading }
  const isClient = typeof window !== 'undefined';
  function getDetailCached(key) { if (!isClient) return null; try { return JSON.parse(localStorage.getItem(`pdf_cache:detail:${key}`)); } catch { return null; } }
  function setDetailCached(key, val) { if (!isClient) return; try { localStorage.setItem(`pdf_cache:detail:${key}`, JSON.stringify(val)); } catch {} }

  async function fetchWordDetail(token) {
    if (!user) return; // 손님 요청 0(목업 viewer-audit §1) — 버튼도 숨기지만 경로 자체를 막아 둔다.
    const request = detailGate.current.start();
    setWordDetail({ detail: null, loading: true });
    const deadline = setTimeout(() => {
      if (detailGate.current.isCurrent(request)) {
        setWordDetail({ detail: '설명 시간이 길어지고 있어요. 다시 시도해 주세요.', loading: false });
        request.abort();
      }
    }, 45000);
    try {
      let detail;
      if (materialLang === 'Korean') {
        const sentence = ctxSentenceOf(token) ?? leftPanelText;
        const cacheKey = await viewerCacheKey('viewer_word_detail', [...cacheScope, VIEWER_EXPLANATION_VERSION], [token.text, token.base_form, sentence]);
        if (!detailGate.current.isCurrent(request)) return;
        detail = getDetailCached(cacheKey);
        if (!detail) {
          const raw = await callGemini(buildViewerWordPrompt({surface: token.text, lemma: token.base_form, sentence, locale: effectiveExplanationLocale}), request.signal);
          detail = formatViewerExplanation(parseViewerExplanation(raw, 'word'), effectiveExplanationLocale, 'word');
          if (!detailGate.current.isCurrent(request)) return;
          setDetailCached(cacheKey, detail);
        }
      } else detail = await fetchWordDetailText(token, materialLang);
      if (detailGate.current.isCurrent(request)) setWordDetail({ detail, loading: false });
    } catch {
      if (detailGate.current.isCurrent(request)) setWordDetail({ detail: '설명을 가져오지 못했어요.', loading: false });
    } finally { clearTimeout(deadline); }
  }

  // AE-R1 「더 알아보기」(VIEWER-V2-ROUNDS-001 §2.1): 이미 받은 설명(로컬 캐시)이 있으면 [자세한 설명] 대신
  // 내용을 바로 보인다 — 네트워크·AI 0. 없으면 버튼이 기존 fetchWordDetail 경로를 그대로 부른다.
  useEffect(() => {
    if (!selectedToken || !isSheetOpen || materialLang === 'Korean') return undefined;
    let alive = true;
    peekWordDetailText(selectedToken, materialLang)
      .then((detail) => { if (alive && detail) setWordDetail((current) => current ?? { detail, loading: false }); })
      .catch(() => {});
    return () => { alive = false; };
  }, [selectedToken, isSheetOpen, materialLang]);
  // AE-R1 PR③ 공유 detail_text(정본 §2.1 「이미 만든 결과(공유 detail_text)가 있으면 버튼 대신 내용」): 일괄 미리 받기는
  // detail_text를 싣지 않으므로(최대 4,000자), 「더 알아보기」 구역이 화면에 들어올 때 카드당 1회 그 열만 읽는다
  // (IntersectionObserver, 미지원이면 카드 열림 뒤 1회). 같은 단어 재열람은 메모리 캐시로 0요청, 실패는 조용히 버튼 그대로.
  // 비로그인은 사전 읽기 RLS(인증 사용자만)라 묻지 않는다. AI·/api/word-detail은 부르지 않는다(버튼이 기존 경로를 탄다).
  const learnRef = useRef(null);
  useEffect(() => {
    if (!selectedToken || !isSheetOpen || materialLang === 'Korean' || !user?.id) return undefined;
    let alive = true, asked = false, observer = null;
    const token = selectedToken;
    const ask = () => {
      if (asked) return;
      asked = true;
      observer?.disconnect();
      fetchSharedDetailText(supabase, selectedToken, materialLang)
        .then((shared) => (shared ? peekWordDetailText(token, materialLang) : null))
        // 이미 받은 설명·생성 중인 요청이 있으면 덮지 않는다(버튼 경로 우선).
        .then((detail) => { if (alive && detail) setWordDetail((current) => current?.detail || current?.loading ? current : { detail, loading: false }); })
        .catch(() => {});
    };
    const target = learnRef.current;
    if (typeof IntersectionObserver === 'undefined') ask();
    else if (target) {
      observer = new IntersectionObserver((entries) => { if (entries.some((entry) => entry.isIntersecting)) ask(); });
      observer.observe(target);
    }
    return () => { alive = false; observer?.disconnect(); };
  }, [selectedToken?.id, selectedToken?.text, selectedToken?.base_form, isSheetOpen, materialLang, user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // 오른쪽 패널: 드래그 시 단어 리스트 모드
  const [dragTokens, setDragTokens] = useState(null); // null이면 단일 클릭 모드
  const [dragAnalyzing, setDragAnalyzing] = useState(false);
  const [dragFailed, setDragFailed] = useState(false);

  // 🈁 만남 기록 R3(rfc-vocab-encounter §4.2·§4.7) — 드래그로 목록에 뜬 토큰 중 정본 어휘를
  // 저작 표기(refMain)로 남긴다. 표시(metWordSet)는 자료 진입 시점 스냅샷을 유지해 점이
  // 실시간으로 번지지 않게 한다(조용함 우선) — 다음 방문부터 반영. 대조는 언어별 정본
  // 조회(ja 위임·fr/zh/en 표제어 키 인덱스 — 4트랙 전부, §4.7)로 한다.
  useEffect(() => {
    const code = encounterLookupLang(materialLang);
    if (!code || !Array.isArray(dragTokens) || dragTokens.length === 0) return undefined;
    let alive = true;
    (async () => {
      try {
        const lookup = await loadRefVocabLookup(code);
        if (!alive || !lookup) return;
        const met = [];
        const mainByText = new Map();
        for (const t of dragTokens) {
          if (t.sep_link) continue;   // 이합사 O 조각 — 만남은 V(base_form=VO)가 한 번만 남긴다
          // ja 읽기 2차 조회 — 표면 키가 없을 때 후리가나로 표제어를 찾는다(가나 표면은 표면 자체가 읽기,
          // 토크나이저가 가나 표면의 후리가나를 비운다). 가나↔한자 표기 차이만(어휘 いぬ·본문 犬).
          const reading = code === 'ja' ? (t.furigana || (KANA_ONLY.test(t.text) ? t.text : null)) : null;
          const hit = lookup.findWord(t.base_form) || lookup.findWord(t.text, reading);
          if (hit?.main) {
            met.push(hit.main);
            if (hit.main !== t.text && hit.main !== t.base_form) mainByText.set(t.text, hit.main);
          }
        }
        if (alive) setMetMainByText(mainByText);
        // 출처 문맥(R3) — 처음 만난 표기에는 드래그한 자료 문장(첫 줄)을 남긴다.
        const ctxLine = String(leftPanelText || '').split('\n').map((l) => l.trim()).find(Boolean);
        if (met.length > 0) {
          recordVocabEncounters(code, met, undefined, ctxLine ? { text: ctxLine, source: 'viewer' } : null);
        }
      } catch {
        // 부가 기록 — 조용히 생략.
      }
    })();
    return () => { alive = false; };
  }, [dragTokens, materialLang, leftPanelText]);

  // 모바일 시트 재오픈 신호 — active 유지 상태에선 rising edge가 없어, 시트를 닫은 뒤
  // 다른 단어를 탭해도 시트가 다시 안 올라온다(#996). 탭·드래그 때마다 카운터를 올린다.
  const [leftSheetSignal, setLeftSheetSignal] = useState(0);
  const [rightSheetSignal, setRightSheetSignal] = useState(0);
  const [sentenceTabSignal, setSentenceTabSignal] = useState(0);

  // 문장 막대로 지정한 문장(열쇠 「줄:순번」 — 마침표까지 한 문장, 오너 선택 2026-10-24 KST) — 그 문장 토큰에 지정 이펙트(#1002).
  // 단어 클릭·드래그 시 해제.
  const [pickedKey, setPickedKey] = useState(null);
  // 받아쓰기 패널(목업 ① — #1077-6): 지정 문장 대상, 열림 동안 원문 가림은 패널 몫
  // 받아쓰기 — 대상 문장 하나를 상태로 든다(지정 문장 🎧 · 추천 고르기 두 경로가 같은 패널로 모임).



  // 리딩 테스트

  // 회화 연습


  // 인앱 토큰 범위 지정 — 네이티브 선택 대체(앱 전역 무선택 정책). 데스크톱 즉시 드래그,
  // 모바일 길게 누르기(300ms) 후 드래그. 확정 시 기존 분석 파이프라인에 그대로 투입하고,
  // 문법 버튼 활성 경로(selectedRangeText)도 같은 텍스트로 채운다.
  const tokenRange = useTokenRangeSelect({
    sequence: material?.processed_json?.sequence,
    dictionary: material?.processed_json?.dictionary,
    enabled: true,
    onSelect: (text) => {
      setRestoredClassSource(null);
      setPickedKey(null); // 막대 지정 이펙트와 상호 배타
      setSelectedRangeText(text);
      setSentenceTabSignal(s => s + 1); // 명시적 드래그 분석은 문장 탭, 기존 단어 정보는 보존.
      runSelectionAnalysis(text);
    },
  });

  // 드래그 선택·문장 버튼 공용 — 왼쪽 번역+맥락, 오른쪽 단어 리스트 분석

  // 듣기 따라가기 — 쪽 넘김 보기이고 원문과 분석 본문이 맞을 때만(분석 안 된 줄 0 · 낡은 분석 아님). 원문이 바뀐 자료(N5 #1–5처럼
  // 원문과 분석 본문이 다른 글)는 문장을 엉뚱한 줄에 잇게 되므로 따라가지 않는다. 이동은 기준만 옮기고(user 아님) 위치는 저장하지 않는다.
  const listenRanges = useMemo(() => listenSentenceRanges(material?.raw_text), [material?.raw_text]);
  const listenLineTokens = useMemo(() => {
    const byLine = new Map(), json = material?.processed_json;
    for (const tokenId of json?.sequence || []) {
      const token = json.dictionary?.[tokenId], line = analysisTokenLine(tokenId);
      if (!token || token.pos === '개행' || line == null) continue;
      if (!byLine.has(line)) byLine.set(line, []);
      byLine.get(line).push({ id: tokenId, text: token.text });
    }
    return byLine;
  }, [material?.processed_json]);
  const listenFollowable = pagedActive && !isStaleAnalysis && missingLineCount === 0 && sentences.length > 0;
  // 시트 · 드래그 범위 지정 · 키 차단 · 누르는 중에는 쪽을 옮기지 않는다 — pager.reveal(auto)가 거절하면 **이번 문장 이동만**
  // 건너뛴다(같은 쪽이면 pager가 true — 이동 없이 밑줄). 시트가 닫히면 다음 문장부터 다시 따라간다. 시트 단어 보이기가 늘 이긴다.
  const handleListenSentence = useCallback((index) => {
    listenIndex.current = index;
    if (index == null) { listenActive.current = false; listenFollowOff.current = false; setListenTokens(null); setListenStopped(false); return; }
    listenActive.current = true;
    if (!listenFollowable || listenFollowOff.current) { setListenTokens(null); return; }
    const ids = listenSentenceTokens(listenRanges[index], line => listenLineTokens.get(line));
    const el = ids.length ? tokenRefs.current[ids[0]] : null;
    // 다른 구간의 문장(VIEWER-SECTIONS-001) — 자동 이동이 허락될 때만(시트 · 범위 지정 · 키 차단 · 누르는 중이 아니면) 그 구간을 그리고 따라간다.
    if (!el?.isConnected && ids.length && sectionOfToken(ids[0]) != null && pager.active) {
      const g = pagedGuard.current;
      setListenTokens(null);
      if (g.sheetOpen || g.dragging || g.blocked || pager.controller?.()?.pressed) return;
      sectionTokenElement(ids[0]).then(next => {
        const p = next && pagerFor(next);
        if (p && listenIndex.current === index && !listenFollowOff.current && p.reveal(next, { auto: true })) flushSync(() => setListenTokens(new Set(ids)));
      });
      return;
    }
    const paged = el && pagerFor(el);
    if (!paged || !el.isConnected) { setListenTokens(null); return; }
    // 같은 틱에서 옮기고 밑줄을 단다 — 한 프레임 미루면 머리줄의 지금 문장과 밑줄이 그 사이 어긋나 보였다(실측 24회 중 2회).
    // 쪽 이동(scrollLeft)은 즉시라 밑줄도 flushSync로 바로 그린다 — 새 쪽에 옛 문장 밑줄이 남는 틈(실측 24회 중 1회)을 없앤다.
    if (paged.reveal(el, { auto: true })) flushSync(() => setListenTokens(new Set(ids)));
    else setListenTokens(null);
  }, [listenRanges, listenLineTokens, listenFollowable, tokenRefs, sectionOfToken, sectionTokenElement, pager.active, pager.controller]);
  // [지금 문장으로](목업 listen-resume B안) — 사람이 누른 이동이라 auto가 아니다(시트가 열려 있어도 옮긴다). 듣는 자리로 가는 것이라
  // 읽은 위치로 저장하지 않는다(user 아님). 따라가기를 다시 켜고 지금 문장에 밑줄.
  const resumeListenFollow = () => {
    listenFollowOff.current = false;
    setListenStopped(false);
    const ids = listenSentenceTokens(listenRanges[listenIndex.current], line => listenLineTokens.get(line));
    if (!ids.length) return;
    // 다른 구간이면 그 구간을 그린 뒤(VIEWER-SECTIONS-001).
    sectionTokenElement(ids[0]).then(el => {
      const paged = el && pagerFor(el);
      if (!paged) return;
      paged.reveal(el);
      flushSync(() => setListenTokens(new Set(ids)));
    });
  };

  // 어휘 커버리지 배지(#1077-2) — 서재 카드와 **같은 엔진·같은 인덱스**(materialFit ←
  // 담김 ∪ '이미 앎'). 뷰어에서만 다른 수를 보이면 두 화면이 서로를 반증한다.
  // 표본 미달(FIT_MIN_TYPES)·게스트·미분석은 무표기(0% 오표기 금지 — fitBand와 같은 결).
  const coverage = useMemo(() => {
    if (!user || !material?.processed_json) return null;
    const knownRows = [...(knownWordSet || [])].map((word_text) => ({ word_text }));
    const index = knownRows.length ? mergeKnownIntoIndex(savedWords, knownRows) : savedWords;
    const fit = materialFit(material.processed_json, index);
    return fit.total >= FIT_MIN_TYPES ? fit : null;
  }, [user, material?.processed_json, savedWords, knownWordSet]);
  // 「N개 수집 → 단어장」(AD-R2 설계 Q4) — 이 자료의 내용어 중 단어장에 담긴 수. 같은 엔진에 '이미 앎'을 합치기 전
  // 인덱스를 넣는다(담은 것만 센다). 표본 하한은 두지 않는다 — 수집은 비율이 아니라 개수라 0% 오표기 위험이 없다.
  const collectedInMaterial = useMemo(() => (user && material?.processed_json ? materialFit(material.processed_json, savedWords).known : 0), [user, material?.processed_json, savedWords]);
  // 「N개 수집」 숫자 팝 — 수가 **늘 때만** key를 올려 한 번 돈다. 기준은 저장 목록·본문이 다 불러와진 뒤에야 잡는다
  // (첫 렌더 · 불러오기 완료 0→N · 다른 자료로 이동은 팝이 아니다). 줄어들 때(되돌리기 · 해제)도 돌지 않는다.
  const collectedPrev = useRef(null);
  const [collectPopKey, setCollectPopKey] = useState(0);
  const collectReady = savedWords.complete === true && !!material?.processed_json;
  useEffect(() => {
    const prev = collectedPrev.current;
    collectedPrev.current = collectReady ? { id, count: collectedInMaterial } : null;
    if (prev && prev.id === id && collectedInMaterial > prev.count) setCollectPopKey(k => k + 1);
  }, [id, collectReady, collectedInMaterial]);
  // 「이 자료 표현 복습」(REV-SCOPE-R1A 진입점) — 범위 주소 정본으로 이 자료 범위의 복습방 주소를 만든다.
  const materialReviewHref = /^[1-9]\d{0,17}$/.test(String(material?.id ?? ''))
    ? serializeReviewScope({ lang: materialLang, level: null, source: { kind: 'material', ids: [String(material.id)] }, state: 'due' })
    : '/vocab';

  // 받아쓰기 추천용 담은 단어 집합 — 표기·기본형 합집합(엔진이 text.includes로 대조).
  const dictationSavedSet = useMemo(
    () => new Set([...(savedWords?.surfaces || []), ...(savedWords?.bases || [])]),
    [savedWords]
  );

  // 이동 전 문장 분석·목록만 비운다. 기본 뷰어의 열린 단어 카드는 별도 선택이며
  // 원래 문맥과 진행 중 상세 요청을 유지한다. 수업 host는 기존 선택 해제를 따른다.
  const clearAnalysisPanels = () => {
    setRestoredClassSource(null);
    selectionGate.current.cancel();
    setLeftPanelText('');
    setLeftPanelResult('');
    setLeftPanelLoading(false);
    setDragTokens(null);
    setDragAnalyzing(false);
    if (!preserveOpenWord) {
      detailGate.current.cancel();
      setSelectedToken(null);
      setIsSheetOpen(false);
      setInspectChar(null);
      setWordDetail(null);
    }
  };

  // 이동 = 그 문장의 막대(¦)를 대신 눌러주는 것 — 지정·분석·스크롤이 한 동작.
  // 단, 집중 모드에서는 '순수 이동'(오너 지시 2026-08-20): 문장을 따라 읽는 중이라
  // 번역·맥락 시트가 매번 올라오는 게 방해고, 안 볼 번역에 Gemini 호출을 쓰는 낭비다.
  // 분석 없이 지정·스크롤만 하고 문장 패널은 비운다. 열린 단어는 유지한다.
  // 분석이 필요하면 막대(¦)를 누른다 —
  // 그 경로는 본래처럼 전체 분석이다.
  const moveSentence = (dir) => {
    if (pickedKey === null) return;
    const target = adjacentSentence(sentences, pickedKey, dir);
    if (!target) return;
    tokenRange.clearRange();
    setPickedKey(target.key);
    setSelectedRangeText(target.text);
    if (focusMode) clearAnalysisPanels();
    else runSelectionAnalysis(target.text);
    const el = tokenRefs.current[target.firstTokenId];
    // 쪽 넘김 보기: 다음 문장이 다른 쪽이면 그 쪽으로 넘긴다(설계 §4) — 세로 스크롤은 없다. 다른 구간이면 그 구간을 그린 뒤(VIEWER-SECTIONS-001).
    if (!el?.isConnected && pager.active && sectionOfToken(target.firstTokenId) != null) {
      sectionTokenElement(target.firstTokenId).then(next => { const p = next && pagerFor(next); if (p) p.reveal(next, { user: true }); });
      return;
    }
    const paged = el && pagerFor(el);
    if (paged) { requestAnimationFrame(() => { if (el.isConnected) paged.reveal(el, { user: true }); }); return; }
    if (el) {
      requestAnimationFrame(()=>{
        if(!el.isConnected)return;
        const bounds=readerVisibleBounds(readerRef.current),rect=el.getBoundingClientRect();
        const top=bounds.top+Math.max(0,(bounds.bottom-bounds.top-rect.height)/3);
        window.scrollBy({top:rect.top-top,behavior:reducedMotion()?'instant':'smooth'});
      });
    }
  };

  // 자동 진행(v2-I R1b) — 지정 문장에 체류하다 다음으로. 발동 조건이 곧 정지 조건이다:
  // 설정 켬 + 집중 모드 + 문장 지정. 빈 공간 탭으로 지정이 풀리면 셋 중 하나가 깨져
  // 진행도 함께 끝난다(설계 §5 — 별도 ▶/■ 버튼이 필요 없는 이유).
  // 목표 속도 자동 제안(R2) — I-a가 남긴 완독 측정에서 내 최근 속도를 읽어 +10%로 잡는다.
  // 페이서를 켠 사람에게만 조회한다: 안 쓰는 사람에게 쿼리를 태울 이유가 없다.
  const { data: paceHistoryRows } = useQuery({
    queryKey: ['reading-speed', user?.id, materialLang],
    queryFn: () => fetchReadingSpeedRows(user.id, materialLang),
    enabled: !!user && autoPace,
    staleTime: 1000 * 300,
  });
  const myCpm = recentCpm(paceHistoryRows || []);
  const suggestedCpm = suggestTargetCpm(paceHistoryRows || []);

  const pickedSentence = sentences.find((s2) => s2.key === pickedKey) || null;
  const paceAvgChars = useMemo(() => (
    sentences.length
      ? sentences.reduce((n, s2) => n + countReadableChars(s2.text), 0) / sentences.length
      : null
  ), [sentences]);
  // 바탕값: 직접 고른 값이 언제나 이긴다. 안 골랐으면 내 이력에서 제안하고, 이력도
  // 모자라면 언어별 보수적 기본값으로 떨어진다(설계 §4).
  const paceBaseCpm = paceCpm || suggestedCpm || defaultTargetCpm(materialLang);
  // 여기에 훈련 사다리(1.05^step)를 곱한 것이 실제 목표다(설계 §9). 바탕과 사다리를
  // 분리해 두어야 "실력이 올라서"인지 "훈련을 밀어서"인지 구분된다.
  const paceTargetCpm = ladderTargetCpm(paceBaseCpm, paceStep) || paceBaseCpm;
  const [background,setBackground]=useState(false);
  useEffect(()=>{const update=()=>setBackground(document.hidden);document.addEventListener('visibilitychange',update);update();return ()=>document.removeEventListener('visibilitychange',update);},[]);
  const modalBlocked=classPresenting||!!activeModal||!!reanalyzePanel||!!quizState||!!completionModal;
  const selectionToReveal = tokenRange.range
    ? material?.processed_json?.sequence?.[tokenRange.range.start]
    : isSheetOpen ? selectedToken?.id : undefined;
  useSelectedTokenVisibility(readerRef, tokenRefs, selectionToReveal, inspectorOpen && (!classStudyActive||!!classBoardLayout) && !modalBlocked && !tokenRange.dragging, material?.processed_json, readerEl);
  const closeReadingSettings = () => {
    // Once the inspector returns, the selected source owns the visible position.
    // A still-live Aa anchor must not scroll it back underneath the panel.
    if (selectionToReveal && inspectorOpen) cancelReadingPosition();
    setSettingsOpen(false);
  };
  useEffect(()=>{if(!autoPaceOn||!focusMode||pickedKey===null)setPaceRunning(false);},[autoPaceOn,focusMode,pickedKey]);
  useEffect(()=>{
    const stopOnScroll=e=>{if(tokenRange.dragging||e.target?.closest?.('.reader-modal,.viewer-inspector'))return;setPaceRunning(false);};
    window.addEventListener('wheel',stopOnScroll,{passive:true});window.addEventListener('touchmove',stopOnScroll,{passive:true});
    return ()=>{window.removeEventListener('wheel',stopOnScroll);window.removeEventListener('touchmove',stopOnScroll);};
  },[tokenRange.dragging]);
  const startPacer=()=>{
    const bounds=readerVisibleBounds(readerRef.current);
    const visible=sentences.find(sentence=>{const r=tokenRefs.current[sentence.firstTokenId]?.getBoundingClientRect();return r&&r.bottom>bounds.top&&r.top<bounds.bottom;});
    const target=pickedSentence||visible||sentences[0];if(!target)return;
    // 자동 진행이 켠 문장 집중은 자동 진행이 끝나면 끈다 — 저장된 채 남아 단어를 눌러도 카드가 안 열렸다(뷰어 점검 2026-10-23).
    if(!focusMode)pacerFocusRef.current=true;
    setFocusMode(true);setPickedKey(target.key);setPaceRunning(true);
  };
  const pacerFocusRef=useRef(false);
  useEffect(()=>{if(!paceRunning&&pacerFocusRef.current){pacerFocusRef.current=false;setFocusMode(false);}},[paceRunning,setFocusMode]);
  const paceArmed = paceRunning && autoPaceOn && focusMode && pickedSentence !== null;
  const paceDwell = paceArmed
    ? dwellMs({ chars: countReadableChars(pickedSentence.text), targetCpm: paceTargetCpm })
    : null;
  // 카드·시트 열림 = 찾아보는 중 — 진행도 측정도 함께 멈춘다(I-a와 같은 신호).
  const paceHeld = inspectorOpen || isSheetOpen || modalBlocked || tokenRange.dragging || background;
  // 자동 진행 버튼 한 벌(AD-R2 설계 Q3 A — 바닥 한 자리). 지정 문장이 있으면 문장 이동 막대 안 아이콘(44px),
  // 없으면 바닥에 뜬 「▶ 자동 진행」. 같은 이름·동작을 다른 옷으로 입는다 — 접근 이름 3종은 툴바 시절 그대로다
  // (readingPacer 계약·viewer-reading-controls e2e가 이 이름으로 누른다). 시트·창이 열리면 둘 다 없다(정본 §5).
  const paceFocusRef = useRef(false);
  const paceToggle = (className, withLabel = false) => {
    const name = vt(paceRunning ? (paceHeld ? '자동 진행 대기 · 중지' : '자동 진행 중지') : '자동 진행 시작');
    return <button type="button" className={className} aria-label={name} title={name} aria-pressed={paceRunning} data-icon-action={withLabel ? undefined : ''}
      onClick={e => {
        if (paceRunning) { setPaceRunning(false); return; }
        // 단독 버튼은 시작과 함께 사라진다(막대가 대신 뜬다) — 누른 손의 포커스를 막대 안 ■로 넘긴다.
        paceFocusRef.current = withLabel && e.currentTarget === document.activeElement;
        startPacer();
      }}><ActionIcon name={paceRunning ? 'stop' : 'play'}/>{withLabel&&<span>{vt('자동 진행')}</span>}</button>;
  };
  // 문장 이동 막대가 뜨는 조건(#1356): 지정 문장 + 기본 뷰어(수업 모드는 자기 도크 — 막대 없음) + 보조 패널이 바닥에 없음
  // (패널에 내용이 있으면 막대 대신 시트가 뜬다). 패널은 닫아도 내용이 남으면 접힌 채 바닥에 머문다(sheetPresent).
  const [sheetPresent, setSheetPresent] = useState(false);
  const moveBarShown = pickedSentence !== null && !classStudyActive && !sheetPresent;
  // 접힌 시트(내용이 화면을 덮지 않음)에서도 자동 진행에 닿아야 한다(main은 툴바 ▶가 늘 있었다): 1120 미만은 남은 머리줄 안
  // ▶(collapsedActions)가, 1120 이상은 접힌 시트가 통째로 숨으므로 단독 버튼(--wide, CSS가 그 폭에서만 보인다)이 맡는다.
  const sheetStripShown = sheetPresent && !inspectorOpen && !classStudyActive;
  const paceFloatShown = autoPaceOn && sentences.length > 0 && !moveBarShown && !inspectorOpen && !isSheetOpen && !modalBlocked;

  useReadingPacer({
    enabled: paceArmed,
    dwell: paceDwell,
    paused: paceHeld,
    cursor: pickedKey,
    onAdvance: () => {
      // 마지막 문장이면 자동 종료 — 넘길 곳이 없으면 paced 표식도 남기지 않는다.
      if (!adjacentSentence(sentences, pickedKey, 1)) { setPaceRunning(false); return; }
      pacedRef.current = true;
      moveSentence(1);
    },
  });

  // 이해도 가드(v2-I R1b R3) — 사다리는 **읽기가 끝날 때가 아니라 이해도 증거가 올 때**
  // 움직인다. 완독 순간에는 이번 회차를 이해했는지 알 길이 없어서, 그때 올리면 가드가
  // 사후 통보가 된다. 페이서로 읽은 회차에만 적용한다: 자기 힘으로 읽은 회차의 이해도는
  // 훈련 강도와 무관하다.
  const handleReadingTestGraded = ({ score, total }) => {
    if (!pacedRef.current) return;
    const { step, verdict } = nextLadderStep(paceStep, comprehensionRatio({ score, total }));
    if (step !== paceStep) setPaceStep(step);
    if (verdict === 'up') toast(`이해도 확인 — 자동 진행을 ${ladderLabel(step)}로 올렸어요`, 'success');
    else if (verdict === 'down') toast('이해가 조금 떨어졌어요 — 자동 진행을 한 칸 낮췄어요', 'info');
  };

  // ▲▼ 한 벌 — 데스크톱 플로팅 필과 모바일 하단 바가 같은 버튼을 다른 옷(className)으로
  // 입는다. 모바일에서 필이 시트(z 95)에 덮여 못 쓰는 문제의 재배치(오너 보고 2026-08-20):
  // 바(z 100)는 시트보다 항상 위·항상 노출이라 겹침이 구조적으로 불가능하다.
  const sentenceNavBtn = (dir, className) => (
    <button
      className={className}
      aria-label={dir < 0 ? vt('위 문장') : vt('아래 문장')}
      title={dir < 0 ? vt('위 문장 · Alt+↑') : vt('아래 문장 · Alt+↓')}
      aria-keyshortcuts={dir < 0 ? 'Alt+ArrowUp' : 'Alt+ArrowDown'}
      disabled={!adjacentSentence(sentences, pickedKey, dir)}
      onClick={() => moveSentence(dir)}
      data-icon-action
    ><ActionIcon name={dir<0?'up':'down'}/></button>
  );

  // 집중 모드 — 본문 창의 '빈 공간'(글자·컨트롤 밖) 탭 = 지정 해제(오너 확정 2026-08-20:
  // "글자 외 다른 부분 클릭 시 해제 — 전문을 살필 수 있게"). 범위 지정도 같은 조망
  // 이펙트라 함께 풀고, 패널도 비운다(해제된 선택의 분석이 낡은 채 남는 불일치 차단 —
  // 순수 이동과 동일 원칙). 토큰·막대(¦)·▲▼필·그립·버튼류는 저마다의 동작이므로 해제
  // 대상이 아니다: ¦·그립은 stopPropagation, 드래그 합성 클릭은 캡처 차단으로 여기
  // 안 오고, 나머지는 closest 가드로 거른다.
  const handleReaderBlankClick = (e) => {
    if (!focusMode) return;
    if (e.target.closest('.word-token, .line-pick, .sentence-nav, .range-grip, button, a')) return;
    if (pickedKey === null && !tokenRange.range) return;
    releasePickedSentence();
  };
  useEffect(() => { setSentenceReserve(pagedActive && pickedKey !== null); }, [pagedActive, pickedKey]);
  // 바닥 막대(접힌 시트 · 문장 이동 막대)가 뜨거나 키가 바뀌면 그 위 끝까지를 비운다 — 처음 값(64)과 다르면 쪽 높이를 다시 맞춘다.
  useEffect(() => {
    if (!sentenceReserve || !pagesEl) return;
    const bar = pagesEl.closest('.viewer-layout')?.querySelector('.viewer-inspector.is-collapsed, .sentence-move-bar');
    if (!bar || getComputedStyle(bar).position !== 'fixed') return;
    const view = window.visualViewport, bottom = (view?.height || window.innerHeight) + (view?.offsetTop || 0);
    const space = Math.ceil(bottom - bar.getBoundingClientRect().top) + 4;
    if (space > 0 && Math.abs(space - sentenceBarSpace.current) >= 1) { sentenceBarSpace.current = space; pager.controller()?.schedule(); }
  });
  // 지정 해제 한 벌 — 빈 공간 탭과 문장 이동 막대의 ×가 같은 해제를 쓴다.
  const releasePickedSentence = () => {
    tokenRange.clearRange();
    setPickedKey(null);
    setSelectedRangeText('');
    clearAnalysisPanels();
  };

  const runSelectionAnalysis = async (sel) => {
    return runSelectedSentence(sel);
  };
  const runSelectedSentence = async (sel, explanationOnly = false) => {
    const request = selectionGate.current.start();
    const current = () => selectionGate.current.isCurrent(request);
    const deadline = setTimeout(() => {
      if (current()) {
        setLeftPanelResult('분석 시간이 길어지고 있어요. 문장을 다시 선택해 주세요.');
        setLeftPanelLoading(false); setDragAnalyzing(false); request.abort();
      }
    }, 45000);
    if (!preserveOpenWord) detailGate.current.cancel();
    setSenseReviewIds(null); // 새 문장 번역이 [문장] 탭 자리를 받는다(AD-R4 목록은 [보기]로 다시 연다)
    setBoundaryPendingOpen(false); // AD-R3 적용 못 한 경계 목록도 같은 자리라 닫는다
    if (!explanationOnly) {
      setLeftSheetSignal(s => s + 1);
      if (!preserveOpenWord) setRightSheetSignal(s => s + 1);
    }
    try {
      // 왼쪽: 번역+맥락
      setLeftPanelText(sel);
      setLeftPanelLoading(true);
      setLeftPanelResult('');

      // 오른쪽: 드래그 선택 문장의 단어 추출
      if (!explanationOnly) {
        setDragAnalyzing(true);
        setDragFailed(false);
        setDragTokens([]);
        if (!preserveOpenWord) {
          setSelectedToken(null);
          setIsSheetOpen(false);
        }
      }

      // 번역 = 단일 키(AE-R2 PR ② — sentenceTranslation.js). 교재 뜻(v2-AB R0)을 **캐시·AI보다 먼저** 본다 — 정확
      // 일치만, 적중하면 번역 요청 0(비로그인 학생도 교재 뜻은 본다). 그다음 viewer_tx 키의 쿼리 하나: 선처리가
      // 끝났으면 즉시 읽고, 진행 중이면 그 요청에 합류하고, 없으면 지금 시작한다(같은 문장·같은 설정 = 요청 1회).
      // 쿼리는 signal을 쓰지 않아 다른 단어로 가도 끝까지 받아 저장한다 — 패널에는 이 요청이 현재일 때만 반영.
      const bookMeaning = sentenceBookMeaningOf(sel);
      const cacheKey = bookMeaning ? null : await sentenceTranslationKey(cacheScope, sel).catch(() => null);
      if (!current()) return;
      if (bookMeaning) {
        setLeftPanelResult(bookMeaning);
        setLeftPanelLoading(false);
      }
      // 게스트(AE-R2 PR ③ · Q4): AI는 로그인 사용자만 — 캐시·교재 맵이 없으면 요청하지 않고 번역 칸에 로그인 안내를 둔다
      // (예전: /api/gemini 401 → 「설명을 가져오지 못했어요」).
      const translationArgs = { ...sentenceTxArgs(sel), purpose: 'viewer-sentence', onAi: (event) => sentenceTxStats.ai(event),
        ...(user ? {} : { beforeAi: () => false }) };
      const fromCard = cardSentenceOpen.current?.sentence === sel ? cardSentenceOpen.current : null;
      cardSentenceOpen.current = null;
      // 병렬 실행
      await Promise.allSettled([
        // 번역+맥락 (교재 뜻이 없을 때만)
        bookMeaning ? Promise.resolve() : (cacheKey
          ? queryClient.fetchQuery(sentenceTranslationQuery({ cacheKey, ...translationArgs }))
          : fetchSentenceTranslation({ cacheKey: null, ...translationArgs })
        ).then(({ text }) => {
          if (fromCard) sentenceTxStats.ready({ ms: Date.now() - fromCard.at });
          if (!current()) return;
          setLeftPanelResult(text);
          setLeftPanelLoading(false);
        }).catch((error) => {
          if (!current()) return;
          // 실패는 「번역」 칸에 그대로 말하고 같은 칸에서 다시 시도한다(copy-standard §2 — 예전 「설명을 …」 · 다시 선택 안내).
          setLeftPanelResult(!user && error?.message === 'SENTENCE_TX_SKIPPED' ? SENTENCE_TX_LOGIN_REQUIRED : SENTENCE_TX_FAILED);
          setLeftPanelLoading(false);
        }),

        // 단어 분석 — 문장 단위 캐시(좌측 번역과 대칭). 적중하면 서버 요청 자체가 사라져
        // 문맥 판별·뜻 조회가 함께 절감된다(§C4).
        explanationOnly ? Promise.resolve() : (async () => {
          const anKey = await viewerCacheKey('viewer_an', cacheScope, sel).catch(() => null);
          if (!current()) return;
          const anCached = isClient && anKey ? readAnalysisCache(localStorage, anKey) : null;
          if (anCached) { setDragTokens(anCached); setDragAnalyzing(false); return; }
          // 손님: 재분석(/api/analyze)은 로그인 전용이라 401 → 빨간 오류로 끝났다(뷰어 점검 2026-10-23). 자료 토큰(문장 탭의
          // 단어별 뜻과 같은 원천)으로 목록을 만든다 — 요청 0.
          if (!user) {
            const json = material?.processed_json;
            const ids = sentencePanelTokenIds({ text: sel, rawLines: material?.raw_text?.split('\n') || [], lineTokens: lineTokensByIndex,
              sequence: json?.sequence, dictionary: json?.dictionary, range: tokenRange.range });
            setDragTokens(collectDragTokens(ids.map((tid) => json?.dictionary?.[tid])));
            setDragAnalyzing(false);
            return;
          }
          let authHeader = {};
          try {
            const { data: { session } } = await supabase.auth.getSession();
            if (session?.access_token) authHeader = { Authorization: `Bearer ${session.access_token}` };
          } catch {}
          const lines = materialLang === 'Korean' ? sel.split('\n') : sel.split('\n').map(l => l.trim()).filter(Boolean);
          if (!current()) return;
          const res = await fetch(materialLang === 'Korean' ? '/api/analyze/korean' : '/api/analyze', {
            signal: request.signal,
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...authHeader },
            body: JSON.stringify({ lines, language: materialLang, explanationLocale: effectiveExplanationLocale }),
          });
          if (!res.ok) throw new Error('ANALYSIS_FAILED');
          const data = await res.json();
          if (!current()) return;
          const tokens = collectDragTokens((data.results || []).flatMap((r) => (r.sequence || []).map((tid) => r.dictionary[tid])));
          setDragTokens(tokens);
          if (isClient && anKey) writeAnalysisCache(localStorage, anKey, tokens);
          setDragAnalyzing(false);
        })().catch(() => {
          // 실패는 「단어」 탭 빈 목록 자리에서 말한다 — 번역 실패와 겹쳐 오류 두 개가 한꺼번에 뜨지 않게(뷰어 점검 2026-10-23).
          if (current()) { setDragTokens([]); setDragFailed(true); }
        }).finally(() => { if (current()) setDragAnalyzing(false); }),
      ]);
    } finally { clearTimeout(deadline); }
  };
  explainSelectedSentenceRef.current = runSelectedSentence;

  // ── 문장 탭 선처리(AE-R2 PR ② · 정본 §4) — 카드가 열린 채 같은 줄에 0.3초 머물면 그 줄 번역을 같은 키로 미리
  // 받는다. 패널·탭·학습 기록·재분석은 건드리지 않는다(학습 이벤트 0). 교재 맵·viewer_tx 적중이면 요청 0.
  // 수업 모드(현행 경로 유지)·게스트(AI는 로그인 사용자만)·무id 리스트 단어(드래그가 이미 번역을 불렀다)는 0.
  const sentenceTxArgs = (sentence) => ({
    sentence, locale: effectiveExplanationLocale, language: materialLang,
    langName: languageInfo?.labelKo || langNameKo(materialLang), storage: (() => { try { return isClient ? window.localStorage : null; } catch { return null; } })(),
    // 문형 칸(목업 U 4판) — 문형 사전이 있는 언어면 이 문장의 사전 후보를 번역 요청 하나에 싣는다(AI 경로에서만 부른다).
    ...(supportsPatterns(materialLang) ? { patternCandidates: async () => sentencePatternCandidates(await loadSentencePatternIndex(materialLang), sentencePatternTokens(sentence)) } : {}),
  });
  // 문장 → 그 문장 토큰 { id, text } — 패턴 후보 · 원문 표시가 같은 범위를 쓴다([문장] 탭 단어 목록과 같은 규칙).
  const sentencePatternTokens = (sentence) => {
    const json = material?.processed_json;
    return sentencePanelTokenIds({ text: sentence, rawLines: material?.raw_text?.split('\n') || [], lineTokens: lineTokensByIndex,
      sequence: json?.sequence, dictionary: json?.dictionary, range: tokenRange.range, sentences })
      .map((tokenId) => ({ id: tokenId, text: json?.dictionary?.[tokenId]?.text ?? '' }));
  };
  // 교재 뜻은 원문 줄(문단) 단위로 실려 있다 — 문장이 그 줄의 일부면 줄 뜻으로 물러선다(문장 단위로 바꿔도 교재 뜻을 잃지 않게).
  const sentenceBookMeaningOf = (sentence) => {
    const translations = material?.processed_json?.metadata?.translations;
    const exact = sentenceBookMeaning({ translations, locale: effectiveExplanationLocale, sentence });
    if (exact || !translations) return exact;
    const line = sentences.find((unit) => unit.text === sentence && unit.lineText !== sentence)?.lineText;
    return line ? sentenceBookMeaning({ translations, locale: effectiveExplanationLocale, sentence: line }) : null;
  };
  const cardSentenceOpen = useRef(null); // 측정 — 카드에서 [문장] 탭을 연 순간(적중·합류·없음, 준비까지 걸린 시간)
  const lineIndexOfToken = (tok) => {
    const m = typeof tok?.id === 'string' ? /^(?:id|failed)_(\d+)_/.exec(tok.id) : null;
    return m ? Number(m[1]) : null;
  };
  const prefetchLineKey = !classStudyActive && user && isSheetOpen && lineIndexOfToken(selectedToken) !== null
    ? `${id}:${sentenceOfToken.get(selectedToken.id)?.key ?? lineIndexOfToken(selectedToken)}:${effectiveExplanationLocale}` : null;
  const prefetchCardSentence = async () => {
    const sentence = canonicalSentence(ctxSentenceOf(selectedToken));
    if (!sentence || sentenceBookMeaningOf(sentence)) return;
    const cacheKey = await sentenceTranslationKey(cacheScope, sentence).catch(() => null);
    if (!cacheKey) return;
    sentenceTxStats.prefetchStart();
    queryClient.prefetchQuery(sentenceTranslationQuery({
      cacheKey, ...sentenceTxArgs(sentence), purpose: 'viewer-sentence-prefetch', attempts: 1,
      beforeAi: () => { const ok = sentencePrefetchLimiter.take(); if (!ok) sentenceTxStats.prefetchLimited(); return ok; },
      onAi: (event) => sentenceTxStats.ai(event),
    }));
  };
  useSentencePrefetch({ lineKey: prefetchLineKey, start: prefetchCardSentence });

  // 문장 이동 막대(VIEWER-R0-BUGS-001 버그 4) — 문장이 지정됐는데 보조 패널에 보일 내용이
  // 없을 때(집중 모드 첫 탭·순수 이동 뒤·단어창을 닫은 뒤) 빈 패널(탭 머리만) 대신 뜬다.
  // 패널에 내용이 생기면 막대는 사라지고 ^/v는 패널 머리(barNav)로 옮겨 간다 — 둘은 동시에 없다.
  // 수업 모드(classStudyActive)는 도크·판이 자기 경로를 가진다 — 판 fallback에서는 막대를 띄우지 않고
  // (예전에도 접힌 패널은 보이지 않았다) Alt+↑/↓도 끈다. runSelectionAnalysis·수업 버튼은 그대로다.
  // 「번역」 = 지정된 문장의 막대(¦) 재탭과 같은 경로(runSelectionAnalysis: 교재 뜻 → 캐시 →
  // 기존 번역 요청). 새 AI 경로를 만들지 않는다. 열리는 곳은 보조 패널의 문장 탭이다.
  const translatePickedSentence = () => {
    if (!pickedSentence) return;
    tokenRange.clearRange();
    setSelectedRangeText(pickedSentence.text);
    setSentenceTabSignal(s => s + 1);
    runSelectionAnalysis(pickedSentence.text);
  };
  const moveBarRef = useRef(null);
  const moveBarFocus = useRef(null);
  const closeMoveBar = () => {
    const first = tokenFocusTarget(pickedSentence ? tokenRefs.current[pickedSentence.firstTokenId] : null);
    releasePickedSentence();
    first?.focus({ preventScroll: true }); // 막대가 사라져도 키보드 위치를 문장 머리에 남긴다
  };
  // 경계에서 누른 ^/v가 비활성되면 포커스가 body로 빠진다 — 반대 버튼으로 옮겨 이어서 누르게 한다.
  useEffect(() => {
    const bar = moveBarRef.current, last = moveBarFocus.current;
    if (!bar || !last?.disabled || !bar.contains(last)) return;
    const active = document.activeElement;
    if (active && active !== last && active !== document.body) return;
    bar.querySelector('button:not(:disabled)')?.focus();
  }, [pickedKey]);
  // 단독 「▶ 자동 진행」으로 시작하면 그 버튼은 사라지고 막대가 뜬다 — 키보드 위치를 막대 안 ■에 이어 둔다.
  useEffect(() => {
    if (!paceFocusRef.current || !paceRunning) return;
    paceFocusRef.current = false;
    moveBarRef.current?.querySelector('.sentence-move-bar__pace')?.focus({ preventScroll: true });
  }, [paceRunning, pickedKey]);
  // Alt+↑ / Alt+↓ — 문장이 지정된 동안의 키보드 이동(입력란·모달·조합 중에는 무시).
  // 막대 버튼과 같은 moveSentence라 집중 모드에서는 순수 이동이다.
  const sentenceKeyRef = useRef({});
  sentenceKeyRef.current = {
    // 수업 모드는 자기 도크·판 경로가 있다 — 이 단축키·막대는 기본 뷰어에서만(V2 §0.2 수업 경로 보존).
    active: pickedKey !== null && sentences.length > 0 && !classStudyActive,
    blocked: modalBlocked || tokenRange.dragging, // 설정·받아쓰기·읽기 확인 등은 모두 activeModal — modalBlocked에 든다
    move: moveSentence,
  };
  useEffect(() => {
    function onKeyDown(e) {
      if (!e.altKey || e.metaKey || e.ctrlKey || e.shiftKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
      const h = sentenceKeyRef.current;
      if (!h.active || h.blocked || e.defaultPrevented || e.isComposing || e.repeat) return;
      if (e.target?.closest?.('input, textarea, select, [contenteditable="true"], [role="textbox"], dialog')) return;
      e.preventDefault();
      h.move(e.key === 'ArrowUp' ? -1 : 1);
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);
  // Esc — 초점이 패널 · 막대 밖(본문 낱말 등)에 있어도 열린 것을 닫는다: 글자 카드 → 단어창 → 문장 이동 막대 순.
  // 패널 · 막대 · 창 안의 Esc는 각자 처리하고 전파를 멈춘다(뷰어 점검 2026-10-23 — 밖에서는 아무 일도 없었다).
  const escapeRef = useRef({});
  escapeRef.current = {
    blocked: modalBlocked || tokenRange.dragging,
    char: !!inspectChar, closeChar: () => setInspectChar(null),
    card: !!(selectedToken && isSheetOpen), closeCard: closeWordCard,
    bar: pickedKey !== null && !classStudyActive, closeBar: closeMoveBar,
  };
  useEffect(() => {
    function onKeyDown(e) {
      if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing) return;
      if (e.target?.closest?.('input, textarea, select, [contenteditable="true"], [role="textbox"], dialog, .viewer-inspector, .sentence-move-bar')) return;
      const h = escapeRef.current;
      if (h.blocked) return;
      if (h.char) h.closeChar();
      else if (h.card) h.closeCard();
      else if (h.bar) h.closeBar();
      else return;
      e.preventDefault();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);
  const pickedPosition = pickedSentence ? sentences.indexOf(pickedSentence) + 1 : 0;
  const sentenceMoveBar = pickedSentence ? (
    <div ref={moveBarRef} className="sentence-move-bar" role="toolbar" aria-label={vt('문장 이동')} aria-orientation="horizontal"
      onFocus={e => { moveBarFocus.current = e.target; }}
      onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeMoveBar(); } }}>
      {sentenceNavBtn(-1, 'sentence-move-bar__btn')}
      <span className="sentence-move-bar__pos" role="status">{pickedPosition} / {sentences.length}</span>
      {sentenceNavBtn(1, 'sentence-move-bar__btn')}
      {autoPaceOn&&paceToggle('sentence-move-bar__btn sentence-move-bar__pace')}
      <button type="button" className="sentence-move-bar__translate" title={vt('이 문장 번역 보기')} onClick={translatePickedSentence}>{vt('번역')}</button>
      <button type="button" className="sentence-move-bar__btn sentence-move-bar__close" aria-label={vt('문장 지정 해제')} title={vt('문장 지정 해제')} onClick={closeMoveBar} data-icon-action><ActionIcon name="close"/></button>
    </div>
  ) : null;



  // 저장 출처 문장 = 그 토큰이 든 한 문장(마침표까지). 문장 단위가 없는 줄이면 예전처럼 앞뒤 15토큰.
  function sourceSentenceOf(token) {
    return sentenceOfToken.get(token?.id)?.text || extractSourceSentence(token?.id) || (ctxSentenceOf(token) ?? leftPanelText);
  }

  function extractSourceSentence(tokenId) {
    const sequence = json.sequence;
    const dictionary = json.dictionary;
    const idx = sequence.indexOf(tokenId);
    if (idx === -1) return '';

    let start = idx;
    let end = idx;

    // 앞으로 탐색 — 개행 또는 최대 15토큰
    for (let i = idx - 1; i >= 0 && idx - i <= 15; i--) {
      if (dictionary[sequence[i]]?.pos === '개행') break;
      start = i;
    }
    // 뒤로 탐색 — 개행 또는 최대 15토큰
    for (let i = idx + 1; i < sequence.length && i - idx <= 15; i++) {
      if (dictionary[sequence[i]]?.pos === '개행') break;
      end = i;
    }

    return sequence.slice(start, end + 1)
      .map(tid => dictionary[tid]?.text || '')
      .filter(t => t)
      .join('');
  }

  // 인라인 복습: 뷰어에서 단어 보며 바로 FSRS 평가
  const inlineReview = useInlineReview({ user, fetchProfile: refreshProfileAfterActivity, toast });
  const selectedVocab = findSavedVocab(savedWords, selectedToken, materialLang);
  const selectedExclusion = findVocabularyExclusion(exclusionState.rows, {
    vocabularyId: selectedVocab?.id, language: materialLang, word: exclusionWord(selectedToken),
  });
  const selectedKnownKeys = knownWordKeys(knownState.rows, knownLangCode, selectedVocab || selectedToken, exclusionState.rows);
  const selectedKnown = selectedKnownKeys.length > 0;
  const selectedExcluded = selectedKnown || (exclusionState.isSuccess ? !!selectedExclusion : !!selectedVocab?.is_excluded);
  const selectedKnownWord = exclusionWord(selectedVocab || selectedToken);
  const knownPending = knownState.isPendingWord(knownLangCode, selectedKnownWord);
  const wordStateReady = savedWords.complete === true && !learningCapabilities.isLoading && learningStorageSupported && exclusionState.isSuccess && (!knownLangCode || knownState.isSuccess);
  // 다른 단어의 원격 저장이 진행 중이어도 현재 단어를 평가할 수 있다.
  const inlineReviewMutation = { ...inlineReview,
    isPending: pendingInlineGrades.has(`${user?.id}:${selectedVocab?.id}`),
  };

  const correctTokenMutation = useMutation({
    mutationFn: async ({ tokenId, corrections }) => {
      if (!legacyTokenEditingAllowed || !legacyTokenEditingAllowedRef.current) {
        throw new Error('한국어 분석의 뜻은 이 편집 기능으로 수정할 수 없어요.');
      }
      const currentJson = material?.processed_json;
      if (!currentJson?.dictionary?.[tokenId]) throw new Error('토큰을 찾을 수 없어요.');

      const beforeToken = currentJson.dictionary[tokenId];
      const updatedDict = {
        ...currentJson.dictionary,
        // 뜻을 교정하면 「뜻 확인 필요」 표식(meaningCheck)도 지운다(AD-R4 §6.2·§7) — 같은 PATCH 한 번.
        [tokenId]: applyTokenCorrections(beforeToken, corrections),
      };
      const updatedJson = { ...currentJson, dictionary: updatedDict };

      if (passageOf(material)) {
        const record = await correctPassageToken(supabase, material, tokenId, corrections);
        queryClient.setQueryData(['material', id], record);
      } else {
        const { error } = await supabase.from('reading_materials')
          .update({ processed_json: updatedJson }).eq('id', id);
        if (error) throw error;
        // 다시 받기 전에 다음 교정이 낡은 자료(이 교정 전)를 통째로 덮어쓰지 않게 캐시에 저장한 값을 바로 둔다
        // (AD-R4 목록은 여러 줄을 잇달아 고친다). 무효화·다시 받기는 아래 onSuccess가 그대로 한다.
        queryClient.setQueryData(['material', id], (prev) => (prev ? { ...prev, processed_json: updatedJson } : prev));
      }

      // 교정 히스토리 로그 (실패해도 수정 자체는 유지)
      if (user?.id) {
        const beforeSlim = {
          furigana: beforeToken.furigana || '',
          meaning: beforeToken.meaning || '',
          pos: beforeToken.pos || '',
        };
        const { error: logError } = await supabase.from('token_corrections').insert({
          material_id: id,
          token_id: tokenId,
          user_id: user.id,
          before_value: beforeSlim,
          after_value: corrections,
        });
        if (logError) console.warn('[correction log] failed:', logError.message);
      }
      return { tokenId, corrections };
    },
    onSuccess: ({ tokenId, corrections }, variables) => {
      // 교정된 뜻이 캐시된 분석 결과에 남아 낡지 않게 무효화(§C4 무효화 규칙)
      if (isClient) clearAnalysisCache(localStorage);
      queryClient.invalidateQueries({ queryKey: ['material', id] });
      queryClient.invalidateQueries({ queryKey: ['token-corrections', id, tokenId] });
      if (!legacyTokenEditingAllowed || !legacyTokenEditingAllowedRef.current) return;
      // BottomSheet에 표시되는 selectedToken도 업데이트
      setSelectedToken(prev => prev?.id === tokenId ? applyTokenCorrections(prev, corrections) : prev);
      // 사전 뜻 줄 교정(AE-R1 PR③)은 카드 안 「뜻을 바꿨어요 · 되돌리기」 줄이 알린다 — 토스트를 겹치지 않는다.
      if (!variables?.quiet) toast('수정을 저장했어요', 'success');
    },
    onError: (err) => toast(failureMessage('수정을 저장하지 못했어요.', err), 'error'),
  });

  // AD-R3 PR③ 묶기·나누기·되돌리기 쓰기 — boundaryEditFlow 하나(그 줄만 /api/analyze boundaries → viewer_replace_analysis
  // 원자 교체(원문 그대로) + token_corrections 이력 1행). 단어장·FSRS·평가 이력·개인 뜻·출처·사전·전역 승격 호출 0(§4.2).
  // correctTokenMutation(기대값 비교 없는 PATCH)을 쓰지 않는다 — 경계는 sequence를 바꾸므로 분석 저장과 경합하면 안 된다(§1.3).
  const analyzeBoundaryLine = async (body) => {
    let authHeader = {};
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.access_token) authHeader = { Authorization: `Bearer ${session.access_token}` };
    } catch { /* 비로그인은 소유자가 아니라 여기 오지 않는다 */ }
    // 분당 20회(429)는 자료 분석과 같이 Retry-After만큼 기다려 다시 보낸다(analyzeText.fetchWithRateLimitRetry — 이때 받는다).
    const { fetchWithRateLimitRetry } = await import('../lib/analyzeText');
    const res = await fetchWithRateLimitRetry('/api/analyze', { method: 'POST', headers: { 'Content-Type': 'application/json', ...authHeader }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => null);
    if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
    return data;
  };
  const boundaryMutation = useMutation({
    mutationFn: async ({ request, undo }) => {
      if (!legacyTokenEditingAllowedRef.current && !koreanSplitAllowedRef.current) throw new BoundaryEditError('korean');
      const { commitBoundaryEdit, undoBoundaryEdit } = await BOUNDARY_FLOW.preload();
      const current = queryClient.getQueryData(['material', id]) || material;
      const deps = { client: supabase, analyze: analyzeBoundaryLine, userId: user?.id };
      if (undo) return { ...(await undoBoundaryEdit(current, undo, deps)), kind: 'undo' };
      return commitBoundaryEdit(current, request, deps);
    },
    onSuccess: (out) => {
      if (!out) return;
      queryClient.setQueryData(['material', id], out.material);
      if (isClient) clearAnalysisCache(localStorage); // 드래그 단어 목록 캐시가 옛 분할을 돌려주지 않게(§1.4)
      queryClient.invalidateQueries({ queryKey: ['material', id] });
      tokenRange.clearRange();
      setBoundaryPanel(null);
      const token = out.material?.processed_json?.dictionary?.[out.selectId];
      if (token) {
        // 본문 토큰을 누른 것과 같은 카드(handleTokenClick) — 옛 분할의 드래그 단어 목록은 닫는다(묶은 뒤 카드 목업: 하단 고정).
        detailGate.current.cancel();
        selectionGate.current.cancel();
        setLeftPanelLoading(false);
        setDragAnalyzing(false);
        setDragTokens(null);
        resetWordPanelScroll();
        setSelectedToken({ ...token, id: out.selectId });
        setIsSheetOpen(true);
        setWordDetail(null);
        setInspectChar(null);
        setIsEditingToken(false);
        setRightSheetSignal(s => s + 1);
      }
      setBoundaryUndo(out.kind === 'undo' ? null : { tokenId: out.selectId, kind: out.kind, undo: out.undo });
    },
    onError: (err) => {
      const text = err?.code === '40001' ? vt('다른 창에서 자료가 바뀌었어요. 다시 열어 확인해 주세요.')
        : err instanceof BoundaryEditError && err.reason !== 'analysis_mismatch' ? vt(...boundaryReasonMessage(err.reason))
          : vt('단어 경계를 적용하지 못했어요. 잠시 뒤 다시 해 주세요.');
      toast(text, 'error');
    },
  });
  // AD-R4 PR④ 경계 후보 [아니요] — 그 꼴을 이 자료에서 접는다(metadata.viewerBoundaryDismissed). 묶기·나누기와 같은 원자 RPC 하나,
  // 토큰·기록·단어장·FSRS·사전 쓰기 0. 재분석은 원래 metadata를 이어 쓰므로 접은 꼴은 재분석 뒤에도 접힌 채다.
  const boundaryDismissMutation = useMutation({
    mutationFn: async (form) => {
      if (!legacyTokenEditingAllowedRef.current) throw new BoundaryEditError('korean');
      const { dismissBoundarySuggestion } = await BOUNDARY_FLOW.preload();
      const current = queryClient.getQueryData(['material', id]) || material;
      return dismissBoundarySuggestion(current, form, { client: supabase });
    },
    onSuccess: (out) => {
      if (!out?.material) return;
      queryClient.setQueryData(['material', id], out.material);
      queryClient.invalidateQueries({ queryKey: ['material', id] });
    },
    onError: (err) => toast(err?.code === '40001' ? vt('다른 창에서 자료가 바뀌었어요. 다시 열어 확인해 주세요.') : vt('저장하지 못했어요. 잠시 뒤 다시 해 주세요.'), 'error'),
  });
  // 다른 단어를 열거나 시트를 닫으면 ⋯ 패널·되돌리기 줄을 닫는다(드래그 확인 줄은 드래그 범위가 정한다).
  useEffect(() => {
    setBoundaryPanel(panel => (panel?.kind === 'drag' || (panel && panel.tokenId === selectedToken?.id && isSheetOpen) ? panel : null));
    setBoundaryUndo(undo => (undo && undo.tokenId === selectedToken?.id && isSheetOpen ? undo : null));
  }, [selectedToken?.id, isSheetOpen]);




  // 교정을 내 단어장 카드에도(저장한 단어일 때만). 공유 사전과 무관한 개인 데이터 — 뜻·발음·품사 칸만.
  const syncSavedVocab = async (token, corrections) => {
    const vocab = findSavedVocab(savedWords, token, materialLang);
    if (!vocab?.id) return false;
    const patch = {
      ...(corrections.meaning ? { meaning: corrections.meaning } : {}),
      ...(corrections.furigana ? { furigana: corrections.furigana } : {}),
      ...(corrections.pos ? { pos: corrections.pos } : {}),
    };
    if (Object.keys(patch).length === 0) return false;
    const { error } = await supabase.from('user_vocabulary').update(patch).eq('id', vocab.id);
    if (error) throw error;
    // 그 카드만 새로 받아 색인에 붙인다(SNAPSHOT-CARDS-001 — 전체 snapshot을 다시 받지 않는다. 실패하면 전처럼 전체).
    void refreshVocabWordsCards(queryClient, user?.id, [vocab.id]);
    return true;
  };

  // 소유자 교정의 「내 단어장에도 반영」(오너 결정 ⓒ) — 공유 사전 요청 없이 내 카드만.
  const applyCorrectionToVocab = async (token, corrections) => {
    if (!legacyTokenEditingAllowed || !legacyTokenEditingAllowedRef.current) return;
    try {
      const synced = await syncSavedVocab(token, corrections);
      toast(synced ? '단어장에도 반영했어요!' : '단어장에 없는 단어예요 — 이 자료에만 반영했어요.', synced ? 'success' : 'info');
    } catch {
      toast('단어장에는 반영하지 못했어요. 이 자료에는 반영됐어요.', 'warning');
    }
  };

  // 교정 전역 적용(링큐식, 관리자 전용 — 오너 결정 ⓒ) — 공유 사전 승격(user_verified) + 내 단어장 동기.
  // 실패해도 이 자료의 교정(correctTokenMutation)은 이미 반영돼 있다(부분 성공 허용).
  const promoteCorrection = async (token, corrections) => {
    if (!isAdmin || !legacyTokenEditingAllowed || !legacyTokenEditingAllowedRef.current) return;
    try {
      let authHeader = {};
      const { data: { session } } = await supabase.auth.getSession();
      if (!legacyTokenEditingAllowed || !legacyTokenEditingAllowedRef.current) return;
      if (session?.access_token) authHeader = { Authorization: `Bearer ${session.access_token}` };
      const res = await fetch('/api/dict-correct', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeader },
        body: JSON.stringify({
          // 서버는 관리자·이 자료에 있는 단어인지 확인한 뒤에만 승격한다.
          material_id: id,
          base_form: token.sep_link || token.base_form || token.text,
          language: materialLang,
          corrections,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      if (!legacyTokenEditingAllowed || !legacyTokenEditingAllowedRef.current) return;
      await syncSavedVocab(token, corrections).catch(() => false); // 사전 승격은 이미 성공 — 카드 동기 실패로 뒤집지 않는다(기존 동작)
      if (isClient) clearAnalysisCache(localStorage); // 승격된 뜻 반영(§C4)
      toast('사전과 단어장에도 반영했어요!', 'success');
    } catch {
      toast('전체에는 적용하지 못했어요. 이 자료에는 반영됐어요.', 'warning');
    }
  };

  // 문법 표시(v2-G R1) — 정본 문형 인덱스는 토글이 켜질 때만 지연 로드(중국어 304KB·
  // 일본어 852문형). 기본 꺼짐인 기능 때문에 모든 독자가 그 값을 치를 이유가 없다.
  // 자료 언어가 바뀌면 인덱스도 갈아야 한다 — 안 갈면 중국어 커널로 일본어를 훑는다.
  const [patternIndex, setPatternIndex] = useState(null);
  const [patternIndexLang, setPatternIndexLang] = useState(null);
  useEffect(() => {
    if (!showPatterns || !supportsPatterns(materialLang) || patternIndexLang === materialLang) return undefined;
    let alive = true;
    loadPatternIndex(materialLang).then((ix) => {
      if (!alive) return;
      setPatternIndex(ix);
      setPatternIndexLang(materialLang);
    }).catch(() => {});
    return () => { alive = false; };
  }, [showPatterns, materialLang, patternIndexLang]);

  // 표지 스캔 — 본문이 바뀌거나 인덱스가 오면 한 번. 토큰 수 × 최대 4의 O(n)이라
  // 자료당 한 번 계산해 두면 렌더는 Map 조회뿐이다(설계 §5 성능 대응).
  const patternScan = useMemo(() => {
    const json = material?.processed_json;
    // 언어가 바뀐 직후 한 프레임 동안 옛 인덱스가 남는다 — 그때 스캔하면 남의 언어
    // 커널로 훑은 밑줄이 잠깐 깜빡인다.
    if (!showPatterns || !patternIndex || patternIndexLang !== materialLang || !json?.sequence) return null;
    const tokens = json.sequence.map((id) => ({ id, text: json.dictionary?.[id]?.text || '' }));
    return scanTokens(tokens, patternIndex);
  }, [showPatterns, patternIndex, patternIndexLang, materialLang, material?.processed_json]);

  // 덩어리의 정본 문형 항목(JA-UNITS-001) — 문법 줄 · 문형 덩어리 뜻 · 담기 열쇠. 덩어리 카드를 처음 열 때만 받는다(문법 표시 토글과 별개).
  const [chunkPatternIndex, setChunkPatternIndex] = useState(null);
  const [chunkIndexState, setChunkIndexState] = useState('idle');
  const chunkIndexStarted = useRef(false);
  const chunkRef = selectedToken?.__chunk?.ref || null;
  useEffect(() => {
    if (!chunkRef || chunkIndexStarted.current) return;
    chunkIndexStarted.current = true; // 인덱스는 언어 단위 캐시라 한 번만 받는다
    setChunkIndexState('loading');
    loadPatternIndex('Japanese', { allKernels: true })
      .then((ix) => { setChunkPatternIndex(ix); setChunkIndexState('ready'); })
      .catch(() => setChunkIndexState('failed'));
  }, [chunkRef]);
  const chunkEntry = chunkPatternEntry(chunkPatternIndex, chunkRef);

  // '복습할 것' 필터(v2-G R2) — 이미 쌓이고 있는 grammar_review 큐를 읽기만 한다.
  // 좁힐 때만 조회한다: 전체로 보는 사람에게 쿼리를 태울 이유가 없다(goal-known 결).
  const patternOn = showPatterns && supportsPatterns(materialLang);
  const patternDueOn = patternOn && patternFilter === 'due';
  const { data: dueRows, isPending: duePending } = useQuery({
    queryKey: ['pattern-due', user?.id, materialLang],
    queryFn: () => fetchDuePatternRows(user.id, materialLang),
    enabled: !!user && patternDueOn,
    staleTime: 1000 * 60,
  });
  // 조회에서 한 번 자르지만 순수 함수가 다시 자른다 — 뷰어는 오래 열려 있고,
  // 그 사이 예정 시각이 지난 행이 조용히 남으면 필터가 거짓말을 한다.
  const dueSlugs = useMemo(() => (patternDueOn ? dueChapterSet(dueRows || []) : null), [patternDueOn, dueRows]);

  // '약한 것'(v2-A 결합점) — 약점 정본은 v2-A가 갖고 여기서는 챕터 집합만 받아 쓴다.
  // 조회도 v2-A의 것을 그대로 재사용한다(주간 리포트 한 줄과 같은 재료 — 중복 신설 0).
  const patternWeakOn = patternOn && patternFilter === 'weak';
  const { data: weakRows, isPending: weakPending } = useQuery({
    queryKey: ['pattern-weak', user?.id],
    queryFn: () => fetchWeaknessRows(user.id),
    enabled: !!user && patternWeakOn,
    staleTime: 1000 * 60,
  });
  const weakSlugs = useMemo(
    () => (patternWeakOn ? weakChapterSet(weakRows || []) : null),
    [patternWeakOn, weakRows],
  );

  // 인덱스가 아니라 산출을 거른다 — 인덱스는 자료 사이에서 공유·캐시되는 물건이다.
  const visibleScan = useMemo(
    () => filterScan(patternScan, { mode: patternFilter, dueSlugs, weakSlugs }),
    [patternScan, patternFilter, dueSlugs, weakSlugs],
  );
  // [문장] 탭 패턴 카드(목업 U 4판 · 오너 10-24) — 문법 표시 토글과 별개로, 탭에 문장이 있을 때 전체 커널 인덱스를 받는다.
  // 패턴 사전의 뜻 · 주의가 한국어라 설명 언어가 한국어일 때만 그린다.
  const sentencePatternOn = supportsPatterns(materialLang) && effectiveExplanationLocale === 'ko';
  const [sentencePatternIndex, setSentencePatternIndex] = useState(null);
  useEffect(() => {
    if (!sentencePatternOn || !leftPanelText || sentencePatternIndex?.lang === materialLang) return undefined;
    let alive = true;
    loadSentencePatternIndex(materialLang).then((index) => { if (alive) setSentencePatternIndex({ lang: materialLang, index }); })
      .catch(() => { if (alive) setSentencePatternIndex({ lang: materialLang, index: null }); }); // 못 받으면 패턴 칸 없이
    return () => { alive = false; };
  }, [sentencePatternOn, leftPanelText, materialLang, sentencePatternIndex?.lang]);
  // 담은 패턴(bk: 큐 행) — ☆ · 「오늘」 · 「복습」 칸. 담기는 기존 문법 복습 큐에 한 행(patternSave).
  const { data: savedPatterns } = useQuery({
    queryKey: ['pattern-saved', user?.id, materialLang],
    queryFn: () => fetchSavedPatternRows(user.id, materialLang),
    enabled: !!user && ((sentencePatternOn && !!leftPanelText) || jaPatternSelected),
    staleTime: 1000 * 60,
  });
  const [patternSaving, setPatternSaving] = useState(null);
  const savePattern = async (entry) => {
    const slug = patternSlug(entry);
    if (!user || !slug || patternSaving) return;
    setPatternSaving(slug);
    try {
      await savePatternReview(user.id, materialLang, slug);
      queryClient.setQueryData(['pattern-saved', user.id, materialLang], (prev) => new Map(prev || []).set(slug, new Date().toISOString()));
      toast('패턴을 담았어요. 오늘 문법 복습에 나와요.', 'success');
    } catch {
      toast('패턴을 담지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
    } finally {
      setPatternSaving(null);
    }
  };

  // 밑줄이 하나도 없는 화면은 "필터가 걸렸다"가 아니라 "고장"으로 읽힌다(v2-K 빈 상태).
  const patternNote = filterNote({
    mode: patternOn ? patternFilter : 'all',
    signedIn: !!user,
    loading: !!user && (patternDueOn ? duePending : weakPending),
    markedCount: (patternDueOn ? dueSlugs?.size : weakSlugs?.size) || 0,
    hitCount: visibleScan?.hits.length || 0,
  });

  // 한자 대조(옵트인) — 음 테이블은 토글이 켜질 때만 지연 로드(245KB 청크, 이후 캐시).
  // 훈 테이블(①, 143KB)도 같은 조건으로 병행 로드. 표기는 글자별 훈음 나열이 정본
  // ('늙을 로(노) 스승 사' — 옥편 표제 관례, 음 단독 줄은 2026-08-23 오너 확정으로 폐지).
  const [teachingDisplay,setTeachingDisplay]=useWordAppearance(user?.id,materialLang);
  // HANJA-LAZY-001(로그인 점검 F3① ㉣): 훈음 표 세 벌(음 · 훈 · 정체)은 첫 JS에 싣지 않는다 — 중국어 · 일본어 자료를 열면
  // 첫 그림 뒤 유휴 시간에 받아 둔다(글자 카드 · 수업 판서 카드의 훈음이 늦지 않게). 표가 필요한 상호작용(토글 · 글자 탭 ·
  // 단어창 · 판서 카드)은 아래 조건에서 바로 받는다. 요청은 정본(hanjaTables.js)이 표마다 한 번만 보낸다.
  // 자료가 오기 전 materialLang은 기본값('Japanese')이라 그 값으로 예약하지 않는다 — 본문이 그려진 뒤(자료가 온 커밋의 effect) ·
  // 한국어 · 영어 자료는 받지 않는다. 받기 전 본문 요청과 대역폭을 다투지 않게(실측: 자료보다 0.4초 먼저 133KB를 받았다).
  const hanjaPreloadLang = material ? materialLang : null;
  useEffect(() => preloadHanjaTables(hanjaTableNamesFor(hanjaPreloadLang)), [hanjaPreloadLang]);
  const [hanjaKoTable, setHanjaKoTable] = useState(null);
  const [hanjaHunTable, setHanjaHunTable] = useState(null);
  const [hanjaJaTable, setHanjaJaTable] = useState(null);
  // AE-R4 PR②(VIEWER-V2-ROUNDS-001 §9 · 설계서 docs/manabi-viewer-v2-ae-r4.md §8 · §11.4): 중국어 일반 모드에서 표제어 글자를
  // 누르면 글자 카드 대신 한자 창(ViewerHanjaPopover)이 뜬다. 일본어 자료·수업 판서(classStudyActive)는 글자 카드 그대로(Q2).
  const hanjaPopoverMode = materialLang === 'Chinese' && !classStudyActive;
  const [hanjaPanelTable, setHanjaPanelTable] = useState(null);
  // T1: 중국어 자료를 열면 유휴 시간에 한자 창 표(hanjaPanel.json, ≈31KB gzip)를 받아 둔다 — 정체 표(AE-R3)와 같은 시점.
  useEffect(() => {
    if (materialLang !== 'Chinese' || hanjaPanelTable) return undefined;
    let alive = true;
    const cancel = prefetchHanjaPanel({ onLoad: (t) => { if (alive && t) setHanjaPanelTable((cur) => cur || t); } });
    return () => { alive = false; cancel(); };
  }, [materialLang, hanjaPanelTable]);
  // 한자 창 부품(지연 청크)도 같은 유휴 시점에 받아 둔다 — 중국어 일반 모드에서만, 첫 글자 탭에 내려받기를 기다리지 않게.
  useEffect(() => {
    if (!hanjaPopoverMode) return undefined;
    return onIdle(() => { ViewerHanjaPopover.preload().catch(() => {}); });
  }, [hanjaPopoverMode]);
  // 읽기 설정 부품(≈6KB gzip)도 유휴 시간에 받아 둔다 — 끊긴 채 처음 「Aa」를 누르면 조각을 못 받아 뷰어 전체가 오류 화면
  // 「자료를 불러오지 못했어요」로 바뀌었다(OFFLINE-SWEEP-001 390 실측). 받아 두면 워커의 정적 조각 캐시에도 남는다. 첫 그림 무게는 그대로(유휴 뒤).
  useEffect(() => onIdle(() => { ViewerSettings.preload().catch(() => {}); }), []);
  // 읽기 완료 창(VIEWER-JS-001 지연 부품)도 같은 때 받아 둔다 — 끊긴 채 다 읽어도 완료 창이 조각을 못 받아 오류 화면으로 바뀌지 않게.
  useEffect(() => onIdle(() => { ViewerQuizModal.preload().catch(() => {}); }), []);
  // 문법 표시를 켠 독자만 문형 카드를, 그림 한 장 읽기 자료만 작품 카드를 받아 둔다 — 첫 탭 · 카드 자리에 내려받기 대기 0.
  useEffect(() => (patternOn ? onIdle(() => { PatternCard.preload().catch(() => {}); }) : undefined), [patternOn]);
  useEffect(() => { if (artBookLocked) ViewerArtCard.preload().catch(() => {}); }, [artBookLocked]);
  // 대화 자료는 말풍선 틀과 대화 부품을 함께 받는다(틀을 받은 뒤 부품을 받는 차례 받기 0).
  const conversationMode = !!conversation;
  useEffect(() => { if (conversationMode) { PhoneFrame.preload().catch(() => {}); ConversationThread.preload().catch(() => {}); } }, [conversationMode]);
  // 미리 받기 전에 창이 열리면 바로 받는다.
  useEffect(() => {
    if (!hanjaPopoverMode || !inspectChar || hanjaPanelTable) return undefined;
    let alive = true;
    loadHanjaPanelTable().then((t) => { if (alive) setHanjaPanelTable((cur) => cur || t); }).catch(() => {});
    return () => { alive = false; };
  }, [hanjaPopoverMode, inspectChar, hanjaPanelTable]);
  useEffect(() => {
    // ④ 글자 탐색이 열리면 토글·언어와 무관하게 로드(음 테이블은 신자체도 수록 — 실측 확인)
    // 두 표가 다 들어올 때까지 다시 묻는다 — 음 표가 먼저 오면 이 효과가 다시 돌며 앞선 실행의 alive가 꺼져, 「음 표만 보고 멈추는」
    // 조건이면 늦게 온 훈 표가 버려져 훈음 칸이 끝내 비었다(CI viewer-hun-layout 390 간헐 실패, 2026-10-26 KST). 같은 표는 정본이
    // 약속 하나로 돌려주므로 다시 불러도 요청은 늘지 않는다.
    const needed = (showHanjaKo && materialLang === 'Chinese') || inspectChar !== null;
    if (!needed || (hanjaKoTable && hanjaHunTable)) return undefined;
    let alive = true;
    loadHanjaTable('ko')
      .then((t) => { if (alive) setHanjaKoTable((cur) => cur || t); })
      .catch(() => {});
    loadHanjaTable('hun')
      .then((t) => { if (alive) setHanjaHunTable((cur) => cur || t); })
      .catch(() => {});

    return () => { alive = false; };
  }, [showHanjaKo, materialLang, hanjaKoTable, hanjaHunTable, inspectChar]);
  // AE-R4 PR②(설계서 §8 · §11.2): 한자 창 머리·조각·타일이 훈음 표를 쓰므로 중국어 단어창을 처음 열 때 유휴 시간에 받아 둔다
  // (첫 탭 T1 0.3초). 한자 대조 토글·글자 탭 조건의 즉시 로드(위)는 그대로다.
  useEffect(() => {
    if (materialLang !== 'Chinese' || !isSheetOpen || (hanjaKoTable && hanjaHunTable)) return undefined;
    let alive = true;
    const cancel = onIdle(() => {
      loadHanjaTable('ko').then((t) => { if (alive) setHanjaKoTable((cur) => cur || t); }).catch(() => {});
      loadHanjaTable('hun').then((t) => { if (alive) setHanjaHunTable((cur) => cur || t); }).catch(() => {});
    });
    return () => { alive = false; cancel(); };
  }, [materialLang, isSheetOpen, hanjaKoTable, hanjaHunTable]);
  // R0+: 중국어 훈음은 정체 꼴로 찾는다(技术 → 재주 술) — 같은 조건에서 정체 표도 지연 로드.
  // AE-R3 PR②(설계서 §8): 정체 표는 자형 열 正 줄도 쓴다 — 단어창을 열면(isSheetOpen) 바로, 그 전에는 아래 유휴 미리 받기.
  const [hanjaTradTable, setHanjaTradTable] = useState(null);
  useEffect(() => {
    if (materialLang !== 'Chinese' || hanjaTradTable || !(showHanjaKo || inspectChar !== null || isSheetOpen)) return undefined;
    let alive = true;
    loadHanjaTable('trad')
      .then((t) => { if (alive) setHanjaTradTable(t); })
      .catch(() => {});
    return () => { alive = false; };
  }, [showHanjaKo, materialLang, hanjaTradTable, inspectChar, isSheetOpen]);
  // 자형 열 日 줄의 일본어 표기 표(JMdict 파생 jaWords.json, CC BY-SA 4.0) — 정체 표와 함께 T1(설계서 §2.2·§8):
  // 중국어 자료를 열면 유휴 시간에 두 표를 미리 받는다. 한국어·일본어·영어 자료는 받지 않는다.
  const [jaWordsTable, setJaWordsTable] = useState(null);
  useEffect(() => {
    if (materialLang !== 'Chinese') return undefined;
    let alive = true;
    // 日 줄 표는 유휴를 기다리지 않고 자료를 열자마자 받는다(VIEWER-LANG-4 ①, 오너 「권장대로」 2026-10-17 KST) — 카드보다 늦으면
    // 日 줄이 뒤늦게 들어와 1440 옆 패널의 채점 버튼이 101px 밀렸다(실측). 정체 표(正)는 그대로 유휴 때. 같은 표 요청은 한 번이다.
    loadJaWordsTable().then((t) => { if (alive && t) setJaWordsTable((cur) => cur || t); }).catch(() => {});
    const cancel = prefetchGlyphTables({ onLoad: ({ zheng, jaWords }) => {
      if (!alive) return;
      if (zheng) setHanjaTradTable((cur) => cur || zheng);
      if (jaWords) setJaWordsTable((cur) => cur || jaWords);
    } });
    return () => { alive = false; cancel(); };
  }, [materialLang]);
  useEffect(() => {
    if (materialLang !== 'Chinese' || !isSheetOpen || jaWordsTable) return undefined;
    let alive = true;
    loadJaWordsTable().then((t) => { if (alive) setJaWordsTable(t); }).catch(() => {});
    return () => { alive = false; };
  }, [materialLang, isSheetOpen, jaWordsTable]);
  // 일본식 자형 표(hanjaJa)는 글자 카드 日 칩만 쓴다 — 단어창(日 줄)은 확인된 표기만 보이므로 시트를 열 때 받지 않는다(설계서 §8).
  useEffect(() => {
    if (hanjaJaTable || !inspectChar) return undefined;
    if (hanjaPopoverMode) return undefined; // 한자 창은 日 꼴을 보이지 않는다(설계서 §8 — 일본어 자료·수업 판서 글자 카드만)
    let alive = true;
    import('../lib/data/hanjaJa.json').then(m => {if(alive)setHanjaJaTable(viewerJapaneseGlyphTable(m.default||m));}).catch(()=>{});
    return ()=>{alive=false;};
  }, [inspectChar,hanjaJaTable,hanjaPopoverMode]);
  // 자원 테이블(증강 R2·R3 — 획수·부수·1단 분해·간번체, 563KB)과 구성 풀이 스토리
  // (R4 — 최빈 시드 저작분)는 글자 카드가 실제로 열릴 때만 지연 로드 — 한자 대조
  // 토글만으로는 안 부른다(단어 줄엔 자원이 안 쓰인다).
  const [hanjaEtymTable, setHanjaEtymTable] = useState(null);
  const [hanjaStoryTable, setHanjaStoryTable] = useState(null);
  useEffect(() => {
    // AE-R4 PR②: 중국어 일반 모드는 한자 창이라 자원·스토리 표(165KB gzip)를 받지 않는다(설계서 §8).
    if (inspectChar === null || hanjaEtymTable || hanjaPopoverMode) return undefined;
    let alive = true;
    import('../lib/data/hanjaEtym.json')
      .then((m) => { if (alive) setHanjaEtymTable(m.default || m); })
      .catch(() => {});
    import('../lib/data/hanjaStory.json')
      .then((m) => { if (alive) setHanjaStoryTable(m.default || m); })
      .catch(() => {});
    return () => { alive = false; };
  }, [inspectChar, hanjaEtymTable, hanjaPopoverMode]);
  // 한자 창 입력(AE-R4 PR②) — 표·내 단어·우리 사전 색인. 참조가 바뀔 때만 창이 다시 고른다.
  const hanjaPopTables = useMemo(() => ({ koTable: hanjaKoTable, hunTable: hanjaHunTable, tradTable: hanjaTradTable, panel: hanjaPanelTable }),
    [hanjaKoTable, hanjaHunTable, hanjaTradTable, hanjaPanelTable]);
  const savedRowList = useMemo(() => [...(savedWords.byKey?.values() || [])], [savedWords]);
  // 来가 든 토큰 → 같은 줄 바로 뒤 토큰 표기(splitRuby의 来 | ない 읽기 고르기) — 자료마다 한 번. 렌더 · 토큰마다 Map · 정규식을 만들지 않는다.
  const kuruNext = useMemo(() => kuruNextTexts(material?.processed_json?.sequence, material?.processed_json?.dictionary), [material?.processed_json]);
  // 줄머리 금칙(중국어 ZH-GRID-001 · 일본어 JA-KINSOKU): 닫는 부호 묶음과 그 앞 토큰을 한 줄에 묶는 여백 표시. 자료(sequence · dictionary) ·
  // 언어마다 한 번 만든다 — 낱말 탭마다 본문 전체를 다시 훑지 않게(KINSOKU-MEMO-001). 렌더는 표만 본다.
  const kinsokuMarks = useMemo(() => (hasKinsoku(materialLang)
    ? zhKinsokuMarks(material?.processed_json?.sequence || [], id => material?.processed_json?.dictionary?.[id], materialLang)
    : null), [material?.processed_json?.sequence, material?.processed_json?.dictionary, materialLang]);
  // 한자 창이 열릴 때만 받는다 — 그 글자의 조각 먼저, 전체 색인은 뒤에서(ZH-REFVOCAB-SHARD-001). 전에는 중국어 자료를 열자마자 전체를 받았다.
  const refVocabIndex = useZhRefPopoverIndex(hanjaPopoverMode && inspectChar ? inspectChar.ch : null);
  const hanjaHunOf = (text) => (
    materialLang === 'Chinese' && showHanjaKo && hanjaKoTable && hanjaHunTable && hanjaTradTable
      ? hunRubyCells(text, { koTable: hanjaKoTable, hunTable: hanjaHunTable, tradTable: hanjaTradTable }, HUN_RUBY_CELL)
      : null
  );
  // 우리 사전(레퍼런스 어휘) 연동(②) — 급수 뱃지 + 정본 뜻·예문·한자 노트 자동 표시
  // 어휘 키 — 이합사 O 조각(sep_link)은 VO로 조회·저장·표시한다. base_form은 만남 기록 전용으로 남긴다.
  const selectedLexKey = selectedToken?.sep_link || selectedToken?.base_form;
  // 첫 화면 우선 단계(AE-R3 PR② — 아래 cardSentence 주석) — 카드(토큰 · 기본형)마다 따로, 오르기만 한다.
  const glyphCardKey = selectedToken ? `${selectedToken.id || selectedToken.text}:${selectedLexKey || ''}` : '';
  const [glyphBudget, setGlyphBudget] = useState({ key: '', step: 0, zhengBelow: false });
  const glyphStep = glyphBudget.key === glyphCardKey ? glyphBudget.step : 0;
  const glyphZhengBelow = glyphBudget.key === glyphCardKey && glyphBudget.zhengBelow;
  const raiseGlyphBudget = useCallback((key, step) => setGlyphBudget((cur) => (cur.key === key && cur.step >= step ? cur : { key, step, zhengBelow: cur.key === key && cur.zhengBelow })), []);
  const glyphZhengMiss = useCallback((key) => setGlyphBudget((cur) => (cur.key === key && cur.zhengBelow ? cur : { key, step: cur.key === key ? cur.step : 0, zhengBelow: true })), []);
  const refVocab = useRefVocabEntry(materialLang, selectedLexKey || selectedToken?.text);
  // 메타 줄 급수 = HSK 2026 표(ZH-LEVEL-2026-001) — 우리 사전 세트 파일 위치(옛 급수)가 아니다. 표 밖 단어는 표시 없음.
  const zhHskLevels = useZhHskLevels(materialLang === 'Chinese');
  const hskLevelLabel = zhHskLevelLabel(zhHskLevelOf(selectedLexKey || selectedToken?.text, zhHskLevels));
  // 본문 문맥(수동 교정 포함)이 카드와 저장의 기준. 사전의 다른 뜻은 접어 구분한다.
  const refMeaning = contextualMeaning(selectedToken) || null;
  const referenceMatches = referenceMatchesContext(selectedToken, refVocab?.word);

  // 뜻·발음 수동 편집(링큐식) — 자료 소유자만(materials update RLS가 소유자 한정).
  // 중국어 카드에서는 현재 뜻에 맞는 일본어 대응을 함께 조회한다. 한자 훈음 토글과 독립적이다.
  const [isEditingToken, setIsEditingToken] = useState(false);
  const canEditToken = !!user?.id && user.id === material?.owner_id;
  // 경계 편집 흐름(BOUNDARY_FLOW)과 고치기 부품은 이 자료 소유자에게만 유휴 시간에 받아 둔다(VIEWER-JS-001).
  const boundaryFlow = useDeferredModule(BOUNDARY_FLOW, canEditToken);
  useEffect(() => {
    if (!canEditToken) return undefined;
    return onIdle(() => { for (const part of [BoundaryMergeConfirm, ViewerSenseReview, TokenEditPanel]) part.preload().catch(() => {}); });
  }, [canEditToken]);
  const toggleTokenEditing = () => {
    if (legacyTokenEditingAllowedRef.current) setIsEditingToken(value => !value);
  };
  // 편집 중 다른 토큰을 탭하면 편집을 닫는다 — 이전 단어의 편집 상태가 새 단어로
  // 이어지는 혼선 차단(마감 ③). 같은 토큰의 교정 반영(id 불변)에는 발화하지 않는다.
  useEffect(() => { setIsEditingToken(false); }, [selectedToken?.id]);
  useEffect(() => {
    if (!canEditToken || !legacyTokenEditingAllowed) setIsEditingToken(false);
  }, [canEditToken, legacyTokenEditingAllowed]);
  // AE-R1 PR③(VIEWER-V2-ROUNDS-001 §2.1 · 설계서 §3.4): 사전 뜻 줄 교정과 ⋯ 메뉴는 ✎와 같은 권한 — 자료 소유자 ·
  // 자료 토큰(id) · 비한국어 · 저장 지원. 수업 모드는 표시만(Q3). 열람자 개인 교정은 새 범위라 하지 않는다(설계서 §10.3).
  const senseEditable = canEditToken && !!selectedToken?.id && legacyTokenEditingAllowed && learningStorageSupported && !classStudyActive;
  const openTokenEditing = () => {
    if (!legacyTokenEditingAllowedRef.current) return;
    setBoundaryPanel(null); // AD-R3 ⋯ 패널(옆 단어와 묶기·나누기)과 편집 패널은 한 번에 하나
    setIsEditingToken(true);
  };
  // 「뜻을 바꿨어요 · 되돌리기」 — 그 토큰을 다시 열 때까지(다른 단어·시트 닫기에서 지운다). before = 바꾼 칸의 이전 값.
  const [senseUndo, setSenseUndo] = useState(null); // { tokenId, before, corrections }
  // 뜻을 바꾸거나 되돌리면 뜻 줄 · 「뜻을 바꿨어요」 줄(위)이 바뀐다 — 누른 뜻 목록은 제자리에 둔다. 카드 본문 스크롤은 앱이 정한다
  // (overflow-anchor:none — 브라우저가 대신 보정하지 않는다, CARD-SCROLL-KEEP-001). 누를 때 목록 위치를 적고, 바뀐 그림을 그리기 전에 그만큼 본문을 옮긴다.
  const senseHold = useRef(null);
  const holdSensesInPlace = () => {
    const list = [...document.querySelectorAll('#inspector-word .reader-card-senses')].find((el) => el.getClientRects().length);
    const body = list?.closest('.reader-card-body');
    senseHold.current = list && body ? { list, body, top: list.getBoundingClientRect().top } : null;
  };
  useLayoutEffect(() => {
    const hold = senseHold.current;
    senseHold.current = null;
    if (!hold || !hold.list.isConnected || !hold.body.isConnected) return;
    const shift = hold.list.getBoundingClientRect().top - hold.top;
    if (Math.abs(shift) >= 0.5) hold.body.scrollTop += shift;
  }, [senseUndo]);
  useEffect(() => { setSenseUndo(null); }, [selectedToken?.id, isSheetOpen]);
  // ── AD-R4 PR③ 「뜻 확인 필요 N개」(설계서 docs/manabi-viewer-v2-ad-r4.md §6·§7) ──
  // 재료 = 토큰 내부 표식 meaningCheck(서버 상수 ZH_SENSE_REVIEW가 켜졌을 때만 붙음 — 꺼진 지금은 0). 중국어만.
  // 목록은 시트 [문장] 탭 자리에 열리고(새 화면 아님), 연 순간의 토큰 id를 붙들어 고친 줄도 그 자리에 남긴다.
  const senseReviewList = useMemo(() => senseReviewItems(material?.processed_json, materialLang), [material?.processed_json, materialLang]);
  const senseReviewKey = senseReviewDismissKey(id, material?.processed_json);
  const [senseReviewDismissed, setSenseReviewDismissed] = useState(null); // 닫은 키(그 자료의 그 viewerRevision)
  useEffect(() => {
    let stored = null;
    try { stored = localStorage.getItem(senseReviewKey) ? senseReviewKey : null; } catch { stored = null; }
    setSenseReviewDismissed(stored);
  }, [senseReviewKey]);
  const dismissSenseReview = () => {
    setSenseReviewDismissed(senseReviewKey);
    try { localStorage.setItem(senseReviewKey, '1'); } catch { /* 개인 편의 — 실패해도 이번 화면에서는 닫힌다 */ }
  };
  // 위쪽 배지 줄(복습 가능 · 아는/새 단어 · 수집) ✕(오너 2026-10-20 KST 「x표시 만들어서 끌 수 있게」) — 이 자료만, 이 브라우저의 이 계정에.
  // 닫을 때의 복습 가능 수를 적어 두고, 그보다 늘면 다시 보인다(복습으로 가는 길을 영영 끊지 않는다).
  // 계정마다 따로 — 같은 브라우저의 다른 계정이 남의 닫은 수에 가려지지 않게(재검수 2026-10-22 KST).
  const badgesKey = `viewer-badges-dismissed:${user?.id ?? 'guest'}:${id}`;
  const [badgesDismissedAt, setBadgesDismissedAt] = useState(null); // null = 닫은 적 없음 · 숫자 = 닫을 때 복습 가능 수
  useEffect(() => {
    let stored = null;
    try { const raw = localStorage.getItem(badgesKey); stored = raw === null ? null : Number(raw) || 0; } catch { stored = null; }
    setBadgesDismissedAt(stored);
  }, [badgesKey]);
  const [senseReviewIds, setSenseReviewIds] = useState(null); // null = 목록 닫힘
  const senseReviewOpen = senseReviewIds !== null;
  useEffect(() => { setSenseReviewIds(null); }, [id]);
  // 경계 후보(AD-R4 PR④) 줄은 연 순간의 스냅숏 객체로 붙든다 — 묶거나 접은 뒤에도 그 자리에 「묶었어요」/「확인했어요」로 남게.
  const [suggestConfirm, setSuggestConfirm] = useState(null); // [묶기]로 확인 줄을 연 경계 후보 줄 id
  const senseReviewTokens = (senseReviewIds || []).filter((entry) => typeof entry === 'string').map((tokenId) => {
    const token = material?.processed_json?.dictionary?.[tokenId];
    return token ? { ...token, id: tokenId } : null;
  }).filter(Boolean);
  // 후보 = 카드와 같은 사전 행 캐시(['token-dict', lang, key]). 새 읽기 경로 없이 자료를 열 때의 일괄 조회(prefetchTokenDict)가
  // 채운 값을 구독만 하고, 비어 있는 키만 같은 일괄 조회로 받는다. 실패하면 후보 없이 [이대로 둘게요]만 남는다.
  const senseReviewDictKeys = [...new Set(senseReviewTokens.map(tokenDictKeyOf).filter(Boolean))];
  const senseReviewDictSignature = senseReviewOpen ? `${materialLang}\u0000${senseReviewDictKeys.join('\u0000')}` : '';
  const [senseReviewDictFailed, setSenseReviewDictFailed] = useState('');
  useEffect(() => {
    if (!senseReviewDictSignature) return;
    let alive = true;
    prefetchTokenDict({ supabase, queryClient, language: materialLang, keys: senseReviewDictKeys })
      .then((r) => { if (alive && r.failed) setSenseReviewDictFailed(senseReviewDictSignature); })
      .catch(() => { if (alive) setSenseReviewDictFailed(senseReviewDictSignature); });
    return () => { alive = false; };
    // senseReviewDictKeys는 signature가 대표한다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [senseReviewDictSignature, queryClient, materialLang]);
  const senseReviewDict = useQueries({
    queries: (senseReviewOpen ? senseReviewDictKeys : []).map((key) => ({ queryKey: tokenDictQueryKey(materialLang, key), enabled: false })),
  });
  const selectedDictKey=selectedLexKey||selectedToken?.text;
  const { data: editDictEntry, isFetched: dictFetched, isError: dictError } = useQuery({
    queryKey: ['token-dict', materialLang, selectedDictKey],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('morpheme_dictionary')
        .select('meanings, reading, pos')
        .eq('language', materialLang)
        .eq('base_form', selectedDictKey)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    // R R2: 표제어가 기본형(이합사 VO·활용형 사전형)이면 그 읽기를 사전 reading에서 가져온다 —
    // 조각의 furigana에는 자기 글자 읽기뿐(dào)이라 기본형 전체 읽기의 정본은 사전 행이다.
    enabled: materialLang !== 'Korean' && (isEditingToken || (isSheetOpen && materialLang === 'Chinese') || (!!selectedToken && !!selectedLexKey && selectedLexKey !== selectedToken.text)) && !!selectedDictKey,
    staleTime: 1000 * 60,
  });
  // AE-R1 §5.3: 자료를 열 때 고유 표제어를 100개씩 받아 위 조회와 같은 캐시 키를 미리 채운다(화면 출력 무변경).
  useTokenDictPrefetch({ supabase, queryClient, language: materialLang, processedJson: material?.processed_json,
    enabled: tokenDictPrefetchEnabled({ user, language: materialLang, processedJson: material?.processed_json, status: material?.status }) });
  // R R2 표제어 — 표면 ≠ 기본형(이합사 조각 道→道歉·歉→道歉, 활용형 食べた→食べる)이면 카드
  // 표제어를 기본형으로 쓰고 탭한 구간만 강조한다. 뜻·유의어·예문·日 대응이 전부 기본형의
  // 것인데 표제어만 표면이면 「길 도」 밑에 「사과하다」가 선다(오너 보고 2026-09-02).
  // 토큰 데이터(text·base_form·furigana·분할)는 한 바이트도 안 바뀐다 — 렌더만(R4a 무충돌).
  const headText = selectedToken && selectedLexKey && selectedLexKey !== selectedToken.text ? selectedLexKey : selectedToken?.text;
  const headIsBase = !!selectedToken && headText !== selectedToken.text;
  // な형용사 카드(오너 승인 2026-11-06 KST): 표제어 静か + 작은 「な」, 품사 「な형용사」 — 새 분석 표식 또는 240어 목록(지난 자료 보정).
  // 덩어리(静か+でした)는 형용 활용이 확정이고, 홑 토큰은 바로 뒤가 を · が · は · の 같은 조사면 명사 쓰임이라 그대로 둔다.
  const jaNaHead = materialLang === 'Japanese' && !!selectedToken && isJaNaAdjective({ ...selectedToken, base_form: headText })
    && (!!selectedToken.__chunk || !jaNaNounUseAt(material?.processed_json?.sequence, material?.processed_json?.dictionary, selectedToken.id));
  // する동사(오너 승인 2026-11-06 KST): 명사 + する 덩어리 — 표제어 勉強 + 작은 「する」, 품사 「する동사」(저장 키 勉強 그대로).
  const jaSahenHead = materialLang === 'Japanese' && !!selectedToken?.__chunk?.sahen;
  // 로그아웃이면 사전 행이 없다(RLS) — 토큰 독음이 기본형 읽기일 때만 표제어 읽기로 쓴다(GUEST-HEAD-READING-001 · splitRuby와 같은 판정).
  // 로그인은 사전 행 읽기만(조회 중 토큰 독음 → 사전 읽기로 바뀌는 깜빡임 없음). 「기본형」 라벨(headFallback)은 그대로.
  const guestHeadReading = headIsBase && !user && !authLoading ? baseFormReading(selectedToken.text, selectedToken.furigana, headText) : null;
  // 가나로 쓴 낱말의 한자 표기(JA-KANJI-A-MOCK-001 ③-b): 본문 がっこう · 표제어 学校면 칩 「한자 표기」 + 표제어 읽기 がっこう.
  // 로그인은 사전 조회가 끝난 뒤에만 판정한다(사전 읽기가 있으면 그것과 같을 때만 — 깜빡임 없음). 손님은 사전을 못 읽어 바로 판정한다.
  const jaKanaSpelling = materialLang === 'Japanese' && headIsBase && (user ? (dictFetched || dictError) : !authLoading)
    ? kanaSpellingReading(selectedToken.text, headText, editDictEntry?.reading || null) : null;
  const headReading = headIsBase ? (editDictEntry?.reading || guestHeadReading || jaKanaSpelling || null) : selectedToken?.furigana;
  // 사전 행이 없으면 기본형을 루비 없이 세우고 메타에 「기본형 …」 라벨 — 조회가 끝난 뒤에만(깜빡임 방지)
  const headFallback = headIsBase && dictFetched && !editDictEntry?.reading && !jaKanaSpelling;
  // 영어 발음 줄(IPA) — 분석기는 IPA를 토큰 furigana에 둔다(analyzeCore dictionary[tokenId].furigana, 영어 토큰 953개 중 672개 ·
  // reading 칸은 0개 — 운영 실측 2026-10-17 KST). reading만 보던 카드는 줄을 한 번도 그리지 않았다. 저장된 값 그대로(/…/ 포함) 쓴다.
  const enPronunciation = materialLang === 'English' ? (selectedToken?.furigana || selectedToken?.reading || null) : null;
  const headPicked = headIsBase ? pickedRangeOf(headText, selectedToken.text) : null;

  function readingContextSource(token) {
    if (materialLang === 'Korean') {
      if (!token) return null;
      const source = koreanSources.scope === koreanSourceScope && koreanSources.byToken[token.id];
      return source?.surface === token.text ? source : null;
    }
    const original = material?.processed_json?.dictionary?.[token.id];
    if (original?.text === token.text) return { kind: 'reading', materialId: id, tokenId: token.id };
    const quote = ctxSentenceOf(token) ?? leftPanelText;
    return quote ? { kind: 'reading', materialId: id, quote, surface: token.text } : null;
  }

  function contextWord(token, grade) {
    const meaning = materialLang === 'Korean'
      ? (token.id === selectedToken?.id && token.text === selectedToken?.text ? localizedWord.meaning
        : (token.meaningLocale || token.explanationLocale || material?.processed_json?.metadata?.explanationLocale || 'ko') === effectiveExplanationLocale ? token.meaning : '')
      : token.meaning;
    return buildVocabRow({ userId: user?.id, surface: token.text, base: token.sep_link || token.base_form,
      meaning, language: materialLang, reading: token.furigana || token.reading, pos: token.pos, grade });
  }

  function koreanSaveReady(token) {
    return materialLang !== 'Korean' || (!!token && !koreanBoundaryPiece(material?.processed_json, token.id) && !!readingContextSource(token) && !!contextWord(token).meaning
      && !(token.id === selectedToken?.id && (localizedWord.loading || localizedWord.error)));
  }

  // AD-R3 §7.5 한국어 나눈 조각의 뜻 줄 — 형태소 하나면 그 설명, 여러 개(합친 꼴)면 공식. 형태 분석 언어가 지금 설명 언어와
  // 다르면 다른 언어 설명을 보이지 않고 안내만(문맥 설명 AI 오버레이를 부르지 않는다).
  function koreanPieceMeaning(token) {
    const pieceLocale = token?.explanationLocale || token?.meaningLocale || material?.processed_json?.metadata?.explanationLocale || 'ko';
    if (pieceLocale !== effectiveExplanationLocale) return vt('이 조각 설명은 분석한 설명 언어로만 있어요.');
    const morphemes = koreanMorphemes(token);
    const formula = morphemes.length > 1 ? koreanFormula({ text: token.text, morphemes }) : null;
    return formula ? koreanFormulaText(formula) : token?.meaning || '';
  }
  // 공식 「했어요 = 하다 + -였- + -어요 (줄어든 꼴)」 — 꼴 이름만 화면 언어(vt), 형태는 한글 그대로.
  function koreanFormulaTail(formula) {
    return `= ${formula.terms.join(' + ')}${formula.kind ? ` (${formula.kind === 'contracted' ? vt('줄어든 꼴') : vt('모양이 바뀐 꼴')})` : ''}`;
  }
  function koreanFormulaText(formula) {
    return formula ? `${formula.surface} ${koreanFormulaTail(formula)}` : null;
  }

  async function saveKoreanVocabulary(token, grade) {
    if (!learningCapabilities.save || !wordStateReady || !koreanSaveReady(token)) return null;
    const scope = koreanSaveDisplayScope.current, accountId = user.id;
    try {
      const result = await saveContext({ word: contextWord(token), source: readingContextSource(token),
        ...(Number.isInteger(grade) && grade >= 1 && grade <= 4 ? { initialGrade: grade } : {}) });
      if (result.vocabulary) insertConfirmedVocabulary(queryClient, accountId, result.vocabulary);
      if (result.created) void recordActivity(accountId); // 담은 날 = 공부한 날 = 연속(STREAK-STUDY-PARITY-001) — 한국어 저장 경로(다른 언어는 저장 뒤 아래 recordActivity)
      // 저장 · 만기 색인은 그 카드만(SNAPSHOT-CARDS-001), 나머지 목록은 전처럼 무효화.
      void refreshVocabWordsCards(queryClient, accountId, [result.vocabulary?.id || result.vocabularyId]);
      for (const key of ['vocab', 'vocabulary-contexts', 'book-review']) {
        queryClient.invalidateQueries({ queryKey: [key, accountId] });
      }
      if (koreanSaveDisplayScope.current !== scope) return result;
      setKoreanSaveConflict(null);
      // The atomic RPC may reuse a card. Never manufacture an INSERT/undo snapshot.
      lastSaveRef.current = null;
      toast(`"${token.text}" 단어를 저장했어요`, 'success');
      return result;
    } catch (error) {
      if (koreanSaveDisplayScope.current !== scope) return null;
      if (error.code === 'meaning_conflict') setKoreanSaveConflict({ tokenId: token.id, text: token.text });
      else toast(failureMessage('단어를 저장하지 못했어요.', error), 'error');
      return null;
    }
  }

  // 등급 저장은 기존 조립기·undo를 유지한다. 문맥만 추가하는 RPC는 이미 저장한 FSRS를 수정하지 않는다.
  // 연결 실패는 카드 저장 실패와 구분하고, 저장된 카드의 문맥 추가 버튼으로 재시도할 수 있다.
  async function attachReadingContext(token) {
    try {
      await saveContext({ word: contextWord(token), source: readingContextSource(token) });
      queryClient.invalidateQueries({ queryKey: ['vocabulary-contexts', user?.id] });
      return true;
    } catch (error) {
      toast(error.code==='meaning_conflict'
        ? '기존 카드와 뜻이 달라 문맥을 합치지 않았어요. 이 문맥 추가에서 뜻을 확인해 주세요.'
        : '단어는 저장했지만 문맥 연결이 남아 있어요. 단어를 다시 열어 문맥 추가를 눌러 주세요.', 'warning', 6000);
      return false;
    }
  }

  const saveInlineVocabulary = async (token) => {
    if (!learningStorageSupported || !koreanSaveReady(token)) return;
    const key = token.sep_link || token.base_form || token.text;
    if (inlineSaving[key]) return;
    setInlineSaving(prev => ({ ...prev, [key]: true }));
    try {
      if (materialLang === 'Korean') { await saveKoreanVocabulary(token); return; }
      const inserted = await upsertViewerVocabulary(buildVocabRow({
        userId: user.id,
        surface: token.text,
        base: token.base_form,
        meaning: token.meaning,
        pos: token.pos,
        reading: token.furigana || token.reading,   // 영어는 IPA, 중국어는 병음
        language: materialLang,
      }));
      const linked = await attachReadingContext(token);
      if (linked) toast(`"${token.text}" 단어를 저장했어요`, 'success');
      // 새로 넣은 행만 받아 색인에 붙인다(SNAPSHOT-CARDS-001). 이미 있던 단어(inserted = [])면 전처럼 전체를 다시 받는다.
      void refreshVocabWordsCards(queryClient, user?.id, inserted.map(row => row.id));
    } catch {
      toast('단어를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.', 'error');
    } finally {
      setInlineSaving(prev => ({ ...prev, [key]: false }));
    }
  };

  // W R1 undo — 이번에 새로 넣은 행 하나만 delete(단일 레벨). upsert 응답 전엔 lastSaveRef가
  // 비어 있어 자연히 무시된다(경쟁 조건 차단).
  const undoLastSave = async (snapshot = lastSaveRef.current) => {
    if (!snapshot || undoBusy.current) return;
    if (snapshot !== lastSaveRef.current) { toast('가장 최근 저장만 되돌릴 수 있어요.', 'info'); return; }
    undoBusy.current = true;
    try {
      await undoViewerSave(supabase, snapshot, user?.id);
      if (lastSaveRef.current === snapshot) lastSaveRef.current = null;
      queryClient.invalidateQueries({ queryKey: ['vocab-words', user?.id] });
      queryClient.invalidateQueries({ queryKey: ['vocab', user?.id] });
      queryClient.invalidateQueries({ queryKey: ['vocabulary-contexts', user?.id] });
      toast(`"${snapshot.text}" 저장을 되돌렸어요`, 'info');
    } catch (err) {
      toast(failureMessage('저장을 되돌리지 못했어요.', err), 'error');
    } finally { undoBusy.current = false; }
  };

  // FOCUS-AFTER-ACTION-001 C1 — 등급(저장 · 본문 안 복습)을 누르면 그 버튼이 「저장 중…」을 거쳐 저장 줄(save-grade__saved)로
  // 바뀌며 사라지고, 초점이 body로 떨어졌다. 저장 줄이 그려지면 **그 줄 자체**(tabIndex -1 · role=group, 이름 = 줄의
  // 「✓ 담은 표현에 있음 · 다음 복습」 글)로 잇는다. 버튼(이 문맥 추가 · 아는 단어)이 아니므로 Enter를 한 번 더 눌러도 쓰지 않는다.
  // Tab을 누르면 그 버튼들로 들어간다. 같은 자료 · 같은 단어 · SAVED_ROW_FOCUS_MS 안에서만.
  // 초점이 카드 밖(본문 낱말 · 다른 패널)에 있으면 뺏지 않는다(focusIfFree).
  const savedRowId = useId();
  const savedRowFocus = useRef(null);
  const savedRowFocusKey = (token) => `${saveScopeRef.current}:${token?.id ?? token?.text ?? ''}`;
  // 저장은 늦게 끝날 수 있다(최대 SAVED_ROW_FOCUS_MS). 그 사이 사용자가 카드 안 다른 컨트롤(비슷한 말 · 뜻 편집 등)로 옮겼다면
  // 뺏지 않는다 — 누른 자리(카드 안 등급 버튼)에 그대로 있거나 초점을 잃었을 때만 잇는다. 단축키(1~4)를 카드 밖(본문 낱말 · body)에서
  // 눌렀다면 잃었을 때만 — 본문 낱말의 초점은 그대로 둔다.
  const armSavedRowFocus = (token) => {
    const from = typeof document === 'undefined' ? null : document.activeElement;
    savedRowFocus.current = { key: savedRowFocusKey(token), at: Date.now(), from: from?.closest?.('#inspector-word') ? from : null };
  };
  useEffect(() => {
    const pending = savedRowFocus.current;
    if (!pending) return;
    if (pending.key !== savedRowFocusKey(selectedToken) || Date.now() - pending.at > SAVED_ROW_FOCUS_MS) { savedRowFocus.current = null; return; }
    const target = [...document.querySelectorAll('#inspector-word .save-grade__saved[tabindex="-1"]')].find((el) => el.getClientRects().length);
    if (!target) return;
    savedRowFocus.current = null;
    focusIfFree(target, pending.from);
  });
  // 긴 표제어 맞춤(E2) — 그릴 때마다 같은 폭 · 같은 내용이면 건너뛰고, 카드 폭 · 칸 크기가 바뀌면(훈음 도착 · 회전) 다음 프레임에 다시 맞춘다.
  const longHeadRef = useRef(null);
  const longHeadObserver = useRef(null);
  const setLongHead = useCallback((el) => {
    longHeadObserver.current?.disconnect();
    longHeadObserver.current = null;
    longHeadRef.current = el;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let frame = 0;
    const ro = new ResizeObserver(() => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => fitLongHeadword(el, { force: true })); });
    ro.observe(el.parentElement);
    const surface = el.querySelector(':scope > .surface');
    if (surface) ro.observe(surface);
    longHeadObserver.current = { disconnect: () => { cancelAnimationFrame(frame); ro.disconnect(); } };
  }, []);
  useLayoutEffect(() => { fitLongHeadword(longHeadRef.current); });
  // 낮춘 시트(뷰어 점검 A1)가 내려 둔 카드 본문은 첫 화면 단계(AE-R3)가 오르면 다시 맞춘다 — 위 내용(문장 줄 · 자형 표)이 줄었다.
  useLayoutEffect(() => {
    for (const el of document.querySelectorAll('.viewer-inspector .reader-card-body')) if (headScrolled(el)) anchorCardHead(el);
  }, [glyphStep]);

  // W R3㉮ 인라인 복습 — 4등급 정본. 스냅샷은 훅이 돌려준 prev·reviewedAt으로 호출부가 만든다.
  const gradeInline = (rating) => {
    if (noWordSave) return; // AD-R3 §7.5: 한국어 나눈 조각 · 일본어 문형 덩어리는 단어 등급 대상이 아니다(키 1~4 포함)
    const vocab = findSavedVocab(savedWords, selectedToken, materialLang);
    if (!learningCapabilities.review || !vocab || !isTokenInlineDue(savedWords, selectedToken, materialLang) || selectedExcluded || !wordStateReady || knownPending || exclusionState.mutation.isPending || inlineReviewMutation.isPending) return;
    const requestKey = `${user.id}:${vocab.id}`;
    if (inlineGradeRequests.current.has(requestKey)) return;
    inlineGradeRequests.current.add(requestKey);
    setPendingInlineGrades(prev => new Set(prev).add(requestKey));
    armSavedRowFocus(selectedToken);
    const action = ++gradeAction.current;
    lastInlineGradeRef.current = null;
    lastSaveRef.current = null;
    const gradeScope = saveScopeRef.current;
    const handlers = {
      onSuccess: (res) => {
        if (saveScopeRef.current !== gradeScope || gradeAction.current !== action) return;
        lastInlineGradeRef.current = {
          wordId: vocab.id, itemKey: vocab.word_text, word: vocab.word_text,
          lang: vocab.language || detectLang(vocab.word_text), rating,
          prev: res.prev, reviewedAt: res.reviewedAt, expiresAt: Date.now() + 8000,
          queued: !!res.queued, // 오프라인 큐에 담긴 채점 — undo는 큐 항목 제거(W 후속 ③)
        };
      },
    };
    // 연속 mutate의 단발 콜백은 교체된다. 각 Promise에서 완료와 잠금 해제를 처리한다.
    inlineReviewMutation.mutateAsync({ vocab, rating, userId: user.id }).then(handlers.onSuccess).catch(() => {})
      .finally(() => {
        inlineGradeRequests.current.delete(requestKey);
        setPendingInlineGrades(prev => { const next = new Set(prev); next.delete(requestKey); return next; });
      });
  };
  // undo = R2 모델 그대로(SRS 5필드 복원 + source:'ui' 보상 이벤트). 세션이 없으니 되감을 것은
  // 카드 상태뿐 — vocab-words를 무효화하면 isTokenDue가 다시 참이 되어 「복습 시점이에요」가 저절로 돌아온다.
  const undoInlineGrade = async () => {
    const last = lastInlineGradeRef.current;
    if (!last || inlineReviewMutation.isPending || undoBusy.current || Date.now() > last.expiresAt) return;
    undoBusy.current = true;
    try {
      // 서버 되돌리기(경계 확인 · 큐 보존 · 마지막 채점일 때만 · undo 이벤트)는 단어 페이지와 같은 한 길.
      await revertInlineGrade(supabase, { userId: user.id, last });
      // 낙관 반영을 prev로 되돌린 뒤 무효화 — 오프라인이면 refetch가 실패해도 카드가 「복습 시점이에요」로 돌아온다
      patchVocabWordsCache(queryClient, user?.id, last.wordId, last.prev || {});
      queryClient.invalidateQueries({ queryKey: ['vocab-words', user?.id] });
      lastInlineGradeRef.current = null;
      toast(`되돌렸어요 — 「${last.word}」 다시 채점`, 'info');
    } catch (err) {
      toast(failureMessage('되돌리지 못했어요.', err), 'error');
    } finally { undoBusy.current = false; }
  };
  const undoAny = () => (lastInlineGradeRef.current ? undoInlineGrade() : undoLastSave());

  // 팀 사본에서의 「담기」(v2-AB R2) — 비로그인은 단어를 기기에 적어 두고 로그인 뒤 복제본에서 담는다.
  const rememberGuestSave = async (token, grade) => {
    if (!token || !material?.__local) return null;
    return createClassSaveIntent({
      team: material.__team, day:material.processed_json?.metadata?.team?.day, materialId: parseLocalId(id), tokenId: token.id,
      grade: Number.isInteger(grade)&&grade>=1&&grade<=4?grade:undefined,
      word: { text: token.text, base: token.sep_link || token.base_form,
        meaning: token.meaning, pos: token.pos, reading: token.furigana || token.reading,
        language: materialLang, sourceSentence: sourceSentenceOf(token) },
    });
  };
  const loginForGuestSave = async (event) => {
    event.preventDefault();
    try {
      const request=await rememberGuestSave(selectedToken);
      if(request)window.location.assign(`/auth?from=${encodeURIComponent(`/class/${material.__team}?classSave=${request}`)}`);
    } catch { toast('이 기기에 저장 요청을 보관하지 못했어요. 로그인 후 표현을 다시 선택해 주세요.','error'); }
  };

  const addToVocab = async (grade) => {
    if (!learningStorageSupported) return;
    if (user && (selectedExcluded || !wordStateReady || knownPending || exclusionState.mutation.isPending)) return;
    if (!user) {
      if (material?.__local) { toast('로그인하면 담겨요 — 카드의 「로그인 · 가입」으로 가 주세요.', 'info'); return; }
      toast('로그인이 필요해요.', 'warning');
      return;
    }
    if (!selectedToken || !koreanSaveReady(selectedToken)) return;
    const saveKey = gradeSaveKey(saveScopeRef.current, selectedToken);
    if (savingGrade.current.has(saveKey)) return;
    savingGrade.current.add(saveKey);
    setPendingGradeSaves(prev => new Set(prev).add(saveKey));
    armSavedRowFocus(selectedToken);
    const action = ++gradeAction.current;
    const g = Number.isInteger(grade) && grade >= 1 && grade <= 4 ? grade : undefined;

    const sourceSentence = sourceSentenceOf(selectedToken);
    const saveScope = saveScopeRef.current;
    const savedToken = selectedToken;
    const savedSource = readingContextSource(savedToken);
    lastSaveRef.current = null;
    lastInlineGradeRef.current = null;

    let inserted;
    try {
      if (materialLang === 'Korean') {
        const saved = await saveKoreanVocabulary(savedToken, g);
        if (saved && saveScopeRef.current === saveScope) markJustSaved(savedToken.id);
        return;
      }
      // 저장 규약(기본형 우선·출처 동봉)은 정본 조립기가 책임진다 — 저장 경로가 11개라
      // 자리마다 손으로 적으면 갈린다(실측: pdf·quick이 surface를 넣어 행이 둘로 갈렸다).
      const row = buildVocabRow({
        userId: user.id,
        surface: selectedToken.text,
        base: selectedToken.sep_link || selectedToken.base_form,   // kuromoji 경로·이합사 O 조각
        meaning: selectedToken.meaning,
        pos: selectedToken.pos,
        reading: cardSaveReading({ language: materialLang, headIsBase, headReading, token: selectedToken }), // 영어 기본형 = 사전 읽기 없으면 토큰 IPA(EN-SAVE-IPA-001)
        language: materialLang,
        sourceSentence,
        sourceMaterialId: id,
        grade: g,
      });

      inserted = await upsertViewerVocabulary([row], VOCAB_UPSERT);
      // INSERT가 확인된 행을 즉시 반영한다. 문맥 RPC/undo 조회를 기다리거나 refetch를 추가로 기다리지 않는다.
      insertConfirmedVocabulary(queryClient, user.id, inserted[0]);
      // 다음 복습 · 만기 판정은 그 카드만 서버에서 받아 붙인다(SNAPSHOT-CARDS-001 — 전체 snapshot 다시 받기 대신). 없으면 · 실패하면 전처럼 전체.
      void refreshVocabWordsCards(queryClient, user.id, inserted.map(row => row.id));
      queryClient.invalidateQueries({ queryKey: ['vocab', user?.id] });
      if (saveScopeRef.current === saveScope) { saveCountRef.current += 1; markJustSaved(savedToken.id); }
    } catch (err) {
      if (saveScopeRef.current === saveScope) toast(failureMessage('단어를 추가하지 못했어요.', err), 'error');
      return;
    } finally {
      savingGrade.current.delete(saveKey);
      setPendingGradeSaves(prev => { const next = new Set(prev); next.delete(saveKey); return next; });
    }
    // 부가 저장도 끝까지 확인한다. 실패는 기존 문맥 추가 경로로 재시도하고 안전한 undo만 제공한다.
    if (saveScopeRef.current !== saveScope) return;
    const linked = await attachReadingContext(savedToken);
    const undo = await prepareViewerSaveUndo(supabase, inserted[0], savedSource, linked).catch(() => null);
    if (saveScopeRef.current !== saveScope) return;
    recordActivity(user.id, () => {
      if (saveScopeRef.current === saveScope) refreshProfileAfterActivity(user.id);
    });
    if (gradeAction.current !== action) return;
    const snapshot = undo ? { ...undo, text: savedToken.text } : null;
    lastSaveRef.current = snapshot;
    if (linked || snapshot) toast(<span>「{savedToken.text}{vt("」 단어를 저장했어요")}{snapshot && <ViewerLabelSlot locale={uiLocale} text={<>{vt('되돌리기 ·')} {UNDO_KEY_LABEL}</>}><button type="button" className="btn btn--ghost btn--sm" style={{ pointerEvents: 'auto' }} onClick={() => undoLastSave(snapshot)}>되돌리기 · {UNDO_KEY_LABEL}</button></ViewerLabelSlot>}</span>, 'success', 8000);
  };

  const isDragSelection=dragTokens!==null;
  const classSelection=useMemo(()=>{
    const currentJson=material?.processed_json;
    const selection=studySelection(material,isSheetOpen&&selectedToken?{...selectedToken,meaning:refMeaning||selectedToken.meaning,furigana:headReading||selectedToken.furigana}:null,isDragSelection?leftPanelText:!isSheetOpen?pickedSentence?.text||'':'',tokenRange.range?{first:currentJson?.sequence?.[tokenRange.range.start],last:currentJson?.sequence?.[tokenRange.range.end]}:!isSheetOpen&&pickedSentence?{first:pickedSentence.firstTokenId,last:classSentenceEnd(currentJson,pickedSentence.firstTokenId)}:null);
    // Reanalysis may merge our quote into a larger token. Keep the exact saved
    // text position while that restored selection is active, never the whole token.
    return selection&&isDragSelection&&tokenRange.range&&restoredClassSource?.quote===selection.text?{...selection,source:restoredClassSource}:selection;
  },[material,isSheetOpen,selectedToken,refMeaning,headReading,isDragSelection,leftPanelText,pickedSentence,tokenRange.range,restoredClassSource]);

  if (isLoading) return <div className="page-container"><Spinner message="자료 불러오는 중…" /></div>;
  if (isStudyNote(material)) return <div className="page-container"><Spinner message="개인 노트를 펼치고 있어요…" /></div>;
  if (error?.code === 'LOCAL_MISSING') {
    // 팀 사본이 없다(7일이 지났거나 다른 기기) — 팀 페이지가 다시 받는다. ?team=이 돌아갈 길.
    const teamKey = originalParams.get('team');
    return (
      <div className="page-container" style={{ textAlign: 'center', paddingTop: '80px' }}>
        <h2 style={{ color: 'var(--text-primary)', marginBottom: 8 }}>{vt("사본이 없어요")}</h2>
        <p style={{ color: 'var(--text-secondary)', marginBottom: 20, maxWidth: 400, margin: '0 auto 20px' }}>{vt("이 기기에 받아 둔 사본이 지워졌어요 — 7일이 지났거나 다른 기기예요. 팀 페이지에서 다시 열면 받아요.")}</p>
        <Link href={teamKey ? `/class/${teamKey}` : '/class'} className="btn btn--primary">{vt("팀 페이지로 →")}</Link>
      </div>
    );
  }
  if (guestBookGate && guestBookLoading) return <div className="page-container"><Spinner message="자료 불러오는 중…" /></div>;
  if (guestBookGate && guestBook) {
    return (
      <div className="page-container" style={{ textAlign: 'center', paddingTop: '80px' }}>
        <p style={{ color: 'var(--text-secondary)', marginBottom: 8 }}>{guestBook.title}</p>
        <h2 style={{ color: 'var(--text-primary)', marginBottom: 8 }}>{vt("로그인이 필요해요")}</h2>
        <p style={{ color: 'var(--text-secondary)', maxWidth: 400, margin: '0 auto 20px' }}>{vt("로그인하면 이 장을 읽고 단어를 저장할 수 있어요.")}</p>
        <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
          <Link href={authEntryHref(`/viewer/${id}`)} className="btn btn--primary">{vt("로그인")}</Link>
          <LibraryReturnLink className="btn btn--secondary" guest={guestReader} aria-label={vt(backTarget.label)}><span aria-hidden="true">←</span></LibraryReturnLink>
        </div>
      </div>
    );
  }
  if (error) {
    const isNotFound = error.code === 'NOT_FOUND' || /not.*found|no.*rows|multiple.*rows/i.test(error.message || '');
    return (
      <div className="page-container" style={{ textAlign: 'center', paddingTop: '80px' }}>
        <div style={{ fontSize: '3rem', marginBottom: 12 }}>{isNotFound ? '' : '×'}</div>
        <h2 style={{ color: 'var(--text-primary)', marginBottom: 8 }}>
          {isNotFound ? '자료를 찾을 수 없어요' : '자료를 불러오지 못했어요'}
        </h2>
        <p style={{ color: 'var(--text-secondary)', marginBottom: 20, maxWidth: 400, margin: '0 auto 20px' }}>
          {isNotFound
            ? '이 자료는 삭제됐거나 비공개로 바뀌었을 수 있어요. 연결됐던 단어는 단어장에 그대로 남아 있어요.'
            : friendlyToastMessage(error, '잠시 후 다시 시도해 주세요.')}
        </p>
        <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
          {!isNotFound && <button onClick={() => refetch()} className="btn btn--primary">{vt("다시 시도")}</button>}
          <LibraryReturnLink className="btn btn--secondary" guest={guestReader} aria-label={vt(backTarget.label)}><span aria-hidden="true">←</span></LibraryReturnLink>
        </div>
      </div>
    );
  }

  // 비공개 자료 접근 제어 — 팀 사본(__local)은 암호 뒤 토큰으로 받은 것이라 여기서 막지 않는다.
  // 계정 확인 중(authLoading — 세션 쿠키가 있으면 문서 파싱 뒤 세션 복원, 없으면 손님 확정까지)에는 판정하지 않고 불러오기 골격을 그대로 둔다
  // (PRIVATE-GATE-AUTH-001). 자료가 계정보다 먼저 오면 주인이 「비공개 자료예요」를 약 0.3초 보고, 본문은 그 뒤에야 붙었다
  // (e2e viewer-paged-reader 390 실측 2026-10-24 KST — 병음 칸 폭이 기본값으로 굳은 판의 출발점). 골격에는 제목 · 본문이 없다.
  if (material?.visibility === 'private' && material?.owner_id !== user?.id && !material?.__local) {
    if (authLoading) return <div className="page-container"><Spinner message="자료 불러오는 중…" /></div>;
    return (
      <div className="page-container" style={{ textAlign: 'center', paddingTop: '80px' }}>
        <h2 style={{ color: 'var(--text-primary)', marginBottom: '8px' }}>{vt("비공개 자료예요")}</h2>
        <p style={{ color: 'var(--text-secondary)', marginBottom: '24px' }}>{vt("이 자료는 작성자만 볼 수 있어요.")}</p>
        <LibraryReturnLink className="btn btn--primary" guest={guestReader} aria-label={vt(backTarget.label)}><span aria-hidden="true">←</span></LibraryReturnLink>
      </div>
    );
  }

  if (shouldReadComposerOriginal(material, originalParams)) {
    return <OriginalMaterialReader key={`${material.owner_id}:${material.id}:${material.document_json?.revision || 'original'}`} material={material} />;
  }

  const json = material?.processed_json || { sequence: [], dictionary: {} };
  // The body and Aa preview read the same existing learning records. The preview
  // has no token identifiers or handlers, so it cannot record an encounter/read.
  function tokenDisplayState(token) {
    const isSaved = isTokenSaved(savedWords, token, materialLang);
    const isDue = isSaved && isTokenDue(savedWords, token, materialLang);
    const isKnown = (wordStateHl || pronDisplay === 'unknown') && !!(knownWordSet?.has(normalizeKnownWord(token.text)) || knownWordSet?.has(exclusionWord(token)));
    const highlight = wordStateHl ? wordStateExtraClass(wordStateOf({
      isWord: isWordToken(token), isSaved: isSaved && !isKnown, isDue: isDue && !isKnown, isKnown,
      isMet: !!(metCode && (metWordSet.has(normalizeRefWordKey(metCode, token.base_form)) || metWordSet.has(normalizeRefWordKey(metCode, token.text)) || metWordSet.has(normalizeRefWordKey(metCode, metMainByText.get(token.text))))),
    })) : '';
    return {isSaved: isSaved && !isKnown, isDue: isDue && !isKnown, isKnown, highlight};
  }
  const previewTokens = settingsOpen ? (() => {
    const rangeStart = tokenRange.range ? json.sequence[tokenRange.range.start] : null;
    const line = pickedSentence?.rawIdx ?? Number((rangeStart || selectedToken?.id || json.sequence[0])?.split('_')[1] || 0);
    return json.sequence.filter(key => key.startsWith(`id_${line}_`)).flatMap(key => {
      const token = json.dictionary[key];
      if (!token || token.pos === '개행') return [];
      const state = tokenDisplayState(token);
      return [{...token, previewSaved:state.isSaved, previewDue:state.isDue, previewKnown:state.isKnown, previewHighlight:state.highlight, previewPicked:!!pickedSentence?.tokenIds.includes(key) || !!tokenRange.rangeTokenIds?.has(key)}];
    });
  })() : [];
  const status = material?.processed_json?.status || material?.status;
  const isAnalyzing = (status === 'analyzing' && !isStaleAnalysis) || reanalyzeMutation.isPending;
  // 미분석 — 원문 열람 가능, 분석은 온디맨드. 'idle'은 시드 · 수업판이 쓰는 미분석 표지(seed-starters · classBoard ·
  // bookMeta 기본값)인데 빠져 있어 공개 시리즈 118편이 제목만 있고 본문이 빈 화면이었다(2026-10-17 KST 운영 /viewer/169).
  // 수업 팀 설정 행(isTeamRoot)도 'idle'이지만 자료가 아니다 — 직접 주소로 열어도 「이 챕터 분석하기」를 띄우지 않는다(리뷰 2026-10-17 KST).
  const isPending = !isAnalyzing && !isTeamRoot(material) && (status === 'pending' || status === 'saved' || status === 'idle');
  const isFailed = status === 'failed';
  const isDone = status === 'completed' || status === 'partial';
  const needsRecovery = !passageOf(material) && (isStaleAnalysis || (isDone && missingLineCount > 0));
  // 분석 · 복구 배너 글(LOADING-ANNOUNCE-001 ③) — 보이는 줄과 상시 낭독 영역이 같은 글을 쓴다. 복구 숫자만 낭독 쪽이 약 10%마다 바뀐다.
  // FLOW-ADD-A4: 처음 분석은 지킬 「기존 자료」가 없다 — 그 문구는 이미 분석된 자료의 재분석에만.
  const firstAnalysisRun = !material?.processed_json?.sequence?.length;
  const analyzingLine = reanalyze.committing ? '검증한 분석을 저장하고 있어요…' : reanalyzeMutation.isPending
    ? (firstAnalysisRun ? '본문을 분석하고 있어요…' : '새 분석을 준비하고 있어요. 기존 자료는 그대로 있어요.') : '문단 단위로 분석하고 있어요…';
  const recoveryLine = (completed) => (reanalyze.committing
    ? '검증한 분석을 저장하고 있어요…'
    : reanalyze.recovery
      ? `${reanalyze.recovery.total}곳 중 ${completed}곳을 복구했어요. 기존 내용은 그대로 볼 수 있어요.`
      : reanalyzeMutation.isPending ? '새 분석을 준비하고 있어요. 기존 자료는 그대로 있어요.'
        : missingLineCount > 0 ? `분석이 끝나지 않은 부분이 ${missingLineCount}곳 있어요.` : '분석 결과를 확인하고 마무리할 수 있어요.');
  const recoveryShown = needsRecovery && user?.id === material?.owner_id;
  // 처음 · 전체 분석 진행(FLOW-ADD-B6) — 옛 가져오기 「읽기 도구 준비 중 · n / m줄」과 같은 꼴. 저장 단계(committing)에는 숫자를 붙이지 않는다.
  const analysisProgress = reanalyze.committing ? null : reanalyze.progress;
  // 숫자가 붙으면 줄임표는 뗀다(「분석하고 있어요 · 25 / 50줄」).
  const withCount = (line, done) => (analysisProgress && Number.isFinite(done) ? `${line.replace(/…$/u, '')} · ${done} / ${analysisProgress.total}${vt("줄")}` : line);
  const isCompleted = readingProgress?.is_completed === true;
  const isWordSaved = isTokenSaved(savedWords, selectedToken, materialLang);
  keyHandlersRef.current = {
    addToVocab, gradeInline, undo: undoAny,
    cardOpen: !!selectedToken && isSheetOpen,
    blocked: settingsOpen || sourceEditOpen || isEditingToken || !!reanalyzePanel || showReadingTest || dictationPickerOpen || !!dictationSentence || !!quizState || !!completionModal,
    saveLocked: isWordSaved || saveAnim || selectedExcluded || !wordStateReady || knownPending || exclusionState.mutation.isPending,
    inlineDue: !!user && !selectedExcluded && wordStateReady && !knownPending && !exclusionState.mutation.isPending && isWordSaved && isTokenInlineDue(savedWords, selectedToken, materialLang) && !inlineReviewMutation.isPending,
  };
  const pagedSheetOpen = inspectorOpen || (!!selectedToken && isSheetOpen);
  pagedGuard.current = { dragging: tokenRange.dragging, sheetOpen: pagedSheetOpen, blocked: keyHandlersRef.current.blocked };
  const savedCount = (savedWords.surfaces?.size || 0);

  // 이 자료에서 복습 가능한 단어 수 (현재 로드된 토큰 기준)
  const dueInMaterial = countVocabularyDueInMaterial(savedWords, material);
  const badgesDismissed = badgesDismissedAt !== null && (user ? dueInMaterial : 0) <= badgesDismissedAt;
  const dismissBadges = () => {
    const at = user ? dueInMaterial : 0;
    setBadgesDismissedAt(at);
    try { localStorage.setItem(badgesKey, String(at)); } catch { /* 개인 편의 — 실패해도 이번 화면에서는 닫힌다 */ }
  };

  // 리스트(문장 분석 결과)와 단어 카드는 독립 조각 — 리스트 단어를 탭하면 카드가
  // 리스트 위에 붙는다(② 오너 승인, 팝업 대체). 합성은 아래 rightPanelContent에서.
  const wordListPanel = dragTokens === null ? null : (
    <>
      <div className="pdf-word-list__header" style={{ marginBottom: 10 }}>
        <span className="pdf-word-list__title">{vt("단어 (")}{dragTokens.length})</span>
      </div>
      {dragAnalyzing && <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: 8 }}>{vt("분석 중…")}</div>}
      {!dragAnalyzing && dragTokens.length === 0 && (
        <p className="pdf-word-list__empty" style={{ fontSize: '0.85rem', color: 'var(--text-muted)', margin: 0 }}>
          {vt(dragFailed ? '이 문장의 단어 목록을 만들지 못했어요.' : '이 문장에는 뜻을 보여 줄 단어가 없어요.')} {vt('「문장」 탭에서 단어별 뜻을 볼 수 있어요.')}
        </p>
      )}
      {dragTokens.map((t, i) => {
        const isSaved = savedWords.surfaces?.has(t.text) || savedWords.bases?.has(t.base_form);
        const saveKey = t.base_form || t.text;
        // 🈁 만남 점 — 만났고 아직 담지 않은 말에만(담긴 말은 기존 ✓가 이미 말해준다).
        // 비교는 대조 키(§4.7) — fr 저작형 "la famille"와 토큰 "famille"가 같은 키로 접힌다.
        const isMet = !isSaved && (
          metWordSet.has(normalizeRefWordKey(metCode, t.base_form)) ||
          metWordSet.has(normalizeRefWordKey(metCode, t.text)) ||
          metWordSet.has(normalizeRefWordKey(metCode, metMainByText.get(t.text)))
        );
        return (
          <div key={i} className={`pdf-word-item ${isSaved ? 'pdf-word-item--saved' : ''}`}>
            <span className="pdf-word-item__text" onClick={() => handleListWordClick(t)}>
              {isMet && (
                <span
                  title={vt("월드에서 만난 말")} aria-label={vt("월드에서 만난 말")}
                  style={{ color: 'var(--text-muted)', marginRight: 3, fontWeight: 600 }}
                >·</span>
              )}
              {t.text}
              {t.furigana && <span className="pdf-word-item__reading">{displayReading(t.furigana, materialLang)}</span>}
            </span>
            <span className="pdf-word-item__meaning" onClick={() => handleListWordClick(t)}>{materialLang !== 'Korean' || (t.meaningLocale || t.explanationLocale || 'ko') === effectiveExplanationLocale ? t.meaning : ''}</span>
            {user && learningStorageSupported && koreanSaveReady(t) && (
              <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                {isSaved ? <SaveContextButton key={`${id}:${saveKey}:${leftPanelText}:${materialLang === 'Korean' ? `${effectiveExplanationLocale}:${readingContextSource(t)?.sourceRevision}` : ''}`} label={vt("문맥 추가")}
                  word={contextWord(t)} source={readingContextSource(t)} /> : (
                  <button className="pdf-word-item__save" disabled={inlineSaving[saveKey]}
                    onClick={() => saveInlineVocabulary(t)}>{inlineSaving[saveKey] ? '…' : '★'}</button>
                )}
                <button className="pdf-word-item__save pdf-word-item__dismiss"
                  onClick={() => {
                    setDragTokens(prev => prev?.filter((_, idx) => idx !== i) || null);
                    toast(`"${t.text}" 제거`, 'info');
                  }}>✕</button>
              </div>
            )}
          </div>
        );
      })}
    </>
  );

  // ── AE-R1 단어창 골격(VIEWER-V2-ROUNDS-001 §2·§3 · 설계서 docs/manabi-viewer-v2-ae-r1.md §2·§8 PR②) ──
  // 첫 화면(T0, 네트워크 0) = 문장 줄 · 칩 줄 · 표제어(병음 위 · 훈음 아래) · 이 문장 뜻 · 하단. 그 아래는 늦게 와도
  // 위쪽을 밀지 않는다. 일반 모드 단어 탭에는 접힘(details·aria-expanded=false)이 없다. 수업 모드는 수업 전용
  // 버튼·뜻 출처·접힘·runSelectionAnalysis 경로를 지금대로 두고 공통 배치(문장 줄·칩·표제어·뜻)만 같이 바뀐다(정본 §0.2).
  // 문장 줄: 누른 토큰이 든 한 문장, 누른 자리만 칠한다(3줄 예산 밖은 앞뒤 …, 안전망 CSS line-clamp).
  // 첫 화면 우선(AE-R3 PR② — 메인 세션 결정 10-08, AE-R1 PR② 합격 계약): 표제어·이 문장 뜻 줄·하단이 시트 첫 화면에 다 보여야 한다.
  // 자형 열이 뜻 줄을 본문 밖으로 밀면(ViewerGlyphColumn이 잰다) 1단계 = 문장 줄 2줄 예산, 2단계 = 자형 표를 뜻 줄 아래로
  // (표제어 옆에는 正 한 칸만). 카드마다 오르기만 하고, 다른 단어를 열면 0으로 돌아간다.
  const cardSentence = selectedToken && isSheetOpen ? cardSentenceOf(selectedToken, glyphStep >= 1) : null;
  // 사전 뜻 목록(B안 · 표시만 — 줄을 눌러 이 자리 뜻으로 교정하는 것은 PR ③): 사전 행(≤3) + refVocab, 정규화로 합치고
  // 이 문장 뜻과 같은 줄을 칠한다. 「AI」 표시는 없다(오너 결정 2026-10-07 23:45 KST — Q4).
  const senseGroups = selectedToken && isSheetOpen ? buildSenseList({ dictEntry: editDictEntry, refWord: refVocab?.word, token: selectedToken, language: materialLang, reading: headReading }) : [];
  // 하단 저장 줄의 다음 복습 — savedWords projection(추가 조회 0). FSRS 코호트가 복습 시점이면 「복습 차례」(Q7:
  // 뷰어 인라인 평가를 넓히지 않는다 — 학습 기록 경로 무변경).
  const selectedSavedRow = user && isWordSaved ? findSavedVocab(savedWords, selectedToken, materialLang) : null;
  const nextReview = selectedSavedRow ? nextReviewForSavedWord(savedWords, selectedSavedRow, { locale: uiLocale }) : null;
  // 자형 열(正 · 日, AE-R3 PR② — 정본 §6 · 설계서 §2·§3): 표제어(기본형) · 정체 표 · 사전 행(日 판정) · 일본어 표기 표.
  // 日 줄은 확인된 표기만 — 글자 변환(toJaForm) 폴백은 확인되지 않은 꼴이라 올리지 않는다(메인 세션 결정 10-08, 설계서 §3.2).
  const glyph = materialLang === 'Chinese' && selectedToken && isSheetOpen ? glyphRows({ word: headText, tradTable: hanjaTradTable, dictEntry: editDictEntry, jaTable: jaWordsTable }) : NO_GLYPH;
  // 훈음 표(한자 대조 켬)가 아직 없으면 루비 줄 높이를 먼저 잡는다(설계서 §5.2 — 표는 자료를 열 때 받는다).
  const hunPending = materialLang === 'Chinese' && showHanjaKo && !(hanjaKoTable && hanjaHunTable && hanjaTradTable);
  // 기본형 표제어 읽기가 아직 오지 않았으면 루비 자리(line-height 1.9)를 비워 둔다 — 조회 뒤 읽기가 없을 때만 noruby.
  const headReadingPending = headIsBase && !dictFetched && !dictError;
  // Q1: 단어 탭의 「번역」 버튼 대신 [문장] 탭을 누르면 그 문장을 기존 번역 전용 경로로 연다(경로·캐시·AI 조건 동일).
  // AE-R2 PR ②: 문장은 막대와 같은 정리(canonicalSentence)라 카드·막대·선처리가 같은 키를 쓴다. 누르는 즉시 같은 키로
  // 시작한다(0.3초 대기 없음) — 선처리가 끝났으면 바로 읽고, 진행 중이면 합류한다. 측정은 열린 순간의 상태만 센다.
  const openSentenceTranslation = () => {
    if (classStudyActive || !selectedToken || !isSheetOpen || senseReviewOpen) return; // 목록이 열려 있으면 [문장] 탭 = 그 목록
    const sentence = canonicalSentence(ctxSentenceOf(selectedToken));
    if (!sentence || (sentence === leftPanelText && (leftPanelLoading || leftPanelResult))) return;
    const key = peekSentenceTranslationKey(cacheScope, sentence);
    const ready = sentenceBookMeaningOf(sentence) ? 'book' : classifySentenceOpen(key ? queryClient.getQueryState([SENTENCE_TX_QUERY, key]) : null);
    sentenceTxStats.open({ key, ready });
    cardSentenceOpen.current = { sentence, at: Date.now() };
    runSelectedSentence(sentence, true);
  };
  // AE-R1 PR③ 사전 뜻 줄 → 「이 자리 뜻」 교정(정본 §2.1 · 설계서 §3.4). 쓰기는 TokenEditPanel과 같은 correctTokenMutation
  // (processed_json + token_corrections 이력) 하나 — 전역 승격(promoteCorrection)·단어장·FSRS는 건드리지 않는다(정본 §0.2).
  // 누른 줄이 「문맥상」 줄(버튼 아님)로 바뀌므로 포커스를 잃지 않게 되돌리기 버튼으로, 되돌린 뒤에는 그 줄로 옮긴다.
  const focusInCard = (selector) => requestAnimationFrame(() => [...document.querySelectorAll(`#inspector-word ${selector}`)].find((el) => el.getClientRects().length)?.focus({ preventScroll: true }));
  const senseBusy = correctTokenMutation.isPending;
  const chooseSense = (item) => {
    if (!senseEditable || senseBusy || !legacyTokenEditingAllowedRef.current) return;
    const corrections = senseCorrectionFor(selectedToken, editDictEntry, item.meaning);
    if (!corrections) return;
    const before = revertCorrections(selectedToken, corrections);
    const tokenId = selectedToken.id;
    holdSensesInPlace();
    correctTokenMutation.mutate(
      { tokenId: selectedToken.id, corrections, quiet: true },
      { onSuccess: () => { setSenseUndo({ tokenId, before, corrections }); focusInCard('.reader-card-sense-undo button'); }, onError: () => { senseHold.current = null; } }
    );
  };
  const undoSense = () => {
    if (!senseUndo || senseUndo.tokenId !== selectedToken?.id || senseBusy) return;
    const chosen = senseUndo.corrections.meaning;
    holdSensesInPlace();
    correctTokenMutation.mutate(
      { tokenId: senseUndo.tokenId, corrections: senseUndo.before, quiet: true },
      { onSuccess: () => { setSenseUndo(null); focusInCard(`.reader-card-sense__pick[data-meaning="${CSS.escape(chosen || '')}"]`); }, onError: () => { senseHold.current = null; } }
    );
  };
  // ── AD-R3 PR③ 「이 자료」 묶기·나누기 진입점(설계서 §6.1 · §4.4 · Q4 · §12.2) ──
  // 소유자(canEditToken) · 중·일·영 · 수업 사본(source_ref·기기 사본)·구간 학습(passage)·수업 모드 제외 · 분석 완료 · 재분석 중 아님.
  // 한국어는 어절 칼선 오너 결정 전이라 메뉴·드래그 항목 자체가 없다(legacyTokenEditingAllowed 포함).
  // 흐름 모듈(boundaryFlow)을 받기 전에는 문맥이 없어(null) 아래 진입 판정이 모두 거짓이다.
  const { boundaryTokenOrigin, boundaryUndoValid, pendingBoundaryRows, planBoundaryMerge, planBoundarySplit, planNeighborMerge, splitPreview,
    koreanSplitPreview, planKoreanSplit } = boundaryFlow || {};
  const boundaryCtx = boundaryFlow && boundaryEditContext(material, { userId: user?.id, classMode: classStudyActive, passage: !!passageOf(material) });
  const boundaryAllowed = canEditToken && legacyTokenEditingAllowed && boundaryEntryAllowed(boundaryCtx) && isDone
    && !material?.__offline && !reanalyzeMutation.isPending;
  const boundaryBusy = boundaryMutation.isPending;
  // AD-R3 §7.5 한국어 나누기(오너 B안 2026-10-09) — 어절 안 나누기만, 같은 권한 조건(소유자 · 사본/구간/수업 모드 제외 · 분석 완료 ·
  // 재분석 중 아님). 형태 분석이 지금 설명 언어로 있고 형태소가 둘 이상일 때만 ⋯ 「나누기」. 어절을 넘는 묶기(드래그 · 옆 단어와 묶기)는 없다.
  const koreanSplitAllowed = materialLang === 'Korean' && canEditToken && koreanSplitEntryAllowed(boundaryCtx) && isDone
    && !material?.__offline && !reanalyzeMutation.isPending;
  koreanSplitAllowedRef.current = koreanSplitAllowed;
  const koreanCardTokenId = koreanSplitAllowed && selectedToken?.id && isSheetOpen ? selectedToken.id : null;
  const koreanPlan = koreanCardTokenId ? planKoreanSplit(material, koreanCardTokenId, boundaryCtx, { locale: effectiveExplanationLocale }) : null;
  const koreanMenuShown = !!koreanPlan && (koreanPlan.ok || koreanPlan.reason === 'no_literal_cut');
  const koreanPiece = koreanCardTokenId ? koreanBoundaryPiece(json, koreanCardTokenId) : null;
  const renderKoreanBoundaryCard = () => {
    const panel = boundaryPanel?.tokenId === koreanCardTokenId && boundaryPanel.kind === 'split' ? boundaryPanel : null;
    const undoShown = boundaryUndo?.tokenId === koreanCardTokenId && boundaryUndoValid(json, boundaryUndo.undo);
    const restore = koreanPiece ? { line: koreanPiece.record.line, start: koreanPiece.record.start, end: koreanPiece.record.end, cuts: [] } : null;
    return <>
      {restore && <p className="reader-card-boundary"><span>{vt('나눈 조각')}</span>{' · '}<button type="button" className="btn btn--ghost btn--sm"
        disabled={boundaryBusy} onClick={() => boundaryMutation.mutate({ request: restore })}>{vt('원래대로')}</button></p>}
      {undoShown && <p className="reader-card-boundary-undo"><span role="status">{vt(boundaryUndo.kind === 'restore' ? '원래대로 했어요' : '나눴어요')}</span>{' · '}<button type="button"
        className="btn btn--ghost btn--sm" disabled={boundaryBusy} onClick={() => boundaryMutation.mutate({ undo: boundaryUndo.undo })}>{vt('되돌리기')}</button></p>}
      {panel && koreanPlan && <BoundarySplitPanel key={`ko-split:${koreanCardTokenId}`} plan={koreanPlan} reasonText={koreanPlan.ok ? null : boundaryReasonMessage(koreanPlan.reason)}
        note={koreanPlan.ok ? null : koreanFormulaText(koreanPlan.formula)} initialCuts={koreanPlan.ok ? koreanPlan.initialCuts : []}
        preview={cuts => splitPreview(koreanPlan, cuts)}
        glosses={cuts => koreanSplitPreview(koreanPlan, cuts).map(piece => ({ text: piece.text, lang: piece.formula ? undefined : effectiveExplanationLocale,
          note: piece.formula ? koreanFormulaTail(piece.formula) : piece.morphemes.map(m => m.function).filter(Boolean).join(' · ') }))}
        busy={boundaryBusy} contentLang={contentLangTag} vt={vt}
        onConfirm={cuts => boundaryMutation.mutate({ request: { line: koreanPlan.line, start: koreanPlan.start, end: koreanPlan.end, cuts } })} onCancel={() => setBoundaryPanel(null)} />}
    </>;
  };
  const boundarySavedParts = (tokenIds) => [...new Set((tokenIds || []).map(tid => json.dictionary?.[tid]).filter(t => t && isTokenSaved(savedWords, t, materialLang)).map(t => t.text))];
  const openBoundaryPanel = (panel) => { setIsEditingToken(false); setBoundaryPanel(panel); };
  // 드래그 「한 단어로 묶기」 — [문장] 탭 원문 줄 아래(목업). 드래그 동작·번역 경로는 그대로, 버튼 하나만 더한다.
  const dragRange = boundaryAllowed && tokenRange.range && !tokenRange.dragging ? tokenRange.range : null;
  const dragKey = dragRange ? `${dragRange.start}:${dragRange.end}` : '';
  const dragPlan = dragRange ? planBoundaryMerge(material, dragRange.start, dragRange.end, boundaryCtx) : null;
  const boundaryMergeBlock = dragPlan && !boundaryReasonHidden(dragPlan.reason) ? (
    boundaryPanel?.kind === 'drag' && boundaryPanel.key === dragKey
      ? <BoundaryMergeConfirm key={dragKey} plan={dragPlan} savedWords={boundarySavedParts(dragPlan.ids)} busy={boundaryBusy} contentLang={contentLangTag} vt={vt}
        onConfirm={() => boundaryMutation.mutate({ request: dragPlan.request })} onCancel={() => setBoundaryPanel(null)} />
      : <BoundaryMergeRow plan={dragPlan} reasonText={dragPlan.ok ? null : boundaryReasonMessage(dragPlan.reason)} vt={vt}
        onStart={() => setBoundaryPanel({ kind: 'drag', key: dragKey })} />
  ) : null;
  // 카드: 「직접 묶은 단어 · [나누기]」(Q1) · 「묶었어요/나눴어요 · [되돌리기]」 · ⋯ 패널(옆 단어와 묶기 · 나누기).
  const cardTokenId = boundaryAllowed && selectedToken?.id && isSheetOpen ? selectedToken.id : null;
  const boundaryOrigin = cardTokenId ? boundaryTokenOrigin(json, cardTokenId) : null;
  const boundaryUndoShown = !!cardTokenId && boundaryUndo?.tokenId === cardTokenId && boundaryUndoValid(json, boundaryUndo.undo);
  const renderBoundaryCard = () => {
    if (koreanCardTokenId) return renderKoreanBoundaryCard();
    if (!cardTokenId) return null;
    const panel = boundaryPanel?.tokenId === cardTokenId ? boundaryPanel : null;
    let panelNode = null;
    if (panel?.kind === 'split') {
      const plan = planBoundarySplit(material, cardTokenId, boundaryCtx);
      panelNode = <BoundarySplitPanel key={`split:${cardTokenId}`} plan={plan} reasonText={plan.ok ? null : boundaryReasonMessage(plan.reason)}
        preview={cuts => splitPreview(plan, cuts)} busy={boundaryBusy} contentLang={contentLangTag} vt={vt}
        onConfirm={cuts => boundaryMutation.mutate({ request: { line: plan.line, start: plan.start, end: plan.end, cuts } })} onCancel={() => setBoundaryPanel(null)} />;
    } else if (panel?.kind === 'neighbor') {
      const plans = planNeighborMerge(material, cardTokenId, boundaryCtx);
      const side = panel.side || (plans.next.ok || !plans.prev.ok ? 'next' : 'prev');
      const plan = plans[side];
      const reason = plan.ok ? null : boundaryReasonMessage(plan.reason === 'no_neighbor' && side === 'next' && plans.prev.reason !== 'no_neighbor' ? plans.prev.reason : plan.reason);
      panelNode = <BoundaryMergeConfirm key={`neighbor:${cardTokenId}`} plan={plan} reasonText={reason} busy={boundaryBusy} contentLang={contentLangTag} vt={vt}
        choice={plans.prev.ok || plans.next.ok ? { value: side, prev: plans.prev.ok, next: plans.next.ok, onChange: value => setBoundaryPanel({ ...panel, side: value }) } : null}
        savedWords={plan.ok ? boundarySavedParts(plan.ids) : []}
        onConfirm={() => plan.ok && boundaryMutation.mutate({ request: plan.request })} onCancel={() => setBoundaryPanel(null)} />;
    }
    return <>
      {boundaryOrigin === 'merged' && <p className="reader-card-boundary"><span>{vt('직접 묶은 단어')}</span>{' · '}<button type="button" className="btn btn--ghost btn--sm"
        disabled={boundaryBusy} onClick={() => openBoundaryPanel({ kind: 'split', tokenId: cardTokenId })}>{vt('나누기')}</button></p>}
      {boundaryUndoShown && <p className="reader-card-boundary-undo"><span role="status">{vt(boundaryUndo.kind === 'merge' ? '묶었어요' : '나눴어요')}</span>{' · '}<button type="button"
        className="btn btn--ghost btn--sm" disabled={boundaryBusy} onClick={() => boundaryMutation.mutate({ undo: boundaryUndo.undo })}>{vt('되돌리기')}</button></p>}
      {panelNode}
    </>;
  };
  const boundaryPendingRows = boundaryPendingOpen && canEditToken && boundaryFlow && (legacyTokenEditingAllowed || materialLang === 'Korean') ? pendingBoundaryRows(material) : [];
  const boundaryPendingContent = boundaryPendingRows.length ? <BoundaryPendingList rows={boundaryPendingRows} contentLang={contentLangTag} vt={vt} /> : null;
  // 머리줄 ⋯ = 분석 고치기(정본 §2). 「뜻·발음 수정」 + AD-R3 「옆 단어와 묶기」·「나누기」(이 자료 소유자 · 중·일·영). 고칠 것이 없으면 ⋯도 없다.
  const sheetMenu = senseEditable && selectedToken && isSheetOpen ? {
    label: vt('분석 고치기'),
    items: [{ id: 'edit', label: vt('뜻·발음 수정'), onSelect: openTokenEditing },
      ...(cardTokenId ? [
        { id: 'merge-neighbor', label: vt('옆 단어와 묶기'), onSelect: () => openBoundaryPanel({ kind: 'neighbor', tokenId: cardTokenId, side: null }) },
        { id: 'split', label: vt('나누기'), onSelect: () => openBoundaryPanel({ kind: 'split', tokenId: cardTokenId }) },
      ] : [])],
  } : koreanMenuShown ? {
    // 한국어(§7.5): 뜻·발음 수정·옆 단어와 묶기 없이 「나누기」 하나.
    label: vt('분석 고치기'),
    items: [{ id: 'split', label: vt('나누기'), onSelect: () => openBoundaryPanel({ kind: 'split', tokenId: koreanCardTokenId }) }],
  } : null;
  // AD-R4 PR③ 「뜻 확인 필요 N개 [보기]」 — 자료 소유자(고칠 수 있는 사람)만, N>0일 때만, 분석이 끝난 뒤(§6.1).
  // 권한은 사전 뜻 줄 교정(senseEditable)과 같은 판정이고, 수업 모드에서는 숨긴다(§13). 구간 학습(passage)은 교정 RPC가
  // 표식을 지울 수 없어(토큰 || 교정 병합) 제외한다. 열람자에게는 줄·목록이 없고 카드 ⓘ만 보인다.
  const senseReviewAllowed = canEditToken && legacyTokenEditingAllowed && learningStorageSupported && !classStudyActive
    && (materialLang === 'Chinese' || (materialLang === 'Japanese' && canonicalLiteratureLocked)) && isDone && !passageOf(material);
  const senseReviewShown = senseReviewAllowed && senseReviewList.length > 0 && senseReviewDismissed !== senseReviewKey;
  const openSenseReview = () => {
    if (!senseReviewAllowed || !senseReviewList.length) return;
    setBoundaryPendingOpen(false);
    setSuggestConfirm(null);
    setSenseReviewIds(senseReviewList.map((item) => (isBoundarySuggestion(item) ? { ...item, sentence: boundarySuggestSentence(item) } : item.id)));
    setSenseReviewDictFailed('');
    setSentenceTabSignal(s => s + 1);
  };
  // 목록 교정 = 카드 사전 뜻 줄 교정과 같은 규칙(senseCorrectionFor)·같은 쓰기(correctTokenMutation, quiet) 한 번.
  // 표식 삭제는 그 mutation 안(applyTokenCorrections)에서. 전역 승격·단어장·FSRS·사전 쓰기 0(§7).
  const chooseReviewSense = (row, meaning) => {
    if (!senseReviewAllowed || senseBusy || !legacyTokenEditingAllowedRef.current) return;
    const corrections = senseCorrectionFor(row.token, row.dictEntry, meaning);
    if (!corrections) return;
    correctTokenMutation.mutate({ tokenId: row.id, corrections, quiet: true });
  };
  // [이대로 둘게요] = 지금 뜻을 확정 교정으로 저장(§6.2) — 같은 mutation이라 이력이 남고 재분석 때 이 뜻이 보존된다.
  const keepReviewSense = (row) => {
    if (!senseReviewAllowed || senseBusy || !legacyTokenEditingAllowedRef.current) return;
    const corrections = keepSenseCorrection(row.token);
    if (!corrections) return;
    correctTokenMutation.mutate({ tokenId: row.id, corrections, quiet: true });
  };
  const senseReviewRows = senseReviewTokens.map((token) => {
    const key = tokenDictKeyOf(token);
    const query = senseReviewDict[senseReviewDictKeys.indexOf(key)];
    const dictEntry = query?.data;
    const pending = dictEntry === undefined && senseReviewDictFailed !== senseReviewDictSignature;
    return { id: token.id, token, dictEntry: dictEntry ?? null, sentence: cardSentenceOf(token),
      options: pending ? null : senseReviewOptions(dictEntry ?? null, token, materialLang), resolved: !needsMeaningCheck(token) };
  });
  // ── AD-R4 PR④ 경계 후보 줄(설계서 §6.2) — [묶기]는 그 자리에서 AD-R3 확인 줄(planBoundaryMerge → boundaryMutation → commitBoundaryEdit,
  // 새 쓰기 경로 0), [아니요]는 boundaryDismissMutation. [묶기]를 열 수 있는 조건은 AD-R3 진입점과 같다(boundaryAllowed).
  const boundarySuggestSentence = (item) => {
    const found = cardSentenceOf(item.token);
    if (!found || found.term !== item.parts[0] || !found.after.startsWith(item.parts[1])) return null;
    return { before: found.before, after: found.after.slice(item.parts[1].length) };
  };
  const liveSuggestions = new Set(senseReviewList.filter(isBoundarySuggestion).map((item) => `${item.id}|${item.form}`));
  const dismissedSuggestions = dismissedBoundaryForms(material?.processed_json);
  const suggestBusy = boundaryMutation.isPending || boundaryDismissMutation.isPending;
  const planSuggestedMerge = (snap) => {
    const sequence = json.sequence || [];
    const start = sequence.indexOf(snap.tokenId);
    return start >= 0 && sequence[start + 1] === snap.nextId ? planBoundaryMerge(material, start, start + 1, boundaryCtx) : { ok: false, reason: 'invalid_range' };
  };
  const boundarySuggestRow = (snap) => {
    const active = liveSuggestions.has(`${snap.id}|${snap.form}`);
    const plan = active && boundaryAllowed && suggestConfirm === snap.id ? planSuggestedMerge(snap) : null;
    return {
      ...snap, active, dismissed: dismissedSuggestions.has(snap.form), joinable: boundaryAllowed,
      confirm: plan ? <BoundaryMergeConfirm key={`suggest:${snap.id}`} plan={plan} reasonText={plan.ok ? null : boundaryReasonMessage(plan.reason)}
        savedWords={plan.ok ? boundarySavedParts(plan.ids) : []} busy={suggestBusy} contentLang={contentLangTag} vt={vt}
        onConfirm={() => plan.ok && boundaryMutation.mutate({ request: plan.request })} onCancel={() => setSuggestConfirm(null)} /> : null,
    };
  };
  const joinSuggestion = (row) => { if (boundaryAllowed && !suggestBusy) setSuggestConfirm(row.id); };
  const dismissSuggestion = (row) => { if (canEditToken && !suggestBusy) boundaryDismissMutation.mutate(row.form); };
  const senseReviewRowById = new Map(senseReviewRows.map((row) => [row.id, row]));
  const senseReviewAllRows = (senseReviewIds || []).map((entry) => (typeof entry === 'string' ? senseReviewRowById.get(entry) : boundarySuggestRow(entry))).filter(Boolean);
  const senseReviewContent = senseReviewOpen && senseReviewAllowed ? (
    <ViewerSenseReview rows={senseReviewAllRows} remaining={senseReviewList.length} busy={senseBusy}
      onChoose={chooseReviewSense} onKeep={keepReviewSense} onJoin={joinSuggestion} onDismiss={dismissSuggestion} boundaryBusy={suggestBusy}
      contentLang={contentLangTag} vt={vt} />
  ) : null;
  // 수업 모드는 수업 전용 버튼과 경로(runSelectionAnalysis)를 지금대로 둔다(정본 §0.2).
  const renderClassSentenceAction = () => (
    ctxSentenceOf(selectedToken) ? <div className="word-detail-card__actrow reader-card-class-actions">
      <button className="btn btn--ghost btn--sm" aria-label={vt("문장 번역")} title={vt("문장 번역")} onClick={()=>{setSentenceTabSignal(s=>s+1);runSelectionAnalysis(ctxSentenceOf(selectedToken));}}>{vt("번역")}</button>
    </div> : null
  );
  const renderWordDetailCard = (classAction=null,classMeaning=null) => !selectedToken || !isSheetOpen ? null : (
    // 글자 카드(일본어 char-inspect)가 열려 있으면 Esc는 글자 카드만 닫는다 — 단어창 전체가 닫혔다(뷰어 점검 2026-10-23).
    <div key={selectedToken.id||selectedToken.text} tabIndex={-1} className={`word-detail-card${dragTokens !== null ? ' word-detail-card--above-list' : ''}`}
      onKeyDown={e => { if (e.key === 'Escape' && inspectChar) { e.preventDefault(); e.stopPropagation(); setInspectChar(null); } }}>
      <div className="reader-card-body">
      {cardSentence && <p className="reader-card-sentence" data-tight={glyphStep >= 1 || undefined} lang={contentLangTag} key={`sentence:${selectedToken.id||selectedToken.text}`}>{cardSentence.before}{cardSentence.term && <mark className="reader-card-sentence__term">{cardSentence.term}</mark>}{cardSentence.after}</p>}
      <div className="word-detail-card__actions">
        <div className="word-detail-card__meta">
          <span className="reader-card-tag"><TokenPosLabel token={selectedToken} naAdjective={jaNaHead} sahen={jaSahenHead} /></span>
          {/* 기본형은 표제어가 보여 준다(R R2) — 「품사 · 기본형」이 겸류 구분자와 같은 모양이라
              품사 오염으로 읽히던 중의성 소멸. 사전 읽기가 없어 표제어가 폴백일 때만 라벨 텍스트. */}
          {/* 가나로 쓴 낱말이 그 한자의 읽기면 같은 칩 자리에 「한자 표기」(JA-KANJI-A-MOCK-001 ③-b) — 활용형은 「기본형」 그대로. */}
          {jaKanaSpelling
            ? <ViewerLabelSlot locale={uiLocale} text={vt('한자 표기')}><span className="word-detail-card__base">한자 표기</span></ViewerLabelSlot>
            : <ViewerLabelSlot locale={uiLocale} text={vt('기본형')}>{headFallback && <span className="word-detail-card__base">기본형</span>}</ViewerLabelSlot>}
          {materialLang === 'Korean' && selectedToken.text !== headText && <span lang="ko">{selectedToken.text} → {headText}</span>}
          {hskLevelLabel && <span className="word-detail-card__level">{hskLevelLabel}</span>}
        </div>
        {/* 듣기는 칩 줄 끝(정본 §2.1 칩 줄 — 44px 누름 영역). 수업 모드는 판서 단어 옆 듣기를 그대로 쓴다. */}
        {!classStudyActive && ttsSupported && <button className="word-detail-card__speak" onClick={() => speak(headText, materialLang, { ...ttsOptsFor(ttsRate), preferBrowser: true })} aria-label="발음 듣기" {...(uiLocale === 'ko' ? {} : {'aria-label': vt('발음 듣기')})} title={vt("발음 듣기")} data-icon-action><ActionIcon name="audio"/></button>}
      </div>
      {classStudyActive?<div className="reader-teaching-word"><TeachingWord entry={{text:headText,reading:headReading,meaning:classMeaning?.meaning??refMeaning??selectedToken.meaning??''}} language={materialLang} display={teachingDisplay} onChar={(ch,index)=>toggleInspectChar(ch,`teaching:${index}`,null)}/><div className="reader-teaching-actions"><details><summary>{vt("표시")}</summary><WordDisplayControls language={materialLang} value={teachingDisplay} onChange={setTeachingDisplay}/></details>{ttsSupported&&<button className="word-detail-card__speak" onClick={()=>speak(headText,materialLang,ttsOptsFor(ttsRate))} aria-label={vt("발음 듣기")} title={vt("발음 듣기")} data-icon-action><ActionIcon name="audio"/></button>}{canEditToken&&selectedToken.id&&!classMeaning&&legacyTokenEditingAllowed&&<button className="word-detail-card__edit" aria-label={vt("뜻·발음 수정")} onClick={toggleTokenEditing}><ActionIcon name="edit"/></button>}</div></div>:<div className="reader-card-headword">
      <div className="reader-card-lexeme">
      {(() => {
        // ① 폭맞춤 확대(오너 승인): CJK는 1em 격자라 크기 = 100cqi ÷ fitDivisor가 CSS
        // 수식으로 성립(.word-fit — 측정 JS 없음). 라틴 자료는 기존 크기 유지.
        // ④ 글자 탐색: 한자만 탭 대상 — zh는 seg가 글자 단위라 병음도 그 글자 것이다.
        // 붙여 쓴 병음(túshūguǎn)도 글자마다 한 음절로 나눠 글자 칸 하나 = 병음 · 글자(· 훈음) 한 열로 맞춘다 — 훈음과 무관하게 늘(뷰어 점검 E1, 오너 승인 2026-10-23 KST).
        const hunCells = hanjaHunOf(headText);
        const perCharPy = headReading ? pinyinPerChar(headText, headReading) : null;
        const rubySegs = perCharPy ? splitRuby(headText, perCharPy) : headReading ? splitRuby(headText, headReading, headIsBase ? undefined : selectedToken?.base_form) : null;
        let at = 0; // 표제어 안 코드포인트 위치 — 탭한 구간(headPicked) 강조용
        if (!isFitLang(materialLang)) {
          return (
            <div lang={contentLangTag} style={{ fontSize: '1.5rem', fontWeight: 600, lineHeight: 1.3 }}>
              {rubySegs
                ? rubySegs.map((seg, i) =>
                    seg.kanji ? <ruby key={i}>{seg.kanji}<rt className={seg.pinyin ? ['pinyin-text', showToneColors && pinyinToneClass(seg.reading)].filter(Boolean).join(' ') : undefined} style={{ fontSize: '0.45em', color: showToneColors && seg.pinyin ? undefined : 'var(--primary-light)' }}>{seg.reading}</rt></ruby> : <span key={i}>{seg.plain}</span>
                  )
                : headText}
            </div>
          );
        }
        // 훈음 루비(정본 §2.1 표제어 덩어리, AE-R1): 한자 아래 셀 — 표제어(기본형) 글자 기준, R0+ 정체 조회(hunRubyCells →
        // hanjaReadingsOf). 셀이 글자 칸보다 넓으면 그 칸만 벌리고(--hun-n), 그래도 넘치면 훈/음 두 줄. 별도 훈음 목록은 없다.
        const hunAt = (i) => hunCells?.[i] || null;
        const column = (key, glyph, cells) => <span key={key} className="word-fit__col">{glyph}<span className="word-fit__hunrow">{cells}</span></span>;
        const isPickedAt = (i) => !!headPicked && i >= headPicked[0] && i < headPicked[1];
        // data-glyph-i = 표제어 안 코드포인트 순번 — 자형 열 안 2 표가 이 자리를 재서 칸을 맞춘다(AE-R3).
        const charSpan = (ch, key, reading, i) => isInspectableChar(ch) ? (
          <span
            key={key}
            data-glyph-i={i}
            data-inspect-key={key}
            role="button"
            tabIndex={0}
            aria-haspopup={hanjaPopoverMode ? 'dialog' : undefined}
            aria-expanded={inspectChar?.key === key}
            className={`word-fit__char${inspectChar?.key === key ? ' word-fit__char--active' : ''}${isPickedAt(i) ? ' word-fit__char--picked' : ''}`}
            title={vt("글자 정보")}
            onClick={() => toggleInspectChar(ch, key, reading)}
            onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), toggleInspectChar(ch, key, reading))}
          >{ch}</span>
        ) : <span key={key} data-glyph-i={i} className={isPickedAt(i) ? 'word-fit__char--picked' : undefined}>{ch}</span>;
        // 긴 표제어(E2): 반 자리 칸 앞에 숨은 나눔표를 둔다 — 줄여도 넘칠 때만 fitLongHeadword가 켠다(data-split).
        const splitAt = longHeadSplitAt([...headText].length);
        const starts = [];
        const withHeadBreak = (items) => {
          // 글자 칸 시작 자리 — 루비 조각이면 조각마다 모은 starts, 읽기 없는 표제어면 글자 하나가 한 칸.
          const k = splitAt > 0 ? (starts.length ? starts : items.map((_, j) => j)).findIndex((s) => s >= splitAt) : -1;
          return k > 0 ? [...items.slice(0, k), <span key="head-break" className="word-fit__break" aria-hidden="true" />, ...items.slice(k)] : items;
        };
        return (
          <div className="word-fit-wrap">
            <div
              className={`word-fit${rubySegs || headReadingPending ? '' : ' word-fit--noruby'}${hunCells ? ' word-fit--hun' : hunPending ? ' word-fit--hun-reserved' : ''}`}
              lang={contentLangTag}
              style={{ '--fit-n': fitDivisor(headText, headReading, materialLang) }}
              data-long={splitAt > 0 ? '' : undefined}
              ref={splitAt > 0 ? setLongHead : undefined}
            >
              <span className="surface">
                {withHeadBreak(rubySegs
                  ? rubySegs.map((seg, i) => {
                      starts.push(at);
                      if (!seg.kanji) return <span key={i}>{[...seg.plain].map((ch, j) => { const n = at++; const glyph = charSpan(ch, `${i}:${j}`, null, n); return hunCells ? column(`${i}:${j}`, glyph, <HunCell cell={hunAt(n)} />) : glyph; })}</span>;
                      const chars = [...seg.kanji];
                      // 分散配置(JLReq) — 요미가 본체보다 길면 CSS가 **본체 글자를 벌린다**.
                      // 넘기는 것은 요미 글자수뿐이고 폭 계산(× 0.5em)은 CSS가 한다
                      // (`--fit-n`과 같은 패턴). 0.5em/자는 **가나** 전제라 가나 읽기에만
                      // 넘긴다 — 혼종 중국어 토큰의 병음은 라틴이라 훨씬 좁다.
                      const yomiN = !seg.pinyin && KANA_RE.test(seg.reading || '')
                        ? [...seg.reading].length : null;
                      // Joined pinyin remains one reading group; do not infer per-character readings.
                      const hasPinyin=seg.pinyin||(materialLang==='Chinese'&&!KANA_RE.test(seg.reading||'')&&/\p{Script=Latin}/u.test(seg.reading||''));
                      const first = at;
                      const glyphs=chars.map((ch, j) => charSpan(ch, `${i}:${j}`, seg.pinyin ? seg.reading : null, at++));
                      const ruby = (
                        <ruby key={i} data-pinyin={hasPinyin ? '1' : undefined} data-yomi={hasPinyin ? undefined : '1'}
                          style={yomiN ? { '--yomi-n': yomiN } : undefined}>
                          {hasPinyin?<span className="reader-card-ruby-glyphs">{glyphs}</span>:glyphs}
                          <span className={['rt-an', showToneColors && seg.pinyin ? pinyinToneClass(seg.reading) : ''].filter(Boolean).join(' ')}>{seg.reading}</span>
                        </ruby>
                      );
                      const cells = chars.map((_, j) => hunAt(first + j));
                      return hunCells ? column(i, ruby, cells.map((cell, j) => <HunCell key={j} cell={cell} />)) : ruby;
                    })
                  : [...headText].map((ch, j) => charSpan(ch, `p:${j}`, null, j)).map((glyph, j) => hunCells ? column(`p:${j}`, glyph, <HunCell cell={hunAt(j)} />) : glyph))}
                {jaNaHead && <span className="word-fit__na">な</span>}{jaSahenHead && <span className="word-fit__na">する</span>}
              </span>
            </div>
            {/* 자형 열(正 · 日) — 표제어 오른쪽(안 1) 또는 글자 칸에 맞춘 표(안 2). 수업 모드 판서에는 없다(설계서 Q3). */}
            {materialLang === 'Chinese' && (glyphStep < 2
              ? <ViewerGlyphColumn word={headText} zheng={glyph.zheng} ja={glyph.ja} hunCells={hunCells} cardKey={glyphCardKey} labels={{ zheng: vt('대만 정체'), ja: vt('일본어 표기'), zhengName: vt('대만'), jaName: vt('일본') }} budgetStep={glyphStep} onBudget={(step) => raiseGlyphBudget(glyphCardKey, step)} />
              : !glyphZhengBelow && <ViewerGlyphColumn word={headText} zheng={glyph.zheng} ja={null} hunCells={hunCells} cardKey={`${glyphCardKey}:side`} labels={{ zheng: vt('대만 정체'), ja: vt('일본어 표기'), zhengName: vt('대만'), jaName: vt('일본') }} sideOnly onSideMiss={() => glyphZhengMiss(glyphCardKey)} />)}
          </div>
        );
      })()}
      {enPronunciation && <div className="reader-card-pronunciation">{enPronunciation}</div>}
      </div>
      </div>}
      {selectedToken.__chunk && !classStudyActive && (
        // 「이 모양」(JA-UNITS-001): 덩어리 조각과 풀이. 문형 덩어리는 앞 말(読ま)을 흐리게 함께 둔다.
        <div className="reader-card-unit" aria-label={vt('이 모양 풀이')}>
          <span className="reader-card-unit__label">{vt('이 모양')}</span>
          <span className="reader-card-unit__parts" lang={contentLangTag}>
            {selectedToken.__chunk.headSurface && <span className="reader-card-unit__part reader-card-unit__part--ctx"><span className="reader-card-unit__text">{selectedToken.__chunk.headSurface}</span><span className="reader-card-unit__gloss">{vt('앞 말')}</span></span>}
            {selectedToken.__chunk.parts.map((part, i) => (
              <span key={i} className="reader-card-unit__part">
                <span className="reader-card-unit__text">{part.text}</span>
                <span className="reader-card-unit__gloss">{part.gloss ? vt(part.gloss) : part.base !== part.text ? <span lang={contentLangTag}>{part.base}</span> : ''}</span>
              </span>
            ))}
          </span>
        </div>
      )}
      {chunkEntry && !classStudyActive && (
        // 문법 줄 — 정본 문형 사전으로. 문형 덩어리의 뜻은 아래 뜻 칸 한 곳에만 둔다(오너 보완 11/5: 두 번 나오지 않게).
        <div className="reader-card-grammar">
          <span className="reader-card-grammar__tag">{vt('문법')}</span>
          <span lang={contentLangTag}>{chunkEntry.pattern}</span>
          <span className="reader-card-grammar__lv">{chunkEntry.level}</span>
          {!jaPatternSelected && chunkEntry.ko && <span className="reader-card-grammar__ko">{chunkEntry.ko}</span>}
          {chunkEntry.href && <Link className="reader-card-grammar__go" href={chunkEntry.href}>{vt('문법 보기')}{' ›'}</Link>}
        </div>
      )}
      {classMeaning?.editor||(!classStudyActive&&<div className={`word-detail-card__meaningrow${enPronunciation ? ' word-detail-card__meaningrow--tight' : ''}`}>
        <div className="word-detail-card__meaning" lang={materialLang === 'Korean' ? effectiveExplanationLocale : undefined} aria-busy={(materialLang === 'Korean' && !koreanPieceSelected && localizedWord.loading) || (jaPatternSelected && chunkIndexState === 'loading') || undefined}>
          {materialLang === 'Korean' ? (koreanPieceSelected ? koreanPieceMeaning(selectedToken) : localizedWord.loading ? vt('문맥 뜻을 불러오는 중…') : localizedWord.error ? <span className="word-detail-card__meaning-error">{vt('뜻을 불러오지 못했어요.')} <button type="button" className="btn btn--ghost btn--sm" onClick={localizedWord.retry}>{vt('다시 시도')}</button></span> : localizedWord.meaning) : jaPatternSelected ? (chunkEntry?.ko || (chunkIndexState === 'loading' ? vt('문형 뜻을 불러오는 중…') : vt('(뜻 없음)'))) : refMeaning || selectedToken.meaning || vt('(뜻 없음)')}
        </div>
        {/* 리스트 단어는 자료 토큰이 아니라(id 없음) 이 자료의 교정 대상이 될 수 없다 */}
        {canEditToken && selectedToken.id && (
          legacyTokenEditingAllowed && learningStorageSupported &&
          <button
            onClick={toggleTokenEditing}
            aria-label={vt("뜻·발음 수정")}
            title={vt("뜻·발음 수정")}
            className={`word-detail-card__edit${isEditingToken ? ' is-on' : ''}`} data-icon-action
          ><svg className="action-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d="m4 16 12-12 4 4L8 20H4v-4ZM13 7l4 4"/></svg></button>
        )}
      </div>)}
      {/* 글자 카드(일본어 · 수업 모드)는 뜻 줄 아래 — 표제어와 뜻 사이에 끼어 뜻이 밀렸다(뷰어 점검 E5, 오너 승인 2026-10-23 KST). */}
      {inspectChar && !hanjaPopoverMode && (() => {
        // ④ 글자 카드(증강 R1~R3 — 오너 승인 2026-08-28): 헤더는 자기 완결(훈음·병음·자형 칩),
        // 주인공은 구성(1단 분해 — 성분 탭 = 재귀 탐색)과 다시 만나기(이 자료·내 단어).
        // 부수는 설명하지 않는다 — 성분 배지 + 메타 한 줄이 전부(설계 확정).
        // R0+: 중국어 표제어 글자는 단어의 정체 꼴로 찾는다(단어창 훈음과 같은 조회). 성분·자형 칩은 글자 그대로.
        const inspectWord = materialLang === 'Chinese' && !/^(form|comp)_/.test(inspectChar.key) ? { word: headText, tradTable: hanjaTradTable } : null;
        const d = charDetail(inspectChar.ch, { koTable: hanjaKoTable, hunTable: hanjaHunTable, jaTable: hanjaJaTable }, inspectWord) || {};
        const etym = charEtym(inspectChar.ch, hanjaEtymTable, { koTable: hanjaKoTable, hunTable: hanjaHunTable, jaTable: hanjaJaTable });
        // ④ 자형 칩 탭 이동(R5 — 오너 확정 "④ 포함"): 日·繁·简·正 어느 자형이든 탭하면
        // 그 자형의 카드로 — 신자체처럼 훈이 '음만'인 글자도 정자 카드로 건너가 온전한
        // 훈음·분해를 본다. 성분 칩의 재귀 탐색과 같은 동작 언어.
        const formChip = (label, chars, langTag) => chars.length > 0 && (
          <span className="char-inspect__ja">
            {label}{' '}
            {chars.map((f) => (
              <button
                key={f}
                className="char-inspect__form"
                lang={langTag}
                title={`${f} 글자 보기`}
                onClick={() => setInspectChar({ ch: f, key: `form_${f}`, reading: null })}
              >{f}</button>
            ))}
          </span>
        );
        const inBook = materialWordsWithChar(inspectChar.ch, material?.processed_json, { excludeText: selectedToken.text });
        const related = wordsWithChar(inspectChar.ch, [...(savedWords.byKey?.values() || [])], { language: materialLang, excludeText: selectedToken.text });
        return (
          <div className="char-inspect">
            <div className="char-inspect__row">
              <span className="char-inspect__ch" lang={contentLangTag}>{inspectChar.ch}</span>
              {inspectChar.reading && (
                <span className={['pinyin-text', showToneColors ? pinyinToneClass(inspectChar.reading) : ''].filter(Boolean).join(' ')}>{inspectChar.reading}</span>
              )}
              {(d.hunEum || d.eum) && <span className="char-inspect__hun">{d.hunEum || `음 ${d.eum}`}</span>}
              {formChip('日', [...new Set([d.ja, etym?.jaOfTrad].filter(Boolean))], 'ja')}
              {formChip('繁', etym?.trad || [], 'zh-Hant')}
              {formChip('简', etym?.simp || [], 'zh-Hans')}
              {formChip('正', etym?.kyu || [], contentLangTag)}
              {!hanjaKoTable && <span className="char-inspect__loading">{vt("옥편 로딩…")}</span>}
            </div>
            {etym?.comps.length > 0 && (
              <div className="char-inspect__comps">
                <span className="char-inspect__words-label">{vt("구성")}</span>
                {etym.comps.map((c, i) => (
                  <span key={`${c.ch}_${i}`} className="char-inspect__comp-slot">
                    {i > 0 && <span className="char-inspect__plus">+</span>}
                    <button
                      className="char-inspect__comp"
                      lang={contentLangTag}
                      title={`${c.ch} 글자 보기`}
                      onClick={() => setInspectChar({ ch: c.ch, key: `comp_${c.ch}`, reading: null })}
                    >
                      <b>{c.ch}</b>
                      {c.label && <span>{c.label}</span>}
                      {c.isRadical && <i className="char-inspect__badge">{vt("부수")}</i>}
                    </button>
                  </span>
                ))}
              </div>
            )}
            {/* 구성 풀이 스토리(R4) — 시드 저작분에만, 미등재는 조용히 생략 */}
            {hanjaStoryTable?.[inspectChar.ch] && (
              <div className="char-inspect__story">{hanjaStoryTable[inspectChar.ch]}</div>
            )}
            {(inBook.length > 0 || related.length > 0) && (
              <div className="char-inspect__group">{vt("다시 만나기")}</div>
            )}
            {inBook.length > 0 && (
              <div className="char-inspect__words">
                <span className="char-inspect__words-label">{vt("이 자료")}</span>
                {inBook.map((t, i) => (
                  <button
                    key={`${t.text}_${i}`}
                    className="char-inspect__word"
                    lang={contentLangTag}
                    onClick={() => handleListWordClick({ ...t, id: json.sequence.find(tid => json.dictionary[tid] === t) })}
                  >{t.text}</button>
                ))}
              </div>
            )}
            {related.length > 0 && (
              <div className="char-inspect__words">
                <span className="char-inspect__words-label">{vt("내 단어")}</span>
                {related.map((v) => (
                  <button
                    key={v.id || v.word_text}
                    className="char-inspect__word"
                    lang={contentLangTag}
                    onClick={() => handleListWordClick({ text: v.word_text, base_form: v.base_form || v.word_text, meaning: v.meaning, furigana: v.furigana, pos: v.pos,
                      __viewerMaterialId: String(id), __viewerSentence: String(v.source_material_id) === String(id)
                        && v.source_sentence?.includes(v.word_text) && material?.raw_text?.includes(v.source_sentence) ? v.source_sentence : '' })}
                  >{v.word_text}</button>
                ))}
              </div>
            )}
            {etym && (etym.strokes > 0 || etym.radical) && (
              <div className="char-inspect__meta">
                {etym.strokes > 0 ? `${etym.strokes}획` : ''}
                {etym.strokes > 0 && etym.radical ? ' · ' : ''}
                {etym.radical ? `부수 ${etym.radical}${etym.radicalHun ? ` ${etym.radicalHun}` : ''}` : ''}
              </div>
            )}
          </div>
        );
      })()}
      {/* AD-R4 PR③ 카드 ⓘ(설계서 §6.3) — 뜻 확인 필요 표식이 있을 때만, 뜻 줄 아래. 사전 뜻 줄에서 다른 뜻을 고르면 교정이 표식을 지워 사라진다. 「AI」 표시 없음. */}
      {!classStudyActive && materialLang === 'Chinese' && needsMeaningCheck(selectedToken) && <p className="reader-card-meaning-check"><span aria-hidden="true">ⓘ </span>{vt('문맥과 다를 수 있어요')}</p>}
      {/* AD-R3 PR③ 직접 묶은 단어 · 되돌리기 · ⋯ 패널(설계서 §6.3 목업 — 뜻 줄 바로 아래). 이 자료 소유자 · 중·일·영만. 「AI」 표시 없음. */}
      {!classStudyActive && renderBoundaryCard()}
      {/* 첫 화면 우선 2단계: 자형 표를 뜻 줄 아래로(스크롤 아래 — 표제어 옆에는 正 한 칸만). 접힘 0. */}
      {!classStudyActive && materialLang === 'Chinese' && glyphStep >= 2 && <ViewerGlyphColumn className="reader-card-glyph--below" forceLayout="stack" word={headText} zheng={glyphZhengBelow ? glyph.zheng : null} ja={glyph.ja} cardKey={`${glyphCardKey}:below`} labels={{ zheng: vt('대만 정체'), ja: vt('일본어 표기'), zhengName: vt('대만'), jaName: vt('일본') }} />}
      {/* 사전 뜻 줄 교정 직후 한 줄(설계서 §3.4) — 되돌리기 = 이전 값 그대로 같은 mutation 1회. 그 토큰을 다시 열 때까지. */}
      {senseUndo?.tokenId === selectedToken.id && <p className="reader-card-sense-undo"><span role="status">{vt('뜻을 바꿨어요')}</span>{' · '}<button type="button" className="btn btn--ghost btn--sm" disabled={senseBusy} onClick={undoSense}>{vt('되돌리기')}</button></p>}
      {isEditingToken && !classMeaning && (
        legacyTokenEditingAllowed && canEditToken &&
        <TokenEditPanel
          key={selectedToken.id} // 토큰 전환 시 리마운트 — 이전 단어 입력값이 새 토큰에 붙는 것 차단(마감 ③)
          token={selectedToken}
          language={materialLang}
          dictEntry={editDictEntry}
          sharedEdit={isAdmin}
          saving={correctTokenMutation.isPending}
          onSave={(corrections, opts) => {
            if (!legacyTokenEditingAllowed || !legacyTokenEditingAllowedRef.current) return;
            // 성공 시에만 닫는다 — 실패 시 패널·입력값 유지(재시도 가능). 전역 승격도
            // 자료 교정이 실제로 반영된 뒤에만(부분 성공 허용 계약 유지).
            correctTokenMutation.mutate(
              { tokenId: selectedToken.id, corrections },
              {
                onSuccess: () => {
                  if (opts?.applyGlobal) promoteCorrection(selectedToken, corrections);
                  else if (opts?.applyVocab) applyCorrectionToVocab(selectedToken, corrections);
                  setIsEditingToken(false);
                },
              }
            );
          }}
          onClose={() => setIsEditingToken(false)}
        />
      )}
      {classStudyActive && enPronunciation && <div className="reader-card-pronunciation">{enPronunciation}</div>}
      {classStudyActive && renderClassSentenceAction()}

      {/* 읽기를 이어 갈 단어·뜻을 먼저, 켜 둔 참고 정보는 그 아래에 바로 표시한다. */}
      {materialLang === 'Korean' && <><small>{vt('분석 결과는 자동 생성되었어요.')}</small>{localizedWord.morphology.length > 0 && <section className="reader-card-visible"><h3>{vt('문법 해설')}</h3><ul>{localizedWord.morphology.map((item,index)=><li key={index}>{typeof item === 'string' ? item : `${item.form}: ${item.function}`}</li>)}</ul></section>}</>}

      {/* 문형 한 줄(정본 §2.1) — 문법 밑줄이 붙은 단어만. 누르면 그 자리에 비모달 팝오버로 문형 카드(Q6: 접힘 0 유지). */}
      {selectedToken?.id && visibleScan?.byToken.get(selectedToken.id) && (
        <div className="reader-card-pattern" key={`pattern:${selectedToken.id}`}>
          <button type="button" className="reader-card-pattern__line" aria-haspopup="dialog" onClick={() => setPatternOpen(v => !v)}>
            <span className="reader-card-pattern__label">{vt('문형')}</span>{' · '}<span lang={contentLangTag}>{visibleScan.byToken.get(selectedToken.id).patterns?.[0]?.pattern || visibleScan.byToken.get(selectedToken.id).kernel}</span>{' ›'}
          </button>
          {patternOpen && (
            <div className="reader-card-pattern__pop" role="dialog" aria-label={vt('문형')} onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setPatternOpen(false); } }}>
              <PatternCard hit={visibleScan.byToken.get(selectedToken.id)} dueSlugs={dueSlugs} weakSlugs={weakSlugs} />
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => setPatternOpen(false)}>{vt('닫기')}</button>
            </div>
          )}
        </div>
      )}

      {senseListCount(senseGroups) > 0 && (() => {
        // 예문(우리 사전 refVocab)은 그 뜻 바로 아래 — 복습 카드의 정본 헬퍼로 기본형을 <mark>. 이합사 삽입형(道了歉)처럼
        // 기본형이 연속으로 없으면 term이 null이라 강조 없이 둔다(조각 오탐 금지). 수업 모드는 예문 접힘을 지금대로 둔다.
        const example = refVocab?.word?.ex ? (
          <div className="reader-card-example__text">
            <div lang="zh-Hans">{(() => {
              const { parts, term } = splitSentenceAroundWord(refVocab.word.ex.zh, headText, null);
              return parts.map((part, i, arr) => (
                i < arr.length - 1
                  ? <span key={i}>{part}<mark className="review-card__highlight">{term}</mark></span>
                  : <span key={i}>{part}</span>
              ));
            })()}</div>
            <div className="pinyin-text reader-card-example__reading">{refVocab.word.ex.pinyin}</div>
            <div className="reader-card-example__meaning">{refVocab.word.ex.ko}</div>
          </div>
        ) : null;
        const count = senseListCount(senseGroups);
        return <>
          <section className="reader-card-senses" aria-label={vt('사전 뜻 · {count}개', { count })} key={`senses:${selectedToken.id||selectedToken.text}`}>
            <h2 className="reader-card-section__label">{vt('사전 뜻 · {count}개', { count })}</h2>
            <ol className="reader-card-sense-list">
              {senseGroups.flatMap((group) => group.items.map((item, k) => {
                const line = <>
                  <span className="reader-card-sense__pos">{k === 0 && group.pos ? vt(group.pos) : ''}</span>
                  <span className="reader-card-sense__n" aria-hidden="true">{'①②③④⑤⑥⑦⑧⑨⑩'[item.n - 1] || `${item.n}.`}</span>
                  <span className="reader-card-sense__meaning">{item.meaning}</span>
                  {item.current && <span className="reader-card-sense__context">{vt('문맥상')}</span>}
                </>;
                return <li key={item.n} className={`reader-card-sense${item.current ? ' is-current' : ''}`}>
                  {/* PR③: 권한이 있으면 「문맥상」이 아닌 줄을 눌러 그 뜻을 이 자리 뜻으로(정본 §2.1). 없으면 표시만(Q3). */}
                  {senseEditable && !item.current ? <button type="button" className="reader-card-sense__pick" data-meaning={item.meaning}
                    aria-label={vt('이 자리 뜻으로 바꾸기 · {meaning}', { meaning: item.meaning })} title={vt('이 자리 뜻으로 바꾸기 · {meaning}', { meaning: item.meaning })}
                    disabled={senseBusy} onClick={() => chooseSense(item)}>{line}</button> : line}
                  {item.example && !classStudyActive && example}
                </li>;
              }))}
            </ol>
          </section>
          {classStudyActive && example && <ViewerReferenceExample key={`example:${selectedToken.id || selectedToken.text}`} matches={referenceMatches} meaning={refVocab.word.ko || vt('뜻 확인')} uiLocale={uiLocale} visible={false}>{example}</ViewerReferenceExample>}
        </>;
      })()}

      {/* 한자 정보(우리 사전 노트, 가짜 동족어 경고 포함) — 훈음이 꺼져 있을 때, 사전 뜻 다음. 일반 모드 접힘 0, 수업 모드 접힘 그대로. */}
      {refVocab?.word?.hanja && !showHanjaKo && (
        classStudyActive?<details key={`hanja:${selectedToken.id||selectedToken.text}`}><ViewerLabelSlot locale={uiLocale} text={vt('한자 정보')}><summary>한자 정보</summary></ViewerLabelSlot><p>{refVocab.word.hanja}</p></details>:<section className="reader-card-visible reader-card-hanja" key={`hanja:${selectedToken.id||selectedToken.text}`}><h3>{vt('한자 정보')}</h3><p>{refVocab.word.hanja}</p></section>
      )}

      {/* 일반 모드 = 교재 설명(접힘 없는 section), 수업 모드 = 수업 상세 + 교재 설명(지금대로). */}
      {classAction}

      {/* 더 알아보기(정본 §2.1) — AI로 새로 만드는 것이라 요청 버튼. 이미 만든 결과(캐시)가 있으면 버튼 대신 내용.
          한국어 나눈 조각(§7.5)은 기존 형태 분석 설명만 쓴다 — AI 요청 버튼을 두지 않는다. */}
      {!koreanPieceSelected && <section ref={learnRef} className="reader-card-learn" aria-label={vt('더 알아보기')} key={`learn:${selectedToken.id||selectedToken.text}`}>
        <h2 className="reader-card-section__label">{vt('더 알아보기')}</h2>
        {/* 손님 = 요청 대신 로그인 안내(목업 viewer-audit §1 · 번역 칸 SENTENCE_TX_LOGIN_REQUIRED와 같은 규칙). 버튼 둘은 숨기고,
            캐시가 있으면 지금처럼 내용을 바로 보인다. 둘 다 이미 보이면 안내도 없다. 로그인 확인 중에는 버튼도 안내도 두지 않는다. */}
        {!user && !authLoading && ((synAntEligible(selectedToken,materialLang) && !(synAnt && !synAnt.loading && !synAnt.error)) || !wordDetail?.detail)
          && <Link href={signInHref} className="reader-card-learn__login">{vt('로그인하면 비슷한 말과 자세한 설명을 볼 수 있어요 →')}</Link>}
        {/* 비슷한 말 실패 알림 — 영역은 늘 두고 내용만 넣는다. 보이는 줄은 숨기고 「비슷한 말 찾기」가 이유를 가리킨다(A11Y-SWEEP-001). */}
        <span className="sr-only" role="status" id="viewer-synant-notice">{synAntEligible(selectedToken,materialLang) && !synAnt?.loading && synAnt?.error ? vt("불러오지 못했어요.") : ''}</span>
        {synAntEligible(selectedToken,materialLang) && (synAnt?.loading ? <p aria-busy="true">{vt("비슷한 말 불러오는 중…")}</p>
          : synAnt && !synAnt.error ? <div className="syn-ant"><div className="syn-ant__row"><span>{vt("유의어")}</span>{renderSynAntChips(synAnt.syn)}</div><div className="syn-ant__row"><span>{vt("반의어")}</span>{renderSynAntChips(synAnt.ant)}</div>{!synAnt.syn.length&&!synAnt.ant.length&&<p>{vt("표시할 항목이 없어요.")}</p>}</div>
          : !user ? null : <>{synAnt?.error && <p className="syn-ant__error" aria-hidden="true">{vt("불러오지 못했어요.")}</p>}<button type="button" className="btn btn--ghost btn--sm reader-card-learn__ask" aria-describedby="viewer-synant-notice" onClick={() => setSynAntRequest(n => n + 1)}>{vt("비슷한 말 찾기")}</button></>)}
        {/* 자세한 설명(AI 생성 — 긴 작업) 알림 — 영역은 늘 두고 내용만(LOADING-ANNOUNCE-001 ③). 보이는 줄은 한 번만 읽히게 숨긴다. */}
        <span className="sr-only" role="status">{wordDetail?.loading ? vt("상세 설명 만드는 중…") : ''}</span>
        {wordDetail?.loading ? <p className="reader-card-learn__pending" aria-hidden="true">{vt("상세 설명 만드는 중…")}</p>
          : wordDetail?.detail ? <div className="reader-card-learn__detail"><small>{vt('일반 사전 설명 · 본문과 다른 뜻이 포함될 수 있어요')}</small><div className="pdf-detail-popup__text" lang={effectiveExplanationLocale} dangerouslySetInnerHTML={{ __html: formatDetail(wordDetail.detail) }} /></div>
          : user && <button type="button" onClick={() => fetchWordDetail(selectedToken)} className="btn btn--ghost btn--sm reader-card-learn__ask">{vt("자세한 설명")}</button>}
        {/* 일본어로는(AE-R3 PR② — 일본어 대조 블록 대체, 설계서 §5): 日 줄이 숨겨졌을 때만(수업 모드는 자형 열이 없으므로 항상) —
            사전 diff/warn이 있으면 내용, 없으면 로그인 사용자에게 요청 버튼(기존 클라 AI 그대로, 「AI」 표 없음). 쓰기 0. */}
        {materialLang === 'Chinese' && (classStudyActive || !glyph.ja) && <ViewerJapaneseMore key={`ja:${selectedToken.id||selectedToken.text}:${refMeaning||''}`} userId={user?.id} word={headText} meaning={refMeaning||selectedToken.meaning||''} pos={selectedToken.pos} dictEntry={editDictEntry} jaTable={jaWordsTable} dictLoading={!dictFetched&&!dictError} />}
      </section>}
      {/* 출처 줄(정본 §2.1 · 설계서 §6 O1 보수안): 日 줄이 JMdict 파생 표에서 왔을 때만 — EDRDG가 화면마다 표기를 요구한다. */}
      {glyph.ja?.source === 'jmdict' && !classStudyActive && <p className="reader-card-credit"><Link href="/credits#jmdict">{vt('일본어 읽기 · JMdict (EDRDG) · CC BY-SA 4.0')}{' ›'}</Link></p>}

      </div>
      <div className="reader-card-actions">
      {koreanPieceSelected && <p className="reader-card-boundary-note" role="status">{vt('나눈 조각은 단어장에 담지 않아요.')}</p>}
      {!learningStorageSupported && !koreanPieceSelected && <p role="status">{vt("한국어 단어 저장·복습은 아직 준비 중이에요.")}</p>}
      {user && learningStorageSupported && !noWordSave && (() => {
        // 아는 단어 = 등급 줄(또는 저장 줄) 오른쪽 체크(정본 §2.1 하단, 오너 확정). aria-pressed·문구·쓰기 경로는 그대로.
        const knownToggle = learningCapabilities.known && knownLangCode && <button type="button" className="btn btn--ghost btn--sm word-detail-card__known" aria-pressed={selectedKnown}
          title={vt(selectedKnown ? '아는 단어 표시 해제' : '아는 단어로 표시')}
          disabled={!wordStateReady || knownPending || exclusionState.mutation.isPending || inlineReviewMutation.isPending || saveAnim || !selectedKnownWord || [...selectedKnownWord].length > 100}
          onClick={() => knownState.mutation.mutate({ lang: knownLangCode, wordText: selectedKnownWord,
            known: !selectedKnown, removeKeys: selectedKnownKeys })}>
          {vt(selectedKnown ? '✓ 아는 단어' : '아는 단어')}
        </button>;
        // 저장(복습 전) = 등급 대신 한 줄 「✓ 담은 표현에 있음 · 다음 복습 날짜 [이 문맥 추가] ☐ 아는 단어」(이름 통일 REV-SCOPE §6-1 ⑧).
        const savedRow = !selectedExcluded && isWordSaved && !saveAnim && !inlineReviewMutation.isPending && !isTokenInlineDue(savedWords, selectedToken, materialLang);
        if (!savedRow) return <div className="save-grade__header">
          {/* 저장 전 단어엔 네 칸이 곧 저장이라는 걸 한 줄로(발매 점검 #4 — 오너 승인 2026-11-06 KST). 담은 단어(복습 차례)는 그대로. */}
          <p className="save-grade__guide">{vt("얼마나 알겠어요?")}{!isWordSaved && <span className="save-grade__hint"> · {vt("고르면 단어장에 저장돼요")}</span>}</p>
          {knownToggle}
        </div>;
        return (
          <div className={`word-detail-card__actrow save-grade__saved${justSaved && justSaved === selectedToken?.id ? ' save-grade__saved--fresh' : ''}`}
            role="group" tabIndex={-1} aria-labelledby={`${savedRowId}-in${nextReview ? ` ${savedRowId}-next` : ''}`}>
            <span className="save-grade__status">
              <button id={`${savedRowId}-in`} disabled className="btn btn--ghost btn--sm save-grade__in">{vt('✓ 담은 표현에 있음')}</button>
              {nextReview && <span id={`${savedRowId}-next`} className="save-grade__next">{nextReview.due ? vt('복습 차례') : vt('다음 복습 {date}', { date: nextReview.label })}</span>}
            </span>
            {koreanSaveReady(selectedToken) && <SaveContextButton key={`${id}:${selectedToken.id || selectedToken.text}:${leftPanelText}:${materialLang === 'Korean' ? `${effectiveExplanationLocale}:${readingContextSource(selectedToken)?.sourceRevision}` : ''}`}
              label={vt("이 문맥 추가")} word={contextWord(selectedToken)} source={readingContextSource(selectedToken)} />}
            {knownToggle}
          </div>
        );
      })()}
      {user && (exclusionState.isError || knownState.isError) && <button type="button" className="btn btn--ghost btn--sm" onClick={() => { exclusionState.refetch(); knownState.refetch(); }}>{vt("다시 시도")}</button>}

      {user && learningCapabilities.review && !noWordSave && findSavedVocab(savedWords, selectedToken, materialLang) && isTokenInlineDue(savedWords, selectedToken, materialLang) && !inlineReviewMutation.isPending && (() => {
        // W R3㉮ — 척도를 정본에 맞춘다: 모름/애매/알아=1/2/3(Easy 없음)이 아니라 복습 화면과 같은 4등급.
        // 라벨·순서·클래스 = SAVE_GRADES(복습 화면 ScoreSection과 동일 계약). 키 1~4·⌘Z는 카드 리스너.
        // 보조 글 = 이 단어의 다음 간격(학습 단계 anki-v2 — 단어 페이지 네 칸과 같은 계산 legacyGradePreviews, 2026-10-19 KST).
        const gaps = legacyGradePreviews(findSavedVocab(savedWords, selectedToken, materialLang));
        const gapText = (gap) => {
          const a = gap.amount; // 날 단위 기한은 학습일 수(levelWordStatus dueAmount)
          return !a ? vt('오늘') : a.unit === '분' ? vt('{n}분 뒤', a) : a.unit === '시간' ? vt('{n}시간 뒤', a) : vt('{n}일 뒤', a);
        };
        return (
        <div style={{ padding: '10px 12px', background: 'var(--warning-tint)', borderRadius: 'var(--radius-md)', marginBottom: 12, border: '1px solid var(--warning)' }}>

          <div className="review-score-grid save-grade save-grade--inline">
            {SAVE_GRADES.map((g) => (
              <button
                key={g.grade}
                type="button"
                onClick={() => gradeInline(g.grade)}
                disabled={selectedExcluded || !wordStateReady || knownPending || exclusionState.mutation.isPending || inlineReviewMutation.isPending}
                className={`review-score-btn review-score-btn--${g.cls}`}
                title={vt('{label} (키 {key})', {label: vt(g.label), key: g.key})}
              >
                <span className="save-grade__key" aria-hidden="true">{g.key}</span>
                {vt(g.label)}
                {gaps?.[g.grade] && <span className="save-grade__sub">{' '}{gapText(gaps[g.grade])}</span>}
              </button>
            ))}
          </div>
        </div>
        );
      })()}
      {!user && !material?.__local && learningStorageSupported && !noWordSave && !koreanPieceSelected && (
        // 손님 담기 줄(발매 점검 M1, 오너 「권장대로」 2026-11-08 KST) — 로그인한 사람의 「얼마나 알겠어요?」 · 네 칸이 서는 자리가 손님에게 비어 있어
        // 저장 길은 맨 위 띠에만 있었다. 같은 자리에 한 줄 + 단추. 로그인 뒤 이 자료 · 위치로 돌아온다(signInHref — 띠와 같은 길).
        <>
          <div className="save-grade__header"><p className="save-grade__guide">{vt('담아 두면 잊을 때쯤 다시 만나요')}</p></div>
          <Link href={signInHref} className="btn btn--primary btn--md save-grade__login">{vt('로그인하고 단어장에 담기')}</Link>
        </>
      )}
      {!user && material?.__local && !noWordSave && (
        // 팀 사본(v2-AB R2 S2) — 담기 CTA. 「로그인이 필요합니다」 토스트 대신 돌아올 길이 있는 시트.
        <div className="save-grade__guest">
          <p className="save-grade__guide">{vt('로그인하면 「{word}」이(가) 담은 표현에 들어가고 며칠 뒤 복습으로 돌아와요.', {word: headText})}</p>
          <div className="word-detail-card__actrow">
            <Link
              href={`/auth?from=${encodeURIComponent(`/class/${material.__team}`)}`}
              className="btn btn--primary btn--sm"
              onClick={loginForGuestSave}
            >{vt("로그인 · 가입 →")}</Link>
          </div>
        </div>
      )}
      {user && learningStorageSupported && materialLang === 'Korean' && koreanSaveConflict && koreanSaveConflict.tokenId === selectedToken.id && koreanSaveConflict.text === selectedToken.text && koreanSaveReady(selectedToken) &&
        <SaveContextButton key={`${id}:${selectedToken.id}:${effectiveExplanationLocale}:${readingContextSource(selectedToken)?.sourceRevision}:conflict`} label={vt("이 문맥 추가")}
          word={contextWord(selectedToken)} source={readingContextSource(selectedToken)} onSaved={() => setKoreanSaveConflict(null)} />}
      {user && jaPatternSelected && (() => {
        // 문형 덩어리 = 문법 복습에 담기(기존 [문장] 탭 ☆와 같은 savePattern · grammar_review bk: 행). 단어장에는 넣지 않는다.
        const slug = patternSlug(chunkEntry);
        const saved = !!slug && !!savedPatterns?.has(slug);
        return (
          <div className="word-detail-card__actrow reader-card-pattern-save">
            <p className="save-grade__guide" aria-busy={(!chunkEntry && chunkIndexState === 'loading') || undefined}>{chunkEntry ? vt('문형은 문법 복습에 담아요.') : chunkIndexState === 'loading' ? vt('문형 정보를 불러오는 중…') : vt('문형 사전에 없는 표현이에요.')}</p>
            {chunkEntry && <button type="button" className="btn btn--primary btn--sm" disabled={saved || !slug || !!patternSaving} onClick={() => savePattern(chunkEntry)}>
              {saved ? vt('✓ 문법 복습에 있음') : patternSaving === slug ? vt('담는 중…') : vt('☆ 문법 복습에 담기')}</button>}
          </div>
        );
      })()}
      {user && learningStorageSupported && !noWordSave && (() => {
        // 네 등급은 FSRS 평가다. 아는 단어 표시는 별도로 복습을 멈추며 원래 기록을 보존한다.
        if (isWordSaved && isTokenInlineDue(savedWords, selectedToken, materialLang) && !inlineReviewMutation.isPending) return null;
        if (!selectedExcluded && (saveAnim || inlineReviewMutation.isPending)) {
          return (
            <div className="word-detail-card__actrow">
              <button disabled className="btn btn--ghost btn--sm">{vt('저장 중…')}</button>
            </div>
          );
        }
        // 저장(복습 전)은 위 저장 줄(save-grade__saved)이 맡는다.
        if (!selectedExcluded && isWordSaved) return null;
        return (
          <>
            <div className="review-score-grid save-grade">
              {SAVE_GRADES.map((g) => (
                <button
                  key={g.grade}
                  type="button"
                  onClick={() => addToVocab(g.grade)}
                  disabled={selectedExcluded || !wordStateReady || !koreanSaveReady(selectedToken) || knownPending || exclusionState.mutation.isPending}
                  className={`review-score-btn review-score-btn--${g.cls}`}
                  title={vt('{label} — {sub} 다시 만나요 (키 {key})', {label: vt(g.label), sub: vt(g.sub), key: g.key})}
                >
                  <span className="save-grade__key" aria-hidden="true">{g.key}</span>
                  {vt(g.label)}
                  {/* 보조 글 첫 글자 띄어쓰기 = 화면 읽기 이름 「다시 1분 뒤」(GRADE-NAME-001). 줄 첫머리 공백이라 화면에는 그려지지 않는다. */}
                  <span className="save-grade__sub">{' '}{vt(g.sub)}</span>
                </button>
              ))}
            </div>

          </>
        );
      })()}
      </div>
      {/* 한자 창(AE-R4 PR② — 설계서 §4): 단어창 위 층. 본문 스크롤 상자 밖이라 잘리지 않고, 카드 흐름 밖이라 카드 요소 이동 0.
          표시만(쓰기 0). 중국어 일반 모드만 — 일본어 자료·수업 판서는 위 글자 카드. */}
      {inspectChar && hanjaPopoverMode && <div className="hanja-pop-layer">
        <ViewerHanjaPopover inspect={inspectChar} word={headText} tables={hanjaPopTables} savedRows={savedRowList} material={material?.processed_json}
          refIndex={refVocabIndex} showToneColors={showToneColors} uiLocale={uiLocale} vt={vt} onClose={closeInspectChar} />
      </div>}
    </div>
  );

  const renderRightPanelContent = (classAction=null,classMeaning=null) => {
    const wordDetailCard=renderWordDetailCard(classAction,classMeaning);
    return wordDetailCard || wordListPanel ? (
    <div className="viewer-side__content">
      {wordDetailCard}
      {wordListPanel}
    </div>
  ) : (
    <div className="pdf-side__empty">{vt("단어 클릭 → 상세")}<br />{vt("문장 드래그 → 단어 목록")}</div>
  );

  };
  // 오른쪽 패널 내용은 쓰는 자리(시트의 rightContent)에서만 만든다(VIEWER-TAP-INP-001). 렌더마다 미리 만들어 두면
  // 카드가 열린 동안(그 값을 쓰지 않는 갈래) 단어 카드 전체를 한 번 더 지어 버렸다 — 낱말 탭마다 카드를 두 번 짓던 것.

  // ── [문장] 탭(목업 U 4판 · 오너 10-24 — 정본 설계서 docs/manabi-viewer-v2-ae-r2.md §3을 대체) ──
  // 순서: 문장 카드(원문 + 패턴 자리 표시 · 🔊 · 번역 · 회색 말투 · 교재 표시 — 맥락 줄은 없음, 오너 10-24) → 「패턴」 카드 → 「단어」 카드. 단추 줄(더 쉽게 · 문법)
  // · 받아쓰기 🎧 · 질문 · 노트 저장은 없다(오너 지시). 부품은 단어장 것(상태 칸 StatusPill · 예문 줄 · 공식 칸)을 쓴다.
  // 내용의 원천은 지금처럼 패널 상태(leftPanelText·Result) 하나다(카드 [문장] 탭·막대·이동·드래그·수업이 같은 경로).
  // 단어 · 패턴 후보는 자료 토큰에서 만든다(재분석 · 만남 기록 0). 패턴 고르기는 번역 요청 하나에 실린다(요청 수 그대로).
  const renderSentencePanel = () => {
    const cardLine = selectedToken && isSheetOpen ? lineIndexOfToken(selectedToken) : null;
    const fromCard = cardLine !== null && canonicalSentence(ctxSentenceOf(selectedToken)) === leftPanelText;
    const json = material?.processed_json;
    const tokenIds = sentencePanelTokenIds({ text: leftPanelText, rawLines: material?.raw_text?.split('\n') || [], lineTokens: lineTokensByIndex,
      sequence: json?.sequence, dictionary: json?.dictionary, range: tokenRange.range, sentences });
    const sentenceTokens = tokenIds.map((tokenId) => ({ id: tokenId, text: json?.dictionary?.[tokenId]?.text ?? '' }));
    // 누른 자리는 그 문장 토큰 순서로 찾는다 — 줄 전체 토큰이면 앞 문장의 같은 단어(我们 …)가 먼저 잡힌다.
    const located = locateLineTokens(leftPanelText, sentenceTokens);
    const pressed = fromCard ? sentenceTokens.findIndex((t) => t.id === selectedToken.id) : -1;
    const term = pressed >= 0 ? located[pressed] : null;
    const glosses = sentenceWordGlosses(json?.dictionary, tokenIds, { language: materialLang });
    const ready = leftPanelResult === SENTENCE_TX_LOGIN_REQUIRED || leftPanelResult === SENTENCE_TX_FAILED ? '' : leftPanelResult;
    const { text: result, pick } = splitPatternSection(leftPanelLoading ? '' : ready);
    const parts = sentenceTranslationParts(result);
    // 패턴: 사전 후보(결정적) + 번역 응답의 AI 고르기. AI 답을 기다리는 동안은 자리만 잡는다(카드가 바뀌며 튀지 않게).
    const candidates = sentencePatternOn && sentencePatternIndex?.lang === materialLang ? sentencePatternCandidates(sentencePatternIndex.index, sentenceTokens) : [];
    const patternPending = sentencePatternOn && (leftPanelLoading || (!!leftPanelText && sentencePatternIndex?.lang !== materialLang));
    const cards = sentencePatternOn && !patternPending ? resolvePatternCards({ candidates, pick }) : [];
    const picked = cards[Math.min(sentencePatternPick, cards.length - 1)] || null;
    const bounds = materialLang === 'Chinese' ? { starts: new Set(located.filter(Boolean).map((r) => r.start)), ends: new Set(located.filter(Boolean).map((r) => r.end)) } : null;
    const marks = sentencePatternMarks({ text: leftPanelText, card: picked, term, bounds });
    const canSave = !!user && learningStorageSupported;
    const wordStatus = (g) => {
      if (!savedWordsData) return null;
      const token = { ...json?.dictionary?.[g.tokenId], id: g.tokenId };
      if (tokenDisplayState(token).isKnown) return 'grad';
      return levelWordStatus({ projection: levelRowProjection(savedWords, g.key, materialLang).projection });
    };
    return (
      <div className="viewer-side__content reader-sentence">
        {leftPanelText && (
          <section className="reader-sentence__card" aria-label={vt('문장')}>
            <div className="reader-sentence__source">
              <p className={`reader-sentence__original${marks.some((g) => g.label) ? ' reader-sentence__original--slots' : ''}`} lang={contentLangTag}>
                {marks.map((group, i) => {
                  const pieces = group.pieces.map((piece, j) => piece.term
                    ? <mark key={j} className="reader-card-sentence__term">{piece.text}</mark> : <Fragment key={j}>{piece.text}</Fragment>);
                  if (group.kind === 'plain') return <Fragment key={i}>{pieces}</Fragment>;
                  const mark = <span key={i} className={`reader-sentence__mark reader-sentence__mark--${group.kind}`}>
                    {pieces}{group.label && <span className="reader-sentence__slot" lang="ko">{group.label}</span>}
                  </span>;
                  return group.tail ? <span key={i} className="reader-sentence__glue">{mark}{group.tail}</span> : mark;
                })}
              </p>
              {ttsSupported && (
                <button className="word-detail-card__speak" onClick={() => speak(leftPanelText, materialLang, ttsOptsFor(ttsRate))}
                  aria-label={vt("지정한 문장 듣기")} title={vt("지정한 문장 듣기")} data-icon-action><ActionIcon name="audio"/></button>
              )}
            </div>
            {/* AD-R3 PR③: 드래그한 범위 「⊕ 한 단어로 묶기」 — 원문 아래 · 번역 위. 같은 자리에 확인 줄. 번역 대기 중에도 같은 자리. */}
            {boundaryMergeBlock}
            <div className="reader-sentence__translation" lang={effectiveExplanationLocale}>
              {parts.translation.length > 0 ? (
                <>
                  {parts.translation.map((line, i) => <p key={i} className="reader-sentence__tx">{line}</p>)}
                  {parts.notes.map((line, i) => <p key={i} className="reader-sentence__note">{line}</p>)}
                </>
              ) : leftPanelResult === SENTENCE_TX_LOGIN_REQUIRED
                ? <Link href={signInHref} className="reader-sentence__login">{vt('로그인하면 이 문장의 번역을 볼 수 있어요 →')}</Link>
                : leftPanelResult === SENTENCE_TX_FAILED
                  ? <p className="reader-sentence__failed" role="status">{vt('번역을 가져오지 못했어요.')} <button type="button" className="btn btn--ghost btn--sm" onClick={() => explainSelectedSentenceRef.current?.(leftPanelText, true)}>{vt('다시 시도')}</button></p>
                  : <p className="reader-sentence__pending" aria-busy="true">{vt('번역 중…')}</p>}
            </div>
          </section>
        )}

        {(patternPending || cards.length > 0) && (
          <section className="reader-sentence__group" aria-labelledby="reader-sentence-patterns">
            <h3 className="reader-sentence__heading" id="reader-sentence-patterns">{vt('패턴')}</h3>
            {patternPending ? <div className="reader-pattern reader-pattern--pending" aria-busy="true" /> : cards.map((card, i) => {
              const slug = card.entry ? patternSlug(card.entry) : null;
              const tag = card.entry ? patternLevelTag(card.entry.level) : '';
              const href = card.entry ? patternListHref(card.entry) : null;
              const formula = card.cells.map((cell, j) => (
                <Fragment key={j}>
                  {j > 0 && <span className="reader-pattern__plus" aria-hidden="true">+</span>}
                  <span className={`reader-pattern__cell reader-pattern__cell--${cell.kind}`} lang={cell.kind === 'fixed' ? contentLangTag : 'ko'}>{cell.optional ? `(${cell.text})` : cell.text}</span>
                </Fragment>
              ));
              return (
                <article key={card.key} className="reader-pattern" data-picked={cards.length > 1 && card === picked ? '' : undefined}>
                  {/* 2열: 공식 | 급수 딱지 / 뜻 | ☆ — 두 칸은 같은 세로축 가운데(오너 10-24 「별 중앙에 나란하게」 → 「서로 자리를 바꿔」). */}
                  <div className="reader-pattern__head">
                    {cards.length > 1
                      ? <button type="button" className="reader-pattern__formula" aria-pressed={card === picked} aria-label={`${card.pattern} — ${vt('문장에 표시')}`} onClick={() => setSentencePatternPick(i)}>{formula}</button>
                      : <p className="reader-pattern__formula" aria-label={card.pattern}>{formula}</p>}
                    {tag && <span className="reader-pattern__tag">{tag}</span>}
                    {card.ko && <p className="reader-pattern__ko">{card.ko}</p>}
                    {slug && canSave && <StatusPill status={patternStatus(savedPatterns ?? null, slug)} onSave={() => savePattern(card.entry)} busy={patternSaving === slug} saveLabel={`${card.pattern} — ${vt('패턴 담기')}`} />}
                  </div>
                  {card.note && <p className="reader-pattern__warn">{card.note}</p>}
                  {card.ex && (
                    <div className="reader-pattern__ex">
                      <div className="reader-pattern__ex-body">
                        <p className="reader-pattern__ex-text" lang={contentLangTag}>{card.ex.text}</p>
                        {card.ex.reading && <p className="reader-pattern__ex-sub" lang={contentLangTag}>{card.ex.reading}</p>}
                        {card.ex.ko && <p className="reader-pattern__ex-sub">{card.ex.ko}</p>}
                      </div>
                      {ttsSupported && <button className="word-detail-card__speak" onClick={() => speak(card.ex.text, materialLang, ttsOptsFor(ttsRate))}
                        aria-label={vt('예문 듣기')} title={vt('예문 듣기')} data-icon-action><ActionIcon name="audio"/></button>}
                    </div>
                  )}
                  {href && <Link href={href} className="reader-pattern__more">{`${tag} ${vt('문형 목록에서 보기')}`}<span aria-hidden="true">›</span></Link>}
                </article>
              );
            })}
          </section>
        )}

        {/* 단어 — 자료 토큰(이미 화면의 뜻·교정 반영), 요청 0. 줄 끝 상태 칸은 단어장과 같은 ☆ · 오늘 · 복습 · 졸업. */}
        {glosses.length > 0 && (
          <section className="reader-sentence__group" aria-labelledby="reader-sentence-words">
            <h3 className="reader-sentence__heading" id="reader-sentence-words">{vt('단어')}<span>{glosses.length}</span></h3>
            <ul className="reader-words">
              {glosses.map((g) => {
                const token = { ...json?.dictionary?.[g.tokenId], id: g.tokenId };
                const saveKey = token.sep_link || token.base_form || token.text;
                return (
                  <li key={g.key} className="reader-words__row">
                    <span className="reader-words__text" lang={contentLangTag}>{g.text}</span>
                    <span className="reader-words__reading" lang={contentLangTag}>{displayReading(g.reading, materialLang)}</span>
                    <span className="reader-words__meaning">{g.meaning}</span>
                    {canSave && koreanSaveReady(token) && <StatusPill status={wordStatus(g)} onSave={() => saveInlineVocabulary(token)} busy={!!inlineSaving[saveKey]} />}
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
    );
  };
  const leftPanelContent = leftPanelLoading || leftPanelResult ? renderSentencePanel() : (
    <div className="pdf-side__empty">{vt("텍스트를 드래그하면")}<br />{vt("번역과 맥락이 여기에")}</div>
  );

  // --dragging: 지정 드래그 중 바텀시트 포인터 투과 — 시트가 드래그 도중 자라
  // 경로를 덮어도 elementFromPoint가 밑의 토큰을 잡는다(useTokenRangeSelect 참조)
  return (
    <ViewerUiLocaleProvider value={uiLocale}>
    <div className="viewer-workspace-boundary" data-active={!!(classStudyActive&&classBoardLayout)}>
    <div className={`viewer-3col viewer-layout viewer-theme-${theme}${tokenRange.dragging ? ' viewer-3col--dragging' : ''}`}
      style={{...textbookThemeStyle(materialLang),'--board-ratio':`${classBoardRatio}%`,'--reader-font':readerFontFamily(materialLang,fontFamily),'--pinyin-size':`${pinyinSize}rem`,'--pinyin-cell':`${pinyinCell}px`}}
      lang={uiLocale} data-ui-locale={uiLocale} data-explanation-locale={effectiveExplanationLocale} data-reader-theme={theme} data-language={materialLang} data-class-study={classStudyActive} data-teaching-board={classStudyActive?classBoardLayout:''} data-inspector-open={inspectorOpen&&!modalBlocked}
      data-pron-spacing={materialLang==='Chinese'&&pronDisplay!=='none'?'reserved':'natural'}
      data-left-active={!!(leftPanelLoading || leftPanelResult)}
      data-reader-view={pagedActive?'paged':'scroll'} data-sentence-reserve={sentenceReserve||undefined}
      data-chat={conversation?'true':undefined}
      data-right-active={!!(dragTokens !== null || (selectedToken && isSheetOpen))}>

      {/* 중앙 — 뷰어 본문 */}
      {materialLang==='Chinese'&&fontFamily==='serif'&&<ChineseSerif rootRef={readerRef} onStatus={setFontStatus}/>}
      <div ref={classBoardHeaderTarget} className="teaching-board-topbar-host" hidden={!classStudyActive||!classBoardLayout}/>
      <div ref={classBoardTarget} className="teaching-board-host" hidden={!classStudyActive||!classBoardLayout}/>
      <div className="viewer-center" inert={dictationPickerOpen||!!dictationSentence?true:undefined} aria-hidden={dictationPickerOpen||!!dictationSentence?true:undefined} data-answer-hidden={dictationPickerOpen||!!dictationSentence}>
      {explanationLocale !== effectiveExplanationLocale && <p role="status">{vt('이 자료의 설명 언어는 한국어로 제공돼요.')}</p>}
      {!user && <ViewerGuestBanner vt={vt} signInHref={signInHref} pending={isPending} />}

        {/* 경로 줄(뷰어 정돈 A안) — 왼쪽 [← 자료실 · 형제 내비], 오른쪽 [도구]. 본문 위에는 경로·제목·도구만
            남고, 끝의 행동(읽기 완료·오늘 학습·다음 범위)은 본문 **아래**로 갔다(「끝은 끝에」). 예전 액션바는
            폰에서 두 줄(89px)로 꺾였고, 그 위에 뒤로가기 줄·시리즈 내비 줄이 따로 있었다. */}
        <div ref={classToolbarTarget} className="class-workspace-topbar" hidden={!classStudyActive}/>
        {!conversation&&<div className="viewer-topbar">
          {classStudyActive&&originalParams.get('returnTo')?.includes('view=history')&&<LibraryReturnLink className="viewer-back-link">{vt("← 수업 기록")}</LibraryReturnLink>}
          {!classStudyActive&&(material?.__local
            ? <Link href={`/class/${material.__team}`} className="viewer-back-link">{vt("← 팀 페이지")}</Link>
            : <LibraryReturnLink className="viewer-back-link viewer-back-link--icon" guest={guestReader} aria-label={vt(backTarget.label)} title={vt(backTarget.label)} data-icon-action><ActionIcon name="back"/></LibraryReturnLink>)}
          {composerOf(material) && <Link className="viewer-back-link" href={sourcePassageHref(material,originalParams.get('returnTo')) || `/viewer/${composerOf(material)?.parentId || id}?returnTo=${encodeURIComponent(originalParams.get('returnTo') || '/materials?view=owned')}`}>{passageOf(material)?`원본의 ${passageLocation(passageOf(material))}으로 ↗`:studiesOwnText(material)?'원본 화면 ↗':'현재 글과 첨부 원본 ↗'}</Link>}
          {siblingNav && (
            <div className="viewer-series-nav" title={siblingNav.label}>
              {siblingNav.prev ? (
                <Link href={classStudyNeighborHref(siblingNav.prev,studyContext,originalParams.get('returnTo'))} className="viewer-series-nav__btn" title={siblingNav.prev.title} aria-label={siblingNav.prevLabel} data-icon-action><ActionIcon name="previous"/></Link>
              ) : <span className="viewer-series-nav__btn viewer-series-nav__btn--disabled" aria-hidden="true"><ActionIcon name="previous"/></span>}
              {siblingNav.pos != null && (
                <span className="viewer-series-nav__position" title={siblingNav.label}>
                  {siblingNav.pos}/{siblingNav.total}
                </span>
              )}
              {siblingNav.next ? (
                <Link href={classStudyNeighborHref(siblingNav.next,studyContext,originalParams.get('returnTo'))} className="viewer-series-nav__btn" title={siblingNav.next.title} aria-label={siblingNav.nextLabel} data-icon-action><ActionIcon name="next"/></Link>
              ) : <span className="viewer-series-nav__btn viewer-series-nav__btn--disabled" aria-hidden="true"><ActionIcon name="next"/></span>}
            </div>
          )}
          {/* 도구는 도구끼리 오른쪽(v2-Q 축 그대로). 분석 중단은 지금 도는 분석에 대한 일시 제어라 여기.
              AD-R2(VIEWER-V2-ROUNDS-001 §5): 아이콘 + 보이는 짧은 라벨(듣기 · Aa · 학습). 접근 이름은 그대로라
              보이는 라벨이 이름 안에 든다(Aa는 「Aa 읽기 설정」 — WCAG 2.5.3). ⋯ 자료 관리는 「학습」 창 항목으로(설계 Q1 ③ — 시리즈 내비 + 소유자의
              390px 두 줄 해소), 자동 진행은 바닥 한 자리(단독 버튼 ↔ 문장 이동 막대 안, 설계 Q3 A)로 옮겼다. */}
          <div className="viewer-topbar__tools">
            {/* 중단은 하나만(FLOW-ADD-B6) — 보통은 분석 배너의 「중단」. 대화 화면은 배너를 숨기므로(conversation.css) 여기 둔다. */}
            {conversation && user?.id === material?.owner_id && reanalyzeMutation.isPending && (
              <button onClick={stopReanalysis} disabled={reanalyze.committing} className="grammar-btn grammar-btn--danger">{vt("분석 중단")}</button>
            )}
            {ttsSupported && <ListenControls assumeSupported={!!ssrFirst.current} text={material?.raw_text} language={materialLang} stopSignal={speechStopKind} playbackRate={TTS_RATES[ttsRate].web} rateLabel={TTS_RATES[ttsRate].label} onRateCycle={()=>settings.setTtsRate(nextTtsRate(ttsRate))} onSentence={handleListenSentence} followActive={listenFollowable} compact uiLocale={uiLocale} />}
            <button ref={settingsTrigger} className="viewer-tool viewer-tool--aa" aria-label={`Aa ${vt("읽기 설정")}`} title={vt("읽기 설정")} aria-haspopup="dialog" onClick={() => setSettingsOpen(true)}>
              <span aria-hidden="true">Aa</span>
            </button>
            <button className="viewer-tool" aria-haspopup="dialog" onClick={()=>changeModal('activities',true)}>
              <ActionIcon name="book"/><span>{vt("학습")}</span>
            </button>
          </div>
        </div>}
      {/* 쪽 넘김 보기(READER-PAGED-001)의 흐름 — 상단 막대 아래 전부(제목·본문·「다 읽었다면」·다음 편·토론)가 쪽으로
          나뉜다. 스크롤 보기(data-reader-pages="scroll")에서는 아무 규칙도 없는 평범한 블록이다(지금 그대로). */}
      <div className="reader-pages-frame">
      <div ref={setPagesEl} className="reader-pages" data-reader-pages={pagedActive?'paged':'scroll'}
        data-section-head={readerSections && section > 0 ? 'off' : undefined} data-section-tail={readerSections && section < readerSections.length - 1 ? 'off' : undefined}>
      {(originalParams.has('sourceEntry')||originalParams.has('sourceQuote'))&&<ClassSourceFocus material={material} user={user} params={originalParams} tokenRefs={tokenRefs} onResolve={(target,source)=>{
        closeWordCard();clearAnalysisPanels();tokenRange.clearRange();setPickedKey(null);setSelectedRangeText(source.quote);
        if(target.first===target.last&&json.dictionary[target.first]?.text===source.quote){setSelectedToken({...json.dictionary[target.first],id:target.first});setIsSheetOpen(true);setRightSheetSignal(v=>v+1);}
        else {tokenRange.restoreRange(target.first,target.last);setRestoredClassSource({materialId:String(material.id),quote:source.quote,anchor:classAnchorAt(textbookStream(json).text,target.start,target.end,source.quote)});setLeftPanelText(source.quote);const from=json.sequence.indexOf(target.first),to=json.sequence.indexOf(target.last);setDragTokens(json.sequence.slice(from,to+1).filter(tid=>json.dictionary[tid]?.pos!=='개행').map(tid=>({...json.dictionary[tid],id:tid})));setRightSheetSignal(v=>v+1);}
      }}/>}
      {user&&originalParams.get('returnTo')?.startsWith('/class/')&&<ClassCopyNotice key={String(id)} material={material} user={user} returnTo={originalParams.get('returnTo')}/>}
      {/* 대화는 채팅 머리 한 줄이 제목·메뉴를 맡는다(ConversationThread) — 읽기 머리·통계는 그리지 않는다. */}
      {!conversation&&<header className="page-header viewer-header">
        <p className="reader-metadata reader-edition">{vt(languageInfo?.labelKo || langNameKo(materialLang))}{material?.processed_json?.metadata?.level ? ` · ${material.processed_json.metadata.level}` : ''} · {vt(material.visibility === 'public' ? '공개 읽기' : '내 자료')}</p>
        {/* FLOW-ADD-A4: 원본 행을 학습으로 연 경우(사본 아님)는 같은 글이라 「학습에 사용한 본문」 안내를 쓰지 않는다. */}
        {composerOf(material) && !studiesOwnText(material) && <p className="reader-metadata">{passageOf(material)?`${passageLocation(passageOf(material))}에서 고른 학습 구간이에요. 원본은 위의 링크에서 열 수 있어요.`:'학습에 사용한 본문이에요. 현재 글은 위의 링크에서 열 수 있어요.'}</p>}
        {titleEditing && user?.id === material?.owner_id && !composerOf(material) ? (
          <form
            onSubmit={e => { e.preventDefault(); updateTitleMutation.mutate(titleDraft); }}
            style={{ display: 'flex', gap: 6, alignItems: 'center', flex: 1 }}
          >
            <input
              type="text"
              value={titleDraft}
              onChange={e => setTitleDraft(e.target.value)}
              onKeyDown={e => e.key === 'Escape' && setTitleEditing(false)}
              aria-label={vt("자료 제목")}
              autoFocus
              className="form-input"
              style={{ fontSize: '1.1rem', fontWeight: 600, padding: '6px 10px', flex: 1 }}
              maxLength={200}
            />
            <Button size="sm" type="submit" disabled={updateTitleMutation.isPending || !titleDraft.trim()}>{vt("저장")}</Button>
            <Button size="sm" variant="ghost" type="button" onClick={() => setTitleEditing(false)}>{vt("취소")}</Button>
          </form>
        ) : (
          /* `편집`이 h1 **안** 인라인이라 상첨자처럼 떠 제목의 일부로 읽혔다. h1은
             그라디언트 텍스트라 버튼 글자까지 그 클립에 얹혀 있었고, hover 색을 JS로
             매만지고 있었다(:hover가 할 일). 밖으로 빼고 baseline으로 맞춘다.
             ※ 여기 있던 `flex: 1`은 죽은 값이었다 — 부모(.page-header)가 flex가 아니다. */
          <div className="viewer-titlerow">
            <h1 className="page-header__title" lang={contentLangTag}>{viewerTitle}</h1>
            {user?.id === material?.owner_id && !composerOf(material) && !canonicalLiteratureLocked && (
              <button
                ref={titleEditRef}
                className="viewer-title-edit"
                onClick={() => { setTitleDraft(material.title); setTitleEditing(true); }}
                title={vt("제목 편집")}
                aria-label={vt("제목 편집")} data-icon-action
              ><ActionIcon name="edit"/></button>
            )}
          </div>
        )}
        {!classStudyActive&&<LibrarySaveButton material={material}/>}
        {user && material?.visibility === 'public' && material?.owner_id !== user.id && (
          <ReportMaterialButton materialId={material.id} userId={user.id} toast={toast} />
        )}
        {/* 배지 3종은 여태 header의 **직계 자식**이었다 — 래퍼가 없어 폭이 제각각이었고
            (inline-block 하나 vs 전체 폭 둘) 세로도 3줄을 먹었다. 한 줄로 모은다.
            인라인 style 3벌은 공용 클래스로 — v2-K R1 토큰화가 남긴 나머지다. */}
        {savedWordsError && <p role="alert">{vt("저장한 단어를 불러오지 못했어요.")} <button type="button" onClick={() => refetchSavedWords()}>{vt("다시 시도")}</button></p>}
        {!badgesDismissed && ((user && dueInMaterial > 0) || coverage || collectedInMaterial > 0) && (
          <div className="viewer-badges">
            {user && dueInMaterial > 0 && (
              <span className="viewer-badge viewer-badge--due" title={vt("복습할 것")}>
                {vt('{count}개 복습 가능', {count: dueInMaterial})}</span>
            )}
            {/* 통계 줄 한 덩어리(AD-R2 §5 「크롬 정리」): 커버리지 · 이 자료에서 담은 수 → 단어장. 수집 칩은 #1331이
                지웠고(전체 단어장 수였다), 여기서는 이 자료 기준 수로 같은 줄에 되돌린다(설계 Q4). */}
            {(coverage || collectedInMaterial > 0) && (
              <span className="viewer-badge viewer-stats">
                {coverage && <span title={vt("담은 표현과 '이미 알아요' 표시를 합쳐 센 값 — 서재 맞춤도와 같은 계산이에요")}>{vt('이 글에서 아는 말 {percent}% · 새 단어 {count}개', {percent: Math.round(coverage.coverage * 100), count: coverage.unknown})}</span>}
                {coverage && collectedInMaterial > 0 && ' · '}
                {collectedInMaterial > 0 && <Link href={materialReviewHref} prefetch={false} className="viewer-stats__vocab">{withCountSlot(vt('{count}개 수집 · 이 자료 표현 복습', {count: COUNT_SLOT}),
                  <span key={collectPopKey} className={`viewer-stats__count${collectPopKey ? ' viewer-badge--pop' : ''}`}>{collectedInMaterial}</span>)}</Link>}
              </span>
            )}
            <button type="button" className="viewer-badges__close" aria-label={vt('단어 현황 닫기')} title={vt('단어 현황 닫기')} onClick={dismissBadges} data-icon-action><ActionIcon name="close"/></button>
          </div>
        )}
        {/* AD-R4 PR③ 「뜻 확인 필요 N개 [보기]」(설계서 §6.1·§6.4) — 통계 줄 아래 한 줄. 소유자만 · N>0만 · ✕는 이 viewerRevision 동안. 「AI」 표시 없음. */}
        {senseReviewShown && (
          <p className="viewer-sense-review-line">
            <span aria-hidden="true" className="viewer-sense-review-line__icon">ⓘ</span>
            <span className="viewer-sense-review-line__text">{vt('뜻 확인 필요 {count}개', {count: senseReviewList.length})}</span>
            <button type="button" className="btn btn--ghost btn--sm viewer-sense-review-line__open" aria-expanded={senseReviewOpen} onClick={openSenseReview}>{vt('보기')}</button>
            <button type="button" className="viewer-sense-review-line__close" aria-label={vt('뜻 확인 필요 알림 닫기')} title={vt('뜻 확인 필요 알림 닫기')} onClick={dismissSenseReview} data-icon-action><ActionIcon name="close"/></button>
          </p>
        )}
      </header>}
      {!originalParams.get('sourceEntry')&&!originalParams.get('sourceQuote')&&<ReadingSourceFocus rawText={material?.raw_text} materialId={id} ready={!!material?.processed_json?.sequence?.length} json={material?.processed_json} onTarget={setSourceFocusId} resolveToken={sectionTokenElement} />}
      {/* 위치 저장 실패 알림 — 영역은 늘 두고 내용만 넣는다. 보이는 줄의 글은 한 번만 읽히게 숨기고 「다시 저장」이 이유를 가리킨다. */}
      <span className="sr-only" role="status" id="viewer-position-notice">{positionError ? vt("읽기 위치를 저장하지 못했어요.") : ''}</span>
      {positionError && <div className="error-banner"><span aria-hidden="true">{vt("읽기 위치를 저장하지 못했어요.")}</span><button type="button" className="btn btn--ghost" aria-describedby="viewer-position-notice" onClick={retryPosition}>{vt("다시 저장")}</button></div>}

      {/* 출처 표기(v2-F R5) — CC BY는 **표기가 라이선스 조건**이다. `metadata.source`가
          저장만 되고 어디에도 안 보이던 것을 여기서 드러낸다(저장은 표기가 아니다).
          라이선스를 모르는 개인 반입분에도 채널·원본 링크는 준다 — 어차피 필요한 정보다. */}
      {(() => {
        const at = attributionParts(materialSource(material));
        if (!at) return null;
        return (
          <p className="viewer-attribution">{vt("출처:")} {at.channel || '유튜브'}
            {at.license && <> · <span className="viewer-attribution__license">{at.license}</span></>}
            {at.url && <> · <a href={at.url} target="_blank" rel="noopener noreferrer">{at.text ? vt("원문 보기") : vt("원본 보기")}</a></>}
          </p>
        );
      })()}

      {/* 아오조라 정본 책 출처(설계 §3.4 · 목업 C) — 유튜브·PDF와 **같은 한 줄 문법**. 青空文庫·底本·입력·교정·도서 카드와 「우리가 바꾼 점」을
          보이게 한다(저장은 표기가 아니다). 크레딧은 자료 metadata가 아니라 정본 대조표(manifest.generated.json)에서 읽고, 자료 원문이
          그 장의 정본과 같을 때만 그린다 — 남의 공개 자료에 꾸며 넣은 아오조라 metadata로는 이 줄이 생기지 않는다(AOZORA-P0-2). */}
      {(() => {
        const lit = literatureAttributionParts(canonicalLiterature);
        if (!lit) return null;
        return (
          <p className="viewer-attribution">{vt("출처:")} {lit.provider}
            {lit.sourceBook && <> · {vt("底本 {book}", { book: lit.sourceBook })}</>}
            {lit.inputter && <> · {vt("입력 {name}", { name: lit.inputter })}</>}
            {lit.proofreader && <> · {vt("교정 {name}", { name: lit.proofreader })}</>}
            {lit.publicDomain && <> · <span className="viewer-attribution__license">{vt("원작 퍼블릭 도메인")}</span></>}
            {lit.cardUrl && <> · <a href={lit.cardUrl} target="_blank" rel="noopener noreferrer">{vt("도서 카드 보기")}</a></>}
            {lit.editNote && <span className="viewer-attribution__muted"> · {vt("루비는 독음 보조, 장 분할은 manabi 편집")}</span>}
            {lit.smallKanaNote && <span className="viewer-attribution__muted"> · {vt("글꼴에 없는 작은 가나는 보통 크기로")}</span>}
            {lit.unproofreadNote && <span className="viewer-attribution__muted"> · {vt("青空文庫 교정 전 입력본")}</span>}
          </p>
        );
      })()}

      {/* Standard Ebooks 정본 책 출처(LIT-SRC-EN-1) — 같은 한 줄 문법. 크레딧은 정본 대조표(standardebooks/manifest.generated.json)에서,
          자료 원문이 그 장의 정본과 같을 때만:  출처: Standard Ebooks · Lewis Carroll, 1865 · 원작 퍼블릭 도메인 · 판 보기 · 장 분할·글자 정리는 … */}
      {(() => {
        const se = standardEbooksAttributionParts(canonicalLiterature);
        if (!se) return null;
        return (
          <p className="viewer-attribution">{vt("출처:")} Standard Ebooks
            {se.author && <> · <span lang="en">{se.author}{se.publishedYear ? `, ${se.publishedYear}` : ''}</span></>}
            {se.translator && <> · {vt("번역")} <span lang="en">{se.translator.name}{se.translator.publishedYear ? `, ${se.translator.publishedYear}` : ''}</span></>}
            {se.publicDomain && <> · <span className="viewer-attribution__license">{vt("원작 퍼블릭 도메인")}</span></>}
            {se.url && <> · <a href={se.url} target="_blank" rel="noopener noreferrer">{vt("판 보기")}</a></>}
            {se.editNote && <span className="viewer-attribution__muted"> · {vt(se.notesNote ? "장 분할·글자 정리는 manabi 편집, 삽화·미주는 싣지 않음" : "장 분할·글자 정리는 manabi 편집, 삽화는 싣지 않음")}</span>}
          </p>
        );
      })()}

      {/* Wikisource 정본 책 출처(LIT-SRC-WS-1) — 같은 한 줄 문법. 크레딧은 정본 대조표(wikisource/manifest.generated.json)에서, 자료 원문이
          그 장의 정본과 같을 때만. 전사·교정은 CC BY-SA 4.0이라 라이선스 링크를 함께 건다:
          출처: 위키문헌 · 鲁迅, 1919 · 원작 퍼블릭 도메인 · 전사 CC BY-SA 4.0 · 원문 보기 · 장 분할·글자 정리는 …
          공공누리 제1유형 저작물(쉽고 바르게 읽는 3·1독립선언서)은 「공공누리 제1유형 · 배포 기관 …」(출처 표시 의무). */}
      {(() => {
        const ws = wikisourceAttributionParts(canonicalLiterature);
        if (!ws) return null;
        return (
          <p className="viewer-attribution">{vt("출처:")} {vt("위키문헌")}
            {ws.author && <> · <span lang={{ zh: 'zh-Hans', fr: 'fr', ko: 'ko', en: 'en' }[ws.wiki]}>{ws.author}{ws.publishedYear ? `, ${ws.publishedYear}` : ''}</span></>}
            {ws.translator && <> · {vt("번역")} <span lang={{ zh: 'zh-Hans', fr: 'fr', ko: 'ko', en: 'en' }[ws.wiki]}>{ws.translator.name}{ws.translator.publishedYear ? `, ${ws.translator.publishedYear}` : ''}</span></>}
            {ws.publicDomain && <> · <span className="viewer-attribution__license">{vt("원작 퍼블릭 도메인")}</span></>}
            {ws.ccBySa && <> · <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.ko" target="_blank" rel="noopener noreferrer license">{vt("전사 CC BY-SA 4.0")}</a></>}
            {ws.kogl && <> · <a href="https://www.kogl.or.kr/info/licenseType1.do" target="_blank" rel="noopener noreferrer license">{vt("공공누리 제1유형")}</a> · {vt("배포 기관")} <span lang="ko">{ws.kogl}</span></>}
            {ws.url && <> · <a href={ws.url} target="_blank" rel="noopener noreferrer">{vt("원문 보기")}</a></>}
            {ws.editNote && <span className="viewer-attribution__muted"> · {vt("장 분할·글자 정리는 manabi 편집, 삽화·주석은 싣지 않음")}</span>}
            {ws.scriptNote && <span className="viewer-attribution__muted"> · {vt("간체·번체는 위키문헌 글자 변환")}</span>}
          </p>
        );
      })()}

      {/* 퍼블릭 도메인 전자책 사이트 정본 책 출처(LIT-SRC-PD-1) — 같은 한 줄 문법. 사이트의 저작권 표시는 그 나라 기준이라 한국 판정을 적는다:
          출처: Faded Page · Albert Camus, 1942 · 한국에서 퍼블릭 도메인 · 책 쪽 보기 · 장 분할·글자 정리는 manabi 편집, 삽화는 싣지 않음 */}
      {(() => {
        const pd = pdSiteAttributionParts(canonicalLiterature);
        if (!pd) return null;
        return (
          <p className="viewer-attribution">{vt("출처:")} {pd.siteName}
            {pd.author && <> · <span lang={material?.processed_json?.metadata?.language === 'French' ? 'fr' : 'en'}>{pd.author}{pd.publishedYear ? `, ${pd.publishedYear}` : ''}</span></>}
            {pd.translator && <> · {vt("번역")} <span lang={material?.processed_json?.metadata?.language === 'French' ? 'fr' : 'en'}>{pd.translator.name}{pd.translator.publishedYear ? `, ${pd.translator.publishedYear}` : ''}</span></>}
            {pd.publicDomain && <> · <span className="viewer-attribution__license">{vt("한국에서 퍼블릭 도메인")}</span></>}
            {pd.url && <> · <a href={pd.url} target="_blank" rel="noopener noreferrer">{vt("책 쪽 보기")}</a></>}
            {pd.editNote && <span className="viewer-attribution__muted"> · {vt(pd.notesNote ? "장 분할·글자 정리는 manabi 편집, 삽화·미주는 싣지 않음" : "장 분할·글자 정리는 manabi 편집, 삽화는 싣지 않음")}</span>}
          </p>
        );
      })()}

      {/* PDF 출처 — 유튜브 출처와 **같은 한 줄 문법**(뷰어 정돈 A안). 예전엔 148px 카드(제목·쪽·총쪽·원본
          링크·다음 범위 버튼)였다. 「다음 p.N 분석」은 성격이 「다음 편」이라 본문 아래 다음 카드로 갔다.
          역방향 다리(v2-H R2)는 그대로 — 돌아갈 자리는 자료 행이 이미 안다(page_start). */}
      {sourcePdf && material.page_start && (
        <p className="viewer-attribution">{vt("출처: PDF 《")}{sourcePdf.title}》 p.{material.page_start}-{material.page_end}
          <span className="viewer-attribution__muted"> / {sourcePdf.page_count}p</span>
          {' · '}<Link href={pdfViewerHref(sourcePdf.id, material.page_start)}>{vt("원본 PDF 보기 →")}</Link>
        </p>
      )}

      {/* 「그림 한 장 읽기」 작품 정보 카드(ART-P0-3 목업) — 그림 · 제목 · 작가 · 소장 · 그림 속 장소 · 찾아볼 것, 그 아래 해설 출처 한 줄.
          값은 카탈로그 해시 대조를 통과한 장(useArtBookChapter)에서만 온다 — 남의 공개 자료에 꾸며 넣은 provider 'art' metadata로는 생기지 않는다. */}
      {artBookChapter?.card && <ViewerArtCard chapter={artBookChapter} vt={vt} />}

      {/* Reading Progress Bar */}
      {isDone && (
        <div className="viewer-progress-bar" aria-label={`읽기 진행률 ${readProgress}%`} data-page-ignore>
          <div className="viewer-progress-bar__fill" style={{ width: `${readProgress}%` }} />
          <span className="viewer-progress-bar__label">{readProgress}%</span>
        </div>
      )}

      {/* (액션바 자리) — 도구는 경로 줄 오른쪽으로, 행동은 본문 아래 「다 읽었다면」으로 갔다(뷰어 정돈 A안). */}

      {/* 재분석 패널 — position:fixed 중앙이라 설정 카드 해체 후에도 독립 배치(트리 위치 무관) */}
      {user?.id === material?.owner_id && reanalyzePanel && (
        <ViewerModal uiLocale={uiLocale} title={vt("자료 관리")} onClose={()=>setReanalyzePanel(null)}>
          {reanalyzePanel === 'menu' && (
            <div className="reader-manage">
              <button className="reanalyze-panel__item" onClick={requestFullReanalyze}>
                <strong>{vt("전체 분석")}</strong>
                <span>{vt("처음부터 다시 분석해요")}</span>
              </button>
              <button className="reanalyze-panel__item" onClick={() => { setReanalyzePanel('pick'); setSelectedParas(new Set()); }}>
                <strong>{vt("부분 분석")}</strong>
                <span>{vt("문단을 골라 분석해요")}</span>
              </button>
              {!composerOf(material) && !artBookLocked && !canonicalLiteratureLocked && <button className="reanalyze-panel__item" onClick={() => { setReanalyzePanel(null); setSourceEditOpen(true); }}>
                <strong>{vt("원문 수정")}</strong>
                <span>{vt("텍스트를 고치면 바뀐 줄만 분석해요")}</span>
              </button>}
              {/* 작성기 학습본(오너 승인 2026-11-06 KST, 목업 NjLshHiUy6zi66YfEofQ1d ①) — 「원문 수정」 자리 · 모양 그대로, 원본의 작성기 수정 화면으로 가는 링크만. */}
              {composerOf(material)?.role === 'study' && composerOf(material)?.parentId && <Link className="reanalyze-panel__item" href={`/materials/${encodeURIComponent(composerOf(material).parentId)}/edit?returnTo=${encodeURIComponent(originalParams.get('returnTo') || '/materials?view=owned')}`} onClick={() => setReanalyzePanel(null)}>
                <strong>{vt("원본에서 수정 ↗")}</strong>
                <span>{vt("직접 쓴 원본 글을 고쳐요 · 고친 글로 공부하면 새 학습으로 이어져요")}</span>
              </Link>}
              {canonicalLiteratureLocked && <p className="reader-metadata">{vt("정본 책이라 원문은 고칠 수 없어요")} · {vt("단어 뜻·발음 교정과 다시 분석은 그대로 쓸 수 있어요")}</p>}
              {artBookLocked && <p className="reader-metadata">{vt("정본 책이라 원문은 고칠 수 없어요")} · {vt("단어 뜻·발음 교정과 다시 분석은 그대로 쓸 수 있어요")}</p>}
            </div>
          )}
          {reanalyzePanel === 'confirm-full' && (
            <div className="reader-manage" role="group" aria-labelledby="reanalyze-confirm-title">
              <p id="reanalyze-confirm-title" style={{ fontWeight: 600, margin: '16px 0 6px' }}>{vt("전체 분석을 다시 할까요?")}</p>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', margin: '0 0 12px', lineHeight: 1.6 }}>{vt("지금 분석 결과를 새 결과로 바꿔요. 직접 고친 뜻·단어 경계는 같은 자리에 남은 것만 이어져요.")}</p>
              <div className="reanalyze-panel__actions">
                <button className="btn btn--ghost btn--sm" onClick={() => setReanalyzePanel('menu')}>{vt("취소")}</button>
                <button className="btn btn--primary btn--sm" onClick={startFullReanalyze}>{vt("전체 분석")}</button>
              </div>
            </div>
          )}
          {reanalyzePanel === 'pick' && (
            <div className="reader-manage reader-manage--pick">
              <div className="reanalyze-panel__header">
                <span style={{ fontWeight: 600, fontSize: '0.88rem' }}>{vt("문단 선택")}</span>
                <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{vt('{count}개 선택', {count: selectedParas.size})}</span>
              </div>
              <div className="reanalyze-panel__list">
                {paragraphs.map(p => (
                  <label key={p.index} className="reanalyze-panel__para">
                    <input
                      type="checkbox"
                      checked={selectedParas.has(p.index)}
                      onChange={() => togglePara(p.index)}
                    />
                    <span className="reanalyze-panel__preview">{p.preview}</span>
                    <span className="reanalyze-panel__lines">{vt('{count}줄', {count: p.lineCount})}</span>
                  </label>
                ))}
              </div>
              <div className="reanalyze-panel__actions">
                <button className="btn btn--ghost btn--sm" onClick={() => setReanalyzePanel(null)}>{vt("취소")}</button>
                <button className="btn btn--primary btn--sm" onClick={startPartialReanalyze} disabled={selectedParas.size === 0}>
                  {vt('{count}개 문단 분석', {count: selectedParas.size})}</button>
              </div>
            </div>
          )}
        </ViewerModal>
      )}

      {/* (책 챕터 내비 바 자리) — 경로 줄의 형제 내비(siblingNav)와 본문 아래 다음 카드로 갔다(뷰어 정돈 A안). */}

      {/* 네트워크가 죽어 캐시 사본으로 살아난 화면임을 알린다(v2-N R1) */}
      {material?.__offline && <OfflineNotice what="자료" />}

      {/* Reader Area — 인앱 토큰 범위 지정(드래그) 이벤트는 여기서 위임 수신 */}
      <div
        ref={attachReader}
        className={`reader-area reader-area--${theme}${focusMode && (pickedKey !== null || tokenRange.range || listenTokens?.size) ? ' reader-area--focus' : ''}${focusMode && listenTokens?.size ? ' reader-area--focus-listen' : ''}${wordStateHl ? ' reader-area--hl' : ''}${paceDwell ? ' reader-area--pacing' : ''}${paceDwell && paceHeld ? ' reader-area--pacing-hold' : ''}`}
        style={{
          // 대화 말풍선은 메신저 글자 크기 — 읽기 설정이 더 작으면 그 값을 따른다.
          fontSize: conversation ? `min(${fontSize}rem, 1.0625rem)` : `${fontSize*(classStudyActive&&classBoardLayout==='split'?.8:1)}rem`,
          fontFamily: readerFontFamily(materialLang,fontFamily),
          gap: `max(${lineGap}px, var(--hl-row-gap-min, 0px)) ${zhGrid ? 0 : charGap}rem`, '--char-gap': `${charGap}rem`,
          // 체류 표시는 CSS 애니메이션이 시간을 잰다 — JS 프레임 루프 0(설계 §7①).
          ...(paceDwell ? { '--pace-dwell': `${paceDwell}ms` } : null),
        }}
        onPointerDown={tokenRange.handlePointerDown}
        onClickCapture={tokenRange.handleClickCapture}
        onClick={handleReaderBlankClick}
      >
        {/* 이합사 연결 아치 오버레이 — reader-area(position:relative, 그립 선례) 좌표계 */}
        <svg ref={sepArcRef} className="sep-arc" aria-hidden="true" />
        {/* 쪽 넘김 보기의 글자 크기 탐침(1em) — rem·글자 크기가 바뀌면 쪽을 다시 나눈다(usePagedReader). */}
        <span className="reader-page-probe" data-page-probe aria-hidden="true" />
        {/* 대화는 못 한 줄을 화면이 알아서 채운다(CONV-CHAT-001 ①) — 분석 · 복구 배너는 conversation.css가 대화 화면(data-chat)에서 숨긴다. */}
        {/* 분석 · 복구 진행 알림 — 영역은 배너 밖에 늘 두고 내용만(LOADING-ANNOUNCE-001 ③). 배너의 보이는 줄은 한 번만 읽히게 숨긴다. */}
        <span className="sr-only" role="status">{isAnalyzing && !needsRecovery ? withCount(vt(analyzingLine), announcedProgress(analysisProgress?.processed, analysisProgress?.total)) : recoveryShown ? recoveryLine(announcedProgress(reanalyze.recovery?.completed, reanalyze.recovery?.total)) : reanalyze.doneNotice ? vt(reanalyze.doneNotice) : ''}</span>
        {isAnalyzing && !needsRecovery && (
          <div className="analyzing-banner">
            <span className="analyzing-banner__line" aria-hidden="true">{withCount(vt(analyzingLine), analysisProgress?.processed)}</span>
            <div style={{ display: 'flex', gap: '8px' }}>
              {/* 이 탭에서 도는 분석은 알아서 갱신된다 — 「새로고침」은 다른 탭 · 서버 작업이 분석 중일 때만(FLOW-ADD-B6). */}
              {!reanalyzeMutation.isPending && <button onClick={() => refetch()} className="analyzing-banner__refresh">{vt("새로고침")}</button>}
              {user?.id === material?.owner_id && reanalyzeMutation.isPending && (
                <button onClick={stopReanalysis} disabled={reanalyze.committing} className="analyzing-banner__refresh analyzing-banner__stop">{vt("중단")}</button>
              )}
            </div>
            {analysisProgress && !reanalyze.committing && (
              <div className="analyzing-banner__bar" aria-hidden="true"><div style={{ width: `${Math.round((analysisProgress.processed / analysisProgress.total) * 100)}%` }} /></div>
            )}
          </div>
        )}

        {recoveryShown && (
          <div className="analyzing-banner" style={{ background: 'var(--warning-tint)', borderColor: 'color-mix(in srgb, var(--warning-bright) 40%, transparent)' }}>
            <span className="analyzing-banner__line" aria-hidden="true">{recoveryLine(reanalyze.recovery?.completed)}</span>
            <div style={{ display: 'flex', gap: '8px' }}>
              {reanalyzeMutation.isPending
                ? <button onClick={stopReanalysis} disabled={reanalyze.committing} className="analyzing-banner__refresh analyzing-banner__stop">{vt("중단")}</button>
                : <button onClick={() => reanalyze.mutation.mutate({ resume: true })} className="analyzing-banner__refresh" style={{ background: 'var(--reader-accent)' }}>{vt("▶ 이어서 분석")}</button>
              }
            </div>
          </div>
        )}

        {isPending && (
          <div className="analyzing-banner">
            <span>{composerOf(material) ? '저장한 본문이에요. 표현을 공부할 때 분석을 시작해 주세요.' : '이 챕터는 아직 분석 전이에요 — 원문은 그대로 읽을 수 있어요.'}</span>
            {user?.id === material?.owner_id && (
              reanalyzeMutation.isPending
                ? <button onClick={stopReanalysis} disabled={reanalyze.committing} className="analyzing-banner__refresh analyzing-banner__stop">{vt("중단")}</button>
                : <button onClick={startFullReanalyze} className="analyzing-banner__refresh">{composerOf(material) ? '본문 분석하기' : '이 챕터 분석하기'}</button>
            )}
          </div>
        )}

        {isFailed && (
          <div className="analyzing-banner analyzing-banner--error">
            <span>{vt("분석하지 못했어요.")}</span>
            {reanalyzeMutation.isPending
              ? <button onClick={stopReanalysis} disabled={reanalyze.committing} className="analyzing-banner__refresh analyzing-banner__stop">{vt("중단")}</button>
              : <button onClick={startFullReanalyze} className="analyzing-banner__refresh">{vt("재분석")}</button>
            }
          </div>
        )}

        {(() => {
          // raw_text 줄 분리 (헤딩 감지 + showRaw 렌더 공용)
          const rawLines = material?.raw_text?.split('\n') ?? [];

          // 헤딩 감지: 명시적 # 마크다운 또는 휴리스틱 자동 감지 (대사 오탐 가드 포함 — #988)
          const HEADING_CLASS = { 1: 'viewer-h1', 2: 'viewer-h2', 3: 'viewer-h3' };
          const headingLevels = computeHeadingLevels(rawLines);

          function getHeadingLevel(lineText, lineIdx) {
            if (lineIdx != null && headingLevels[lineIdx] != null) return headingLevels[lineIdx];
            if (!lineText) return 0;
            const m = lineText.match(/^(#{1,3})\s/);
            return m ? m[1].length : 0;
          }

          const showRaw = (isAnalyzing || isPending || needsRecovery) && rawLines.length > 0;

          // lineIdx → [tokenId, ...] 맵 구성
          const tokensByLine = new Map();
          if (showRaw) {
            json.sequence.forEach(tokenId => {
              const m = tokenId.match(/^(?:id|failed)_(\d+)_/);
              if (m) {
                const li = parseInt(m[1]);
                if (!tokensByLine.has(li)) tokensByLine.set(li, []);
                tokensByLine.get(li).push(tokenId);
              }
            });
          }

          // 줄머리 금칙 표시는 자료 단위 useMemo(kinsokuMarks)를 그대로 쓴다.
          const zhMarks = kinsokuMarks;

          // 문장 전체 지정 막대(.line-pick) — 낱말 칸(ReaderToken)과 분석 실패 칸이 같은 동작을 쓴다.
          linePickRef.current = (lineHead) => {
            tokenRange.clearRange(); // 범위 지정 이펙트와 상호 배타
            setPickedKey(lineHead.key); // 문장 전체 지정 이펙트
            setSelectedRangeText(lineHead.text); // 문법 버튼 활성 경로
            // 집중 모드 단일 규칙: 지정 '밖' 막대 = 순수 이동(지정 먼저), 지정된
            // 문장의 막대 재탭 = 본래처럼 전체 분석. 집중 꺼짐 = 항상 분석.
            if (focusMode && pickedKey !== lineHead.key) clearAnalysisPanels();
            else runSelectionAnalysis(lineHead.text);
          };
          const linePickLabel = vt("문장 전체 분석");

          const renderToken = (tokenId, lineHead = null, picked = false, paceSlice = null) => {
            const zhStyle = zhKinsokuStyle(zhMarks?.get(tokenId));
            // 체류 선의 자기 몫 구간(v2-I R1b) — 오른쪽부터 물러나므로 마지막 토큰이 먼저 빈다.
            const paceStyle = paceSlice || zhStyle
              ? { ...(paceSlice ? { '--pace-from': paceSlice.from, '--pace-to': paceSlice.to } : null), ...zhStyle }
              : undefined;
            const token = json.dictionary[tokenId];
            if (!token) return null;
            // 막대 지정(줄 전체)과 인앱 범위 지정이 같은 이펙트 언어를 공유한다(#1002)
            const inRange = tokenRange.rangeTokenIds?.has(tokenId) ?? false;
            const pickedClass = picked || inRange ? ' word-token--picked' : '';
            // 줄 첫 토큰에만 문장 전체 지정 막대 — 한자와 같은 라인박스에 인라인으로 앉혀
            // 루비(요미가나·병음) 유무와 무관하게 본문 글자 높이에 정렬된다.
            const shownText = scriptSurfaces?.get(tokenId) ?? token.text; // 번체로 읽기 — 화면 글자만(LIT-SRC-WS-1)
            if (token.failed) {
              const linePick = lineHead ? (
                <button
                  className="line-pick"
                  aria-label={linePickLabel}
                  title={linePickLabel}
                  onMouseUp={e => e.stopPropagation()}
                  onClick={e => { e.stopPropagation(); onReaderLinePick(lineHead); }}
                />
              ) : null;
              return (
                <div key={tokenId} ref={el => { if (el) tokenRefs.current[tokenId] = el; else delete tokenRefs.current[tokenId]; }}
                  data-tid={tokenId}
                data-source-token={tokenId}
                data-source-text={token.text}
                  className={`word-token word-token--failed${pickedClass}${sourceFocusId === tokenId ? ' learning-source-highlight' : ''}`} style={paceStyle} title={vt("분석하지 못했어요. 재분석 버튼을 눌러 주세요")}>
                  {linePick}
                  <span className="furigana" />
                  <span className="surface">{zhGrid ? <ZhText text={shownText} /> : shownText}</span>
                  <span className="failed-marker">!</span>
                </div>
              );
            }
            const {isSaved, isDue, isKnown:tokKnown, highlight:hlClass} = tokenDisplayState(token);
            // 덩어리(JA-UNITS-001): 고른 덩어리의 조각은 한 바탕으로 이어 칠하고, 문형 덩어리는 정본 문형 밑줄을 늘 단다.
            const chunk = readerChunks?.get(tokenId);
            const chunkSelected = !!(chunk && isSheetOpen && selectedToken?.__chunk?.ids?.includes(tokenId));
            const tokenSelected = (selectedToken?.id === tokenId && isSheetOpen) || chunkSelected;
            const patternMarked = chunk?.kind === 'pattern' || !!visibleScan?.byToken.has(tokenId);
            // 루비 조각 · 발음 가림 · 문형 밑줄 · 단어 조작 마크업은 ReaderToken(memo)이 그린다 — 바뀐 낱말만 다시 그린다(VIEWER-TAP-PERF-001).
            return (
              <ReaderToken key={tokenId} tokenId={tokenId} token={token} tokenRefs={tokenRefs}
                className={`word-token ${isSaved ? 'word-token--saved' : ''} ${isDue ? 'word-token--due' : ''}${hlClass ? ` ${hlClass}` : ''}${pickedClass}${listenTokens?.has(tokenId) ? ' word-token--listening' : ''}${sepLink?.partnerIds.includes(tokenId) ? ' word-token--sep-linked' : ''}${visibleScan?.byToken.has(tokenId) ? ' word-token--pattern' : ''}${sourceFocusId === tokenId ? ' learning-source-highlight' : ''}${isSaved && justSaved === tokenId ? ' word-token--just-saved' : ''}${chunkSelected ? ' word-token--chunk-selected' : ''}`}
                selected={tokenSelected}
                paceStyle={paceStyle}
                lineHeadText={lineHead ? lineHead.text : null} lineHeadKey={lineHead ? lineHead.key : null}
                linePickLabel={linePickLabel} onLinePick={onReaderLinePick} onTokenClick={onReaderTokenClick}
                nextText={token.furigana ? kuruNext.get(tokenId) : ''}
                pronDisplay={pronDisplay} isKnown={tokKnown} isSaved={isSaved}
                patternMark={patternMarked} zhGrid={!!zhGrid} showToneColors={!!showToneColors}
                variantText={scriptSurfaces?.get(tokenId)} />
            );
          };

          // 대화 자료 — 같은 renderToken으로 말풍선을 편다(토큰 부품·CSS·단어창·저장 경로 공유, §8 계약).
          if (conversation) {
            return (
              <PhoneFrame>
              <ConversationThread
                material={material}
                conversation={conversation}
                tokensByLine={tokensByLineIndex(json.sequence)}
                renderToken={(tokenId) => renderToken(tokenId)}
                language={materialLang}
                speak={speak}
                ttsSupported={ttsSupported}
                onTurnResult={handleConversationTurn}
                onReload={() => refetch()}
                onNewConversation={() => openConversation({ fresh: true })}
                onDelete={user?.id === material?.owner_id ? deleteConversation : null}
                onFilled={user?.id === material?.owner_id ? handleConversationFill : null}
                outputWords={outputWords}
                // 뒤로 = 들어온 곳. 서재에서 열었으면 서재, 그 밖(대화 방 목록·홈·직접 주소)은 방 목록(메신저의 채팅 탭).
                backLink={originalParams.get('returnTo')
                  ? <LibraryReturnLink guest={guestReader} aria-label={vt(backTarget.label)} title={vt(backTarget.label)} data-icon-action><ActionIcon name="back"/></LibraryReturnLink>
                  : <Link href="/conversation/new" aria-label="대화방 목록" title="대화방 목록" data-icon-action><ActionIcon name="back"/></Link>}
                menuExtras={[
                  { label: vt('읽기 설정'), onSelect: () => setSettingsOpen(true) },
                  { label: vt('학습'), onSelect: () => changeModal('activities', true) },
                ]}
              />
              </PhoneFrame>
            );
          }

          if (showRaw) {
            return rawLines.map((line, lineIdx) => {
              const lineTokens = tokensByLine.get(lineIdx);
              const isLast = lineIdx === rawLines.length - 1;
              const hLevel = getHeadingLevel(line, lineIdx);
              const hClass = HEADING_CLASS[hLevel] || '';
              return (
                <span key={lineIdx} className={hClass || undefined} style={{ display: 'contents' }}>
                  {lineTokens?.length > 0
                    ? lineTokens.map(id => renderToken(id))
                    : line.trim()
                      ? <span className="word-token--raw">{line.trim().replace(/^#{1,3}\s/, '')}</span>
                      : null
                  }
                  {!isLast && <div className="line-break" />}
                </span>
              );
            });
          }

          // 분석 완료 후: 줄 단위로 그룹핑 → 헤딩 감지
          // tokenId에서 원본 줄 idx 추출 (id_{lineIdx}_{tokenIdx}_...)
          const lineGroups = readerLines; // [{rawIdx, tokenIds}] — 문장 목록(sentences)과 같은 규칙
          // 긴 글의 쪽 넘김은 지금 구간의 줄만(VIEWER-SECTIONS-001) — gi는 글 전체의 줄 번호 그대로(key · 줄 바꿈 표시가 구간마다 같다).
          const from = readerSections ? readerSections[section].start : 0, sectionEnd = readerSections ? readerSections[section].end : lineGroups.length;
          // 첫 쪽 먼저(VIEWER-WARM-001) — 첫 본문 그림만 앞 줄 몇 개. 칠한 뒤 아래 배치 효과가 나머지를 붙인다.
          const to = bodyWarm ? warmLineEnd(lineGroups, from, sectionEnd) : sectionEnd;
          warmSliced.current = to < sectionEnd;

          return lineGroups.slice(from, to).map((group, li) => {
            const gi = from + li;
            const rawIdx = group.rawIdx;
            const lineTokenIds = group.tokenIds;

            // 명시적 # 토큰 체크
            let mdLevel = 0;
            for (let k = 0; k < Math.min(3, lineTokenIds.length); k++) {
              const t = json.dictionary[lineTokenIds[k]];
              if (t?.text?.trim() === '#') mdLevel++;
              else break;
            }

            // 휴리스틱 fallback (rawLines 기반)
            const hLevel = mdLevel || getHeadingLevel(rawLines[rawIdx], rawIdx);
            const hClass = HEADING_CLASS[hLevel] || '';

            // 명시적 # 토큰 스킵
            const startIdx = mdLevel;

            // 문장 전체 지정 버튼용 원문 — rawLines가 어긋나면 토큰 표면형으로 폴백
            const lineText = (rawLines[rawIdx] ?? '').trim().replace(/^#{1,3}\s/, '')
              || lineTokenIds.slice(startIdx).map(id => json.dictionary[id]?.text || '').join('').trim();

            // 막대(¦)는 문장마다 그 문장 첫 낱말 앞에 — 줄의 첫 문장은 줄 첫 낱말(# 표지를 건넌 자리)에 앉는다.
            const lineSentences = sentencesByLine.get(rawIdx) || [];
            const headOf = (id, ti) => {
              if (ti === 0) return lineSentences[0] || (lineText.length >= 2 ? { key: `${rawIdx}:0`, text: lineText, rawIdx } : null);
              const sentence = sentenceOfToken.get(id);
              return sentence && sentence !== lineSentences[0] && sentence.firstTokenId === id ? sentence : null;
            };
            const isPicked = pickedSentence?.rawIdx === rawIdx;
            const pickedIds = isPicked ? new Set(pickedSentence.tokenIds) : null;

            // 자동 진행 체류 선 — 지정 문장 안에서 각 토큰이 '언제 지워질지'를 글자수
            // 비례로 나눈다. 선은 오른쪽 끝에서 물러나므로 토큰 i의 구간은 [1-e, 1-s].
            // 나눗셈은 여기서 한 번이고, 실제 시간은 CSS가 잰다(JS 프레임 루프 0).
            const paceSlices = isPicked && paceDwell ? (() => {
              const ids = lineTokenIds.slice(startIdx).filter(id => pickedIds.has(id));
              const lens = ids.map((id) => countReadableChars(json.dictionary[id]?.text || ''));
              const total = lens.reduce((a, b) => a + b, 0);
              if (!total) return null;
              const m = new Map();
              let acc = 0;
              for (let i = 0; i < ids.length; i++) {
                const s2 = acc / total;
                acc += lens[i];
                m.set(ids[i], { from: 1 - acc / total, to: 1 - s2 });
              }
              return m;
            })() : null;

            // 원문 한 줄 = 줄 상자 하나(.reader-line — 안쪽 flex 줄바꿈, VIEWER-PAGED-RENDER-001). 예전에는 display:contents라
            // 낱말 수천 개가 본문 상자의 직속 flex 항목이었고, 쪽 넘김(다단)에서는 낱말을 누를 때마다 그리기 준비(PrePaint)가
            // 「단 수 × 직속 항목 수」만큼 돌았다(300줄 390 · CPU 4배 실측: 탭 한 번 약 110ms, 스크롤 보기 7ms). 줄 상자는 혼자 한
            // flex 줄(100%)을 차지하고 안에서 같은 간격 · 기준선 정렬로 감는다(index.css .reader-line). 스크롤 보기 · 짧은 문단은
            // 화소까지 같고, 쪽 넘김에서 쪽 경계에 걸친 문단 다음 문단만 최대 줄 간격 하나 내려간다(오너 승인 2026-10-25 KST).
            // 낱말은 이제 본문 상자의 손자다 — 본문을 훑는 코드는 직속 자식(.children · :scope >)이 아니라 [data-source-token]으로 찾는다.
            return (
              <div key={gi} className={`reader-line${hClass ? ` ${hClass}` : ''}`}>
                {lineTokenIds.slice(startIdx).map((id, ti) =>
                  renderToken(id, headOf(id, ti), !!pickedIds?.has(id), paceSlices?.get(id) || null)
                )}
                {gi < lineGroups.length - 1 && <div className="line-break" />}
              </div>
            );
          });
        })()}

        {/* 문장 이동(▲ 위 / ▼ 아래) — 문장이 지정된 동안에만 나타나는 플로팅 필(데스크톱
            전용 — 모바일은 하단 바 안의 ▲▼가 대신한다, 시트 겹침 재배치). */}
        {pickedKey !== null && sentences.length > 0 && (
          <div className="sentence-nav" role="group" aria-label={vt("문장 이동")}>
            {sentenceNavBtn(-1, 'sentence-nav__btn')}
            {sentenceNavBtn(1, 'sentence-nav__btn')}
          </div>
        )}

        {/* 지정 범위 양끝 그립 — 잡아 끌어 미세 조정(P3) */}
        <TokenRangeGrips
          range={tokenRange.range}
          sequence={material?.processed_json?.sequence}
          tokenRefs={tokenRefs}
          readerRef={readerRef}
          onGripDown={tokenRange.startGripAdjust}
        />

        {/* 조작 안내는 첫 자료의 일(뷰어 정돈 A안) — 단어를 한 번이라도 담은 사람에겐 100번째 자료에서도
            뜨던 문장을 접는다. 게스트는 위 배너가 같은 말을 하므로 여기서는 안 한다. 데스크톱은 오른쪽 빈
            패널이 같은 안내를 상시로 하니 CSS가 감춘다(안내는 한 벌). */}
        {isDone && user && savedCount === 0 && !conversation && (
          <div className="reader-hint">{vt("단어를 누르면 뜻, 문장을 끌어 고르면 번역과 맥락을 볼 수 있어요.")}</div>
        )}

      </div>

      {/* 다 읽었다면(뷰어 정돈 A안) — **끝의 행동은 끝에**. 읽기 완료(누르면 퀴즈·완독 화면)·오늘 학습은
          예전에 본문 **위** 액션바에 상시로 있었고, 리딩 테스트·회화는 아래에 있어 두 자리로 갈려 있었다.
          한 줄로 모은다. 이벤트·퀴즈·오늘 학습 핸드오프(study_source_*)는 그대로 — 자리만 옮겼다. */}
      {(isDone || isPending) && !showReadingTest && !conversation && (
        <div className="post-reading">
          <ViewerLabelSlot locale={uiLocale} text={vt('다 읽었다면')}><div className="post-reading__label">다 읽었다면</div></ViewerLabelSlot>
          <div className="post-reading-actions">
            {user && isDone && (
              isCompleted
                ? <span className="post-reading-actions__btn post-reading-actions__btn--done">{vt("✓ 읽기 완료")}</span>
                : <button
                    onClick={() => markCompleteMutation.mutate()}
                    disabled={markCompleteMutation.isPending}
                    className="post-reading-actions__btn post-reading-actions__btn--primary"
                  >
                    {markCompleteMutation.isPending ? '…' : '✓ 읽기 완료'}
                  </button>
            )}
            {user && material?.raw_text && STUDY_LANGS.has(materialLang) && (
              <Link
                href={`/study?source=mine&lang=${encodeURIComponent(materialLang)}`}
                className="post-reading-actions__btn"
                onClick={() => {
                  writeStudySource(materialLang, (material.raw_text || '').slice(0, 1500), user?.id ?? null); // 계정 · 시각과 함께
                }}
              >{vt("이 글로 연습")}</Link>
            )}
            {isDone && (
              <button className="post-reading-actions__btn" onClick={() => setShowReadingTest(true)}>{vt("읽기 확인")}</button>
            )}
            {isDone && user && (
              <button className="post-reading-actions__btn" disabled={conversationOpening} onClick={openConversation}>{vt("대화")}</button>
            )}
          </div>
        </div>
      )}


      {/* 다음 — 한 자리에 하나(뷰어 정돈 A안): 시리즈 다음 편 → 책 다음 과 → 마지막 과면 「다음 과 적기」(내 책만,
          이어 적기 #1077 5520128974) → PDF 다음 범위(예전엔 본문 위 카드의 버튼) → 시리즈·레벨 완주. */}
      {(isDone || isPending) && (() => {
        if (nextLesson) {
          return (
            <Link href={classStudyNeighborHref(nextLesson,studyContext,originalParams.get('returnTo'))} className="next-lesson-card">
              <div className="next-lesson-card__hint">{vt("다음 편")}</div>
              <div className="next-lesson-card__title" lang={contentLangTag}>{nextLesson.title}</div>
            </Link>
          );
        }
        if (bookNav?.next) {
          return (
            <Link href={classStudyNeighborHref(bookNav.next,studyContext,originalParams.get('returnTo'))} className="next-lesson-card">
              <div className="next-lesson-card__hint">{literatureBook || canonicalLiteratureLocked ? vt("이어 읽기 ·") : vt("다음 과 ·")}{literatureBook?.division === 'heading' ? literatureChapterLabel(literatureBook, bookNav.next.order) : `${bookNav.pos + 1}/${bookNav.total}`}</div>
              <div className="next-lesson-card__title" lang={contentLangTag}>{literatureTitleOf(bookNav.next.order) || bookNav.next.title}</div>
            </Link>
          );
        }
        if (bookNav?.canAppend) {
          return (
            <Link href={`/materials/add?book=${encodeURIComponent(bookNav.key)}`} className="next-lesson-card">
              <div className="next-lesson-card__hint">{vt("+ 다음 과 적기")}</div>
              <div className="next-lesson-card__title">《{bookNav.title || '제목 없는 교재'}》 {bookNav.total}{vt("과가 담겨 있어요 — 이어서 적기")}</div>
            </Link>
          );
        }
        if (sourcePdf && material.page_end && material.page_end < sourcePdf.page_count) {
          const to = Math.min(material.page_end + 5, sourcePdf.page_count);
          return (
            <button
              type="button"
              className="next-lesson-card next-lesson-card--button"
              onClick={() => nextRangeMutation.mutate({ chunkSize: 5 })}
              disabled={nextRangeMutation.isPending}
              title={`p.${material.page_end + 1}부터 분석`}
            >
              <div className="next-lesson-card__hint">{vt("다음 범위")}</div>
              <div className="next-lesson-card__title">
                {nextRangeMutation.isPending ? '추출 중…' : `p.${material.page_end + 1}-${to} 분석 →`}
              </div>
            </button>
          );
        }
        if (isDone && seriesEndCard) {
          return seriesEndCard.material ? (
            <Link href={`/viewer/${seriesEndCard.material.id}`} className="series-end-card">
              <div className="series-end-card__hint">
                {seriesEndCard.type === 'level'
                  ? `${seriesEndCard.level} 완주! ${seriesEndCard.nextLevel}로 진학`
                  : `${seriesEndCard.level} ${seriesEndCard.fromSeries} 시리즈 완주!`}
              </div>
              <div className="series-end-card__title">{seriesEndCard.material.title}</div>
            </Link>
          ) : (
            <div className="series-end-card series-end-card--top">
              <div className="series-end-card__hint">
                {seriesEndCard.level} {seriesEndCard.fromSeries}{vt("시리즈 완주!")}</div>
              <div className="series-end-card__title" style={{ color: 'var(--text-muted)' }}>{vt("최고 레벨 도달 — 외부 자료를 활용해보세요")}</div>
            </div>
          );
        }
        return null;
      })()}

      {/* 토론은 공개 자료에만(뷰어 정돈 A안) — 비공개는 작성자만 여니 상대가 없다. 공개로 돌리면 예전 댓글은 그대로. */}
      {material?.visibility !== 'private' && (
        <ViewerComments
          user={user} comments={comments} commentInput={commentInput}
          setCommentInput={setCommentInput} addCommentMutation={addCommentMutation}
          deleteCommentMutation={deleteCommentMutation}
          signInHref={signInHref}
        />
      )}


      <div data-page-end aria-hidden="true" />
      </div>{/* reader-pages end */}
      {pagedActive&&<PageStrips pager={pageBarPager} tr={vt}/>}
      </div>
      {/* 시트(옆 · 아래)가 열린 동안은 칩을 숨긴다 — 누르면 시트가 보여 주는 단어의 쪽을 떠나고, 시트 동안 자동 이동은 거절돼 밑줄도 사라진다. */}
      {pagedActive&&<PageBar pager={pageBarPager} barRef={pageBarRef} tr={vt} extra={listenFollowable && listenStopped && !pagedSheetOpen ? (
        <button type="button" className="viewer-pace-float__btn reader-pagebar__resume" title={vt('듣고 있는 문장의 쪽으로 가고 다시 따라가요')} onClick={resumeListenFollow}>
          <ActionIcon name="headphones"/><span>{vt('지금 문장으로')}</span>
        </button>) : null}/>}
      {/* 따라가기 멈춤 알림 — 쪽 막대가 숨어도(시트) 읽히게 막대 밖에 둔다. 보이는 글은 [지금 문장으로] 칩. */}
      {pagedActive&&<span className="sr-only" role="status">{listenFollowable && listenStopped ? vt('따라가기를 멈췄어요') : ''}</span>}
      </div>{/* viewer-center end */}

      <TextbookAnnotations key={`${id}:${user?.id||'guest'}`} material={material} user={user}
        team={studyContext?.team||/^\/class\/([a-z0-9-]+)(?:\?|$)/.exec(originalParams.get('returnTo')||'')?.[1]}
        first={tokenRange.range?json.sequence[tokenRange.range.start]:isSheetOpen?selectedToken?.id:pickedSentence?.firstTokenId}
        last={tokenRange.range?json.sequence[tokenRange.range.end]:undefined}
        blocked={modalBlocked} onClose={closeWordCard} onPresenting={setClassPresenting} active={classStudyActive}>
      {(annotationContent,annotationOpen,closeWordCard)=><ClassroomReader toolbarTarget={classToolbarTarget} boardTarget={classBoardTarget} boardHeaderTarget={classBoardHeaderTarget} onBoardRatio={setClassBoardRatio} vocabularyIndex={savedWords} onBoardLayout={setClassBoardLayout} annotationContent={annotationContent} context={studyContext} user={user} material={material}
        selection={classSelection} selectionSignal={rightSheetSignal}
        wordContent={(dragTokens!==null||(selectedToken&&isSheetOpen))?renderRightPanelContent:null}
        sentenceContent={(leftPanelLoading||leftPanelResult)?leftPanelContent:null}
        onActive={setClassStudyActive} onPresenting={setClassPresenting} suppressed={modalBlocked&&!classPresenting}
        onSelectionClose={closeWordCard}
        fallback={boardActions=>(annotationOpen || leftPanelLoading || leftPanelResult || senseReviewContent || boundaryPendingContent || dragTokens !== null || (selectedToken && isSheetOpen)) ? <ViewerBottomSheet
        actions={boardActions}
        uiLocale={uiLocale}
        className={boardActions?'viewer-inspector--board':''}
        onClose={closeWordCard}
        suppressed={modalBlocked}
        preserveFocus={annotationOpen&&!isSheetOpen&&dragTokens===null}
        preserveWordTab={preserveOpenWord}
        onOpenChange={setInspectorOpen}
        onPresentChange={setSheetPresent}
        collapsedActions={<>{autoPaceOn&&sentences.length>0&&!modalBlocked&&paceToggle('viewer-inspector__pace')}
          {/* 접힌 막대의 ✕ = 문장 지정 해제(뷰어 점검 A3) — 막대 · 문장 강조가 함께 사라진다. 예전엔 지울 방법이 없었다. */}
          {pickedKey !== null && <button type="button" className="viewer-inspector__clear" aria-label={vt('문장 지정 해제')} title={vt('문장 지정 해제')} onClick={closeMoveBar} data-icon-action><ActionIcon name="close"/></button>}</>}
        leftContent={senseReviewContent || boundaryPendingContent || leftPanelContent}
        rightContent={selectedToken&&isSheetOpen?renderRightPanelContent(annotationContent&&<section className="reader-card-notes" aria-label={vt("교재 설명")}><h2 className="reader-card-section__label">{vt("교재 설명")}</h2>{annotationContent}</section>):<>{annotationContent}{renderRightPanelContent()}</>}
        leftActive={leftPanelLoading || !!leftPanelResult || !!senseReviewContent || !!boundaryPendingContent}
        rightActive={annotationOpen || dragTokens !== null || (selectedToken && isSheetOpen)}
        leftSignal={leftSheetSignal}
        rightSignal={rightSheetSignal}
        sentenceTabSignal={sentenceTabSignal}
        onSentenceTab={openSentenceTranslation}
        menu={sheetMenu}
        barNav={pickedKey !== null && sentences.length > 0 ? (
          <>
            {sentenceNavBtn(-1, 'viewer-sheet-bar__btn viewer-sheet-bar__btn--nav')}
            {sentenceNavBtn(1, 'viewer-sheet-bar__btn viewer-sheet-bar__btn--nav')}
          </>
        ) : null}
      /> : boardActions ? null : sentenceMoveBar} />}
      </TextbookAnnotations>
      {paceFloatShown&&<div className={`viewer-pace-float${sheetStripShown?' viewer-pace-float--wide':''}`}>{paceToggle('viewer-pace-float__btn',true)}</div>}

      {settingsOpen&&<ViewerSettings settings={settings} language={materialLang} languageSettings={languageSettings} onClose={closeReadingSettings} keepPosition={pagedActive?change=>change():keepReadingPosition} onReaderView={changeReaderView} previewTokens={previewTokens} paceTargetCpm={paceTargetCpm} paceEstimate={paceHint({chars:pickedSentence?countReadableChars(pickedSentence.text):null,avgChars:paceAvgChars,targetCpm:paceTargetCpm})} myCpm={myCpm} patternNote={patternNote} ttsSupported={ttsSupported} fontStatus={fontStatus} zhScriptAvailable={!!zhHant}/>}
      {modal('activities')&&<ViewerModal uiLocale={uiLocale} title={vt("학습")} onClose={()=>setActiveModal(null)}><div className="reader-activity-menu">
        {user&&!String(id).startsWith('local:')&&<Link className="reader-activity-menu__item" href={`/notes/new?${new URLSearchParams({material:String(id),language:materialLang})}`}><b>{vt("학습 노트")}</b><span>{vt("이 자료에서 모은 단어 · 문장으로 노트를 써요")}</span></Link>}
        {ttsSupported&&sentences.length>0&&<button onClick={()=>setDictationPickerOpen(true)}><b>{vt("받아쓰기")}</b><span>{vt("추천 문장 하나를 골라 듣고 써요")}</span></button>}
        {ttsSupported&&pickedSentence&&<button onClick={()=>setDictationSentence(pickedSentence.text)}><b>{vt("선택 문장 받아쓰기")}</b><span>{vt("지금 지정한 문장으로 시작해요")}</span></button>}
        {isDone&&<><button onClick={()=>setShowReadingTest(true)}><b>{vt("읽기 확인")}</b><span>{vt("전체 자료 · 기존 읽기 확인 기록에 연결돼요")}</span></button>{user&&!conversation&&<button disabled={conversationOpening} onClick={()=>{setActiveModal(null);openConversation();}}><b>{vt("대화")}</b><span>{vt("이 자료를 주제로 대화해요")}</span></button>}</>}
        {!isDone&&<p>{vt("자료 분석이 끝나면 읽기 확인과 대화를 사용할 수 있어요.")}</p>}
        {/* 인쇄 학습지(PRINT-SHEET-001) — 분석이 끝난 자료만. 팀 사본(기기 안) · 한국어 자료(화면 언어가 한국어가 아닐 수 있다)는 아직 싣지 않는다. */}
        {isDone&&!isLocalId(id)&&materialLang!=='Korean'&&<Link className="reader-activity-menu__item" href={`/viewer/${encodeURIComponent(id)}/print`}><b>{vt("인쇄")}</b><span>{vt("본문만 또는 해석용 학습지로 종이에 뽑아요")}</span></Link>}
        {/* 툴바 ⋯의 후신(AD-R2 설계 Q1 ③) — 조건·동작은 그대로, 자리만 「학습」 창의 마지막 항목. */}
        {user?.id===material?.owner_id&&!passageOf(material)&&!isAnalyzing&&<button onClick={()=>{setActiveModal(null);setReanalyzePanel('menu');}}><b>{vt("자료 관리")}</b><span>{vt("다시 분석하거나 원문을 고쳐요")}</span></button>}
      </div></ViewerModal>}
      {/* 리딩 테스트 인라인 확장 */}
      {isDone && showReadingTest && (
        <ViewerModal uiLocale={uiLocale} title={vt("읽기 확인 · 전체 자료")} onClose={()=>setShowReadingTest(false)}>
          <ReadingTest
            rawText={material?.raw_text}
            language={materialLang}
            materialId={id}
            onClose={() => setShowReadingTest(false)}
            onGraded={handleReadingTestGraded}
            inline
            signInHref={signInHref}
            signInLabel={vt('로그인하면 문제를 만들어 드려요 →')}
            nextLesson={nextLesson}
          />
        </ViewerModal>
      )}



      {user?.id === material?.owner_id && (
        <SourceEditModal
          open={sourceEditOpen}
          committing={reanalyze.committing}
          onStop={stopReanalysis}
          initialText={material?.raw_text || ''}
          processedJson={material?.processed_json}
          saving={reanalyzeMutation.isPending}
          onSave={handleSourceEditSave}
          onClose={() => setSourceEditOpen(false)}
        />
      )}

      {(quizState || completionModal) && <ViewerQuizModal
        quizState={quizState} handleQuizAnswer={handleQuizAnswer}
        advanceQuiz={advanceQuiz} finishQuiz={finishQuiz} closeQuiz={closeQuiz}
        completionModal={completionModal} setCompletionModal={setCompletionModal}
        material={material} nextMaterial={nextMaterial}
      />}

      {/* 받아쓰기(목업 ① — 지정 문장 듣고 입력·글자 diff 채점) */}
      {dictationPickerOpen && (
        <DictationPicker
          sentences={sentences}
          savedSet={dictationSavedSet}
          onPick={(text) => { setDictationPickerOpen(false); setDictationSentence(text); }}
          onClose={() => setDictationPickerOpen(false)}
        />
      )}
      {dictationSentence && (
        <DictationPanel
          sentence={dictationSentence}
          draftStore={dictationDrafts.current}
          lang={materialLang}
          ttsOpts={ttsOptsFor(ttsRate)}
          onClose={() => setDictationSentence(null)}
        />
      )}

      <style>{`
        .modal__content--markdown { display: flex; flex-direction: column; gap: 8px; }
        .modal__content--markdown p { color: var(--text-primary); line-height: 1.7; }
        .modal__content--markdown strong { color: var(--primary-light); font-weight: 600; }
        .modal__content--markdown em { color: var(--accent); font-style: italic; }
        .modal__content--markdown code { background: var(--bg-secondary); padding: 1px 6px; border-radius: 4px; font-family: monospace; font-size: 0.88em; }
        .md-h2 { font-size: 1.05rem; font-weight: 600; color: var(--primary-light); margin-top: 8px; }
        .md-h3 { font-size: 0.95rem; font-weight: 600; color: var(--accent); margin-top: 6px; }
        .analyzing-banner--error {
          border-color: rgba(255, 107, 107, 0.4);
          background: rgba(255, 107, 107, 0.08);
          color: var(--danger-text);
        }
        @keyframes slideUp {
          from { transform: translateY(100%); }
          to { transform: translateY(0); }
        }
        .word-token:hover .surface {
          color: var(--primary-light);
          text-shadow: 0 0 8px var(--primary-glow);
        }
      `}</style>
    </div></div>
    </ViewerUiLocaleProvider>
  );
}
