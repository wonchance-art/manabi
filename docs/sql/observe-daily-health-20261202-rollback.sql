-- FP-DRIFT-1125 B 복원(20261202020000_observe_health_pin_drift_components) — 오너 확인 뒤에만 실행.
-- public.observe_daily_health를 20261108050000 본문(보고 version 1, md5 f33d6477672bf39ca58ab4d50871c86c)으로 바이트 그대로 되돌리고
-- observe.contract_fingerprint_components()를 지운다. 기록된 점검 줄(observe.health_checks)과 다른 표 · 학습 계약은 건드리지 않는다
-- (version 2 줄의 report에 남은 새 칸은 그대로 — 읽는 코드가 없다). 함수 권한은 CREATE OR REPLACE가 보존한다.
-- 이 파일은 마이그레이션이 아니다(docs/sql) — db push가 적용하지 않는다. SQL 편집기에서 본문 그대로.
BEGIN;
SET LOCAL lock_timeout = '5s';
CREATE OR REPLACE FUNCTION public.observe_daily_health(p_now timestamptz DEFAULT now(), p_record boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 VOLATILE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_now timestamptz := coalesce(p_now, pg_catalog.now());
  v_since timestamptz := v_now - interval '24 hours';
  v_cron_since timestamptz := v_now - interval '26 hours';
  v_kst_day date := (v_now AT TIME ZONE 'Asia/Seoul')::date;
  v_learning_day date := ((v_now AT TIME ZONE 'Asia/Seoul') - interval '4 hours')::date;
  v_jobs text[] := ARRAY['fetch-suggestions', 'backfill-ipa', 'send-forecast', 'analysis-jobs'];
  v_crons jsonb := '{}'::jsonb;
  v_job text;
  v_row record;
  v_fp jsonb := '{}'::jsonb;
  v_prev jsonb;
  v_val text;
  v_anomalies text[] := ARRAY[]::text[];
  v_suggestions jsonb;
  v_suggest_total integer;
  v_jobs_report jsonb;
  v_errors jsonb;
  v_server_errors integer;
  v_quota jsonb;
  v_materials jsonb;
  v_unfilled integer;
  v_report jsonb;
  v_alerted timestamptz;
BEGIN
  -- ① 크론 — 지난 26시간
  FOREACH v_job IN ARRAY v_jobs LOOP
    SELECT count(*) AS runs, count(*) FILTER (WHERE NOT ok) AS bad_runs, coalesce(sum(processed), 0) AS processed,
           coalesce(sum(failed), 0) AS failed, max(finished_at) AS last_at
      INTO v_row FROM observe.cron_runs WHERE job = v_job AND finished_at >= v_cron_since AND finished_at <= v_now;
    v_crons := v_crons || pg_catalog.jsonb_build_object(v_job, pg_catalog.jsonb_build_object(
      'runs', v_row.runs, 'bad_runs', v_row.bad_runs, 'processed', v_row.processed, 'failed', v_row.failed, 'last_at', v_row.last_at,
      'last_detail', (SELECT detail FROM observe.cron_runs WHERE job = v_job AND finished_at <= v_now ORDER BY finished_at DESC LIMIT 1)));
    IF v_row.runs = 0 THEN v_anomalies := v_anomalies || ('cron_missing:' || v_job);
    ELSIF v_row.bad_runs > 0 OR v_row.failed > 0 THEN v_anomalies := v_anomalies || ('cron_failed:' || v_job); END IF;
  END LOOP;

  -- ② 오늘의 소식(KST 오늘) — 언어 · 출처별
  IF pg_catalog.to_regclass('public.daily_suggestions') IS NOT NULL THEN
    SELECT coalesce(pg_catalog.jsonb_object_agg(language || '/' || source, n), '{}'::jsonb), coalesce(sum(n), 0)::integer
      INTO v_suggestions, v_suggest_total
      FROM (SELECT language, source, count(*) n FROM public.daily_suggestions WHERE date = v_kst_day GROUP BY 1, 2) s;
  ELSE v_suggestions := '{}'::jsonb; v_suggest_total := 0; END IF;
  IF v_suggest_total = 0 AND (v_crons -> 'fetch-suggestions' ->> 'runs')::int > 0 THEN v_anomalies := v_anomalies || 'suggestions_empty'::text; END IF;

  -- ③ 서버 분석 작업(시드 등) — 지난 24시간에 움직인 것
  IF pg_catalog.to_regclass('public.canonical_analysis_jobs') IS NOT NULL THEN
    SELECT coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id', id, 'kind', kind, 'status', status, 'done', chapters_done,
             'failed', chapters_failed, 'failure_streak', failure_streak, 'updated_at', updated_at) ORDER BY id), '[]'::jsonb)
      INTO v_jobs_report FROM public.canonical_analysis_jobs WHERE updated_at >= v_since;
  ELSE v_jobs_report := '[]'::jsonb; END IF;

  -- ④ 오류 기록 — 지난 24시간, 종류별(줄 · hits), vitals · csp 합계
  SELECT coalesce(pg_catalog.jsonb_object_agg(source || ':' || kind, pg_catalog.jsonb_build_object('rows', n, 'hits', h)), '{}'::jsonb)
    INTO v_errors
    FROM (SELECT source, kind, count(*) n, sum(hits) h FROM observe.error_events WHERE last_seen_at >= v_since AND last_seen_at <= v_now GROUP BY 1, 2) e;
  SELECT count(*) INTO v_server_errors FROM observe.error_events
   WHERE source = 'server' AND kind <> 'health.alert' AND last_seen_at >= v_since AND last_seen_at <= v_now;
  IF v_server_errors > 0 THEN v_anomalies := v_anomalies || 'server_errors'::text; END IF;

  -- ⑤ 하루 상한 사용량(학습일 = KST 04시 경계) — 종류별 합계 · 상위 10(주체는 앞 8자 해시만)
  IF pg_catalog.to_regclass('usage_private.ai_daily_usage') IS NOT NULL THEN
    SELECT pg_catalog.jsonb_build_object(
      'day', v_learning_day,
      'by_kind', coalesce((SELECT pg_catalog.jsonb_object_agg(kind, u) FROM (SELECT kind, sum(units) u FROM usage_private.ai_daily_usage WHERE day = v_learning_day GROUP BY 1) k), '{}'::jsonb),
      'top', coalesce((SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('kind', kind, 'units', units,
                  'who', split_part(subject, ':', 1) || ':' || left(md5(subject), 8)) ORDER BY units DESC)
                FROM (SELECT * FROM usage_private.ai_daily_usage WHERE day = v_learning_day ORDER BY units DESC LIMIT 10) t), '[]'::jsonb))
      INTO v_quota;
  ELSE v_quota := pg_catalog.jsonb_build_object('day', v_learning_day, 'by_kind', '{}'::jsonb, 'top', '[]'::jsonb); END IF;

  -- ⑥ 공개 자료 · 난이도 요약
  IF pg_catalog.to_regclass('public.reading_materials') IS NOT NULL THEN
    SELECT count(*) FILTER (WHERE visibility = 'public') AS pub,
           count(*) FILTER (WHERE visibility = 'public' AND processed_json->>'status' = 'completed') AS pub_done,
           count(*) FILTER (WHERE visibility = 'public' AND processed_json->>'status' = 'completed'
                            AND processed_json->'metadata'->'difficulty'->>'version' = '1') AS filled
      INTO v_row FROM public.reading_materials;
    v_unfilled := v_row.pub_done - v_row.filled;
    v_materials := pg_catalog.jsonb_build_object('public', v_row.pub, 'public_completed', v_row.pub_done, 'difficulty_filled', v_row.filled, 'difficulty_unfilled', v_unfilled);
  ELSE v_unfilled := 0; v_materials := '{}'::jsonb; END IF;
  IF v_unfilled > 0 AND (v_crons -> 'analysis-jobs' ->> 'runs')::int > 0 THEN v_anomalies := v_anomalies || 'difficulty_unfilled'::text; END IF;

  -- ⑦ 학습 계약 지문 넷 — 전날(가장 최근) 점검과 비교
  FOR v_row IN SELECT * FROM (VALUES ('core', 'contract_hash_live'), ('manual', 'manual_contract_hash_live'),
      ('admission', 'admission_contract_hash_live'), ('activity', 'activity_profile_hash_live')) x(k, fn) LOOP
    IF EXISTS (SELECT 1 FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
               WHERE n.nspname = 'fsrs_private' AND p.proname = v_row.fn AND p.pronargs = 0) THEN
      EXECUTE pg_catalog.format('SELECT fsrs_private.%I()::text', v_row.fn) INTO v_val;
    ELSE v_val := NULL; END IF;
    v_fp := v_fp || pg_catalog.jsonb_build_object(v_row.k, v_val);
  END LOOP;
  SELECT fingerprints INTO v_prev FROM observe.health_checks WHERE day < v_kst_day ORDER BY day DESC LIMIT 1;
  FOR v_row IN SELECT key AS k, value #>> '{}' AS v FROM pg_catalog.jsonb_each(v_fp) LOOP
    IF v_row.v IS NULL THEN v_anomalies := v_anomalies || ('fingerprint_missing:' || v_row.k);
    ELSIF v_prev IS NOT NULL AND v_prev ? v_row.k AND (v_prev ->> v_row.k) IS DISTINCT FROM v_row.v THEN
      v_anomalies := v_anomalies || ('fingerprint_changed:' || v_row.k);
    END IF;
  END LOOP;

  v_report := pg_catalog.jsonb_build_object(
    'version', 1, 'checked_at', v_now, 'kst_day', v_kst_day, 'window_since', v_since,
    'ok', pg_catalog.cardinality(v_anomalies) = 0, 'anomalies', pg_catalog.to_jsonb(v_anomalies),
    'crons', v_crons, 'suggestions', pg_catalog.jsonb_build_object('total', v_suggest_total, 'by_language_source', v_suggestions),
    'analysis_jobs', v_jobs_report, 'errors', pg_catalog.jsonb_build_object('server_rows', v_server_errors, 'by_kind', v_errors),
    'quota', v_quota, 'materials', v_materials, 'fingerprints', v_fp, 'fingerprints_previous', v_prev);

  IF p_record THEN
    INSERT INTO observe.health_checks AS h (day, checked_at, fingerprints, anomalies, report)
    VALUES (v_kst_day, v_now, v_fp, pg_catalog.to_jsonb(v_anomalies), v_report)
    ON CONFLICT (day) DO UPDATE SET checked_at = EXCLUDED.checked_at, fingerprints = EXCLUDED.fingerprints,
      anomalies = EXCLUDED.anomalies, report = EXCLUDED.report
    RETURNING alerted_at INTO v_alerted;
    IF pg_catalog.cardinality(v_anomalies) > 0 AND v_alerted IS NULL THEN
      PERFORM public.observe_record_error('server', 'health.alert', pg_catalog.array_to_string(v_anomalies, ' '), NULL, NULL,
        '/api/cron/analysis-jobs', NULL, NULL);
      UPDATE observe.health_checks SET alerted_at = v_now WHERE day = v_kst_day;
      v_report := v_report || pg_catalog.jsonb_build_object('alerted', true);
    END IF;
  END IF;
  RETURN v_report;
END;
$function$;

DROP FUNCTION IF EXISTS observe.contract_fingerprint_components();
DO $post$
BEGIN
  IF (SELECT md5(p.prosrc) FROM pg_catalog.pg_proc p WHERE p.oid = 'public.observe_daily_health(timestamptz,boolean)'::regprocedure)
     <> 'f33d6477672bf39ca58ab4d50871c86c' THEN
    RAISE EXCEPTION 'observe daily health rollback: body is not the 20261108050000 body';
  END IF;
END $post$;
COMMIT;
