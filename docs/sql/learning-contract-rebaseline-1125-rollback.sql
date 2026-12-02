-- FP-DRIFT-1125 A 복원 — 20261202010000_learning_contract_rebaseline_platform_1125.sql을 되돌린다:
--   fsrs_private.activity_settings.profile_contract_hash · fsrs_private.admission_settings.contract_hash를 백업 표
--   backup_private.learning_contract_pins_20261125의 옛 값(previous)으로 정확히 되돌리고 계약 캐시를 지금 다시 계산한다.
-- 되돌린 뒤: 게시값 ≠ 지문(플랫폼이 바꾼 카탈로그는 그대로)이라 학습 게이트는 다시 닫힌다
--   (require_admission_integrity → learning_admission_unavailable, update_streak → activity_catalog_drift). 그 상태로 되돌리는 것이 이 SQL의 뜻이다.
-- core · manual 게시값과 두 설정 행의 다른 열, 카탈로그는 건드리지 않는다(사후 검사). 백업 표는 지우지 않는다(다시 적용 · 감사용).
-- 이 파일은 마이그레이션이 아니다(docs/sql) — db push가 적용하지 않는다. 운영 적용은 오너 승인 후 SQL 편집기에서 본문 그대로.
-- 실행 형태: SQL 편집기 한 번 실행 = 암묵 트랜잭션 하나 → BEGIN/COMMIT 없음, SET LOCAL 실효를 첫 DO가 확인. 어느 검사든 RAISE하면 전부 롤백.
-- 이미 되돌린 상태(두 게시값 = previous)에서 다시 실행하면 아무것도 바꾸지 않는다.
SET LOCAL search_path = '';
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

DO $runner$
BEGIN
 IF pg_catalog.current_setting('search_path') NOT IN ('', '""') OR pg_catalog.current_setting('lock_timeout') <> '5s'
    OR pg_catalog.current_setting('statement_timeout') <> '1min'
 THEN RAISE EXCEPTION 'rebaseline_1125_rollback: SET LOCAL not in effect (search_path=%, lock_timeout=%, statement_timeout=%)',
   pg_catalog.current_setting('search_path'), pg_catalog.current_setting('lock_timeout'), pg_catalog.current_setting('statement_timeout');
 END IF;
END $runner$;

CREATE TEMP TABLE rbr_before ON COMMIT DROP AS SELECT
 (SELECT pg_catalog.to_jsonb(s) FROM fsrs_private.settings s) AS core_row,
 (SELECT pg_catalog.to_jsonb(m) FROM fsrs_private.manual_save_settings m) AS manual_row,
 (SELECT pg_catalog.to_jsonb(a) - 'contract_hash' FROM fsrs_private.admission_settings a) AS admission_row,
 (SELECT pg_catalog.to_jsonb(t) - 'profile_contract_hash' FROM fsrs_private.activity_settings t) AS activity_row;

DO $restore$
DECLARE b_profile record; b_admission record; cur_profile text; cur_admission text; n integer;
BEGIN
 IF pg_catalog.to_regclass('backup_private.learning_contract_pins_20261125') IS NULL
 THEN RAISE EXCEPTION 'rebaseline_1125_rollback: backup table missing — the migration was never applied here'; END IF;
 SELECT * INTO STRICT b_profile FROM backup_private.learning_contract_pins_20261125 WHERE pin = 'profile';
 SELECT * INTO STRICT b_admission FROM backup_private.learning_contract_pins_20261125 WHERE pin = 'admission';
 SELECT t.profile_contract_hash INTO STRICT cur_profile FROM fsrs_private.activity_settings t;
 SELECT a.contract_hash INTO STRICT cur_admission FROM fsrs_private.admission_settings a;
 -- 받는 상태: 각 칸이 repinned(되돌릴 상태) 또는 previous(이미 되돌림). 그 밖이면 누가 다시 게시한 것 — 멈춘다.
 IF cur_profile NOT IN (b_profile.previous, b_profile.repinned) OR cur_admission NOT IN (b_admission.previous, b_admission.repinned)
 THEN RAISE EXCEPTION 'rebaseline_1125_rollback: pins are neither the re-pinned nor the previous values (profile %, admission %)', cur_profile, cur_admission; END IF;
 UPDATE fsrs_private.activity_settings SET profile_contract_hash = b_profile.previous WHERE profile_contract_hash = b_profile.repinned;
 GET DIAGNOSTICS n = ROW_COUNT;
 IF n > 1 THEN RAISE EXCEPTION 'rebaseline_1125_rollback: profile pin touched % rows', n; END IF;
 UPDATE fsrs_private.admission_settings SET contract_hash = b_admission.previous WHERE contract_hash = b_admission.repinned;
 GET DIAGNOSTICS n = ROW_COUNT;
 IF n > 1 THEN RAISE EXCEPTION 'rebaseline_1125_rollback: admission pin touched % rows', n; END IF;
 PERFORM fsrs_private.contract_cache_invalidate_now();
END $restore$;

SET CONSTRAINTS fsrs_private.contract_cache_refresh IMMEDIATE;
SET CONSTRAINTS fsrs_private.contract_cache_refresh DEFERRED;

DO $post$
DECLARE b record; k record;
BEGIN
 SELECT * INTO STRICT b FROM rbr_before;
 IF (SELECT t.profile_contract_hash FROM fsrs_private.activity_settings t) IS DISTINCT FROM
      (SELECT x.previous FROM backup_private.learning_contract_pins_20261125 x WHERE x.pin = 'profile')
    OR (SELECT a.contract_hash FROM fsrs_private.admission_settings a) IS DISTINCT FROM
      (SELECT x.previous FROM backup_private.learning_contract_pins_20261125 x WHERE x.pin = 'admission')
 THEN RAISE EXCEPTION 'rebaseline_1125_rollback: pins are not the previous values after restore'; END IF;
 IF (SELECT pg_catalog.to_jsonb(s) FROM fsrs_private.settings s) IS DISTINCT FROM b.core_row
    OR (SELECT pg_catalog.to_jsonb(m) FROM fsrs_private.manual_save_settings m) IS DISTINCT FROM b.manual_row
    OR (SELECT pg_catalog.to_jsonb(a) - 'contract_hash' FROM fsrs_private.admission_settings a) IS DISTINCT FROM b.admission_row
    OR (SELECT pg_catalog.to_jsonb(t) - 'profile_contract_hash' FROM fsrs_private.activity_settings t) IS DISTINCT FROM b.activity_row
 THEN RAISE EXCEPTION 'rebaseline_1125_rollback: other settings columns changed'; END IF;
 SELECT * INTO STRICT k FROM fsrs_private.contract_cache;
 IF NOT k.valid OR k.fingerprint IS DISTINCT FROM fsrs_private.contract_platform_fingerprint()
 THEN RAISE EXCEPTION 'rebaseline_1125_rollback: contract cache not refreshed'; END IF;
 RAISE NOTICE 'rebaseline_1125_rollback: pins restored to the previous values — learning gate closed again (catalog unchanged)';
END $post$;

DROP TABLE pg_temp.rbr_before;
