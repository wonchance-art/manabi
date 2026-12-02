-- FP-DRIFT-1125 B — 일일 점검(observe_daily_health)이 「학습 계약 게시값 ≠ 지문」을 어긋나 있는 동안 매일 울리고, 지문 구성요소별 md5를 남긴다.
-- 근거: 2026-11-25 플랫폼 변경으로 admission · activity 게시값 ≠ 지문(학습 게이트 닫힘)인데, 점검은 「전날 대비 지문 변화」만 봐서 11/25에 한 번
--   울리고 11/26부터 7일 조용했다. 원인 칸을 찾는 데 지문 함수 본문을 손으로 재현해야 했다(docs/verification/fp-drift-1125.md).
--   백엔드 · 데이터 자율 범위(오너 11/4) — 화면 변화 없음. 오케스트레이터 12/02 발주.
-- 적용 경로 = main 병합 → db push, 암묵 트랜잭션 하나. 새 크론 · 새 환경 변수 · 새 표 없음.
-- 바뀌는 것(observe 스키마 · public.observe_* — 학습 계약 지문 범위 밖, 사후 검사가 지문 넷 불변 확인):
--   ⑴ observe.contract_fingerprint_components() 새 함수(보안 정의자 · 읽기만 · API 역할 실행 불가):
--      core · manual · admission · activity — 지문 함수(_live) 본문을 그대로 실행하되 마지막 md5 한 줄만 「열쇠 묶음별 md5」로 바꾼다
--        (열쇠 앞부분 묶음: relation · column · policy · function … / admission platform_catalog는 함수 · 이벤트 트리거 · 스키마 칸별 /
--         activity role_closure는 역할별 · 소속). 본문 모양이 달라 바꿀 줄을 못 찾으면 그 계약은 unavailable에 적고 넘어간다(점검은 멈추지 않는다).
--      platform — contract_platform_fingerprint가 보는 전역 카탈로그를 칸별로: 서버 버전 · 역할별(rolpassword 뺌) · 소속 · 역할 설정별 ·
--        DB · 이벤트 트리거별 · 확장별.
--   ⑵ public.observe_daily_health — 보고 version 2:
--      ⑧ contract_pins {core|manual|admission|activity: {pinned, gate, ok}} — 게시값과 게이트가 보는 지문(캐시 경유 이름)을 비교,
--         다르면 이상 contract_pin_drift:<k>(전날과 무관하게 어긋나 있는 동안 매일 — 하루 한 번 경보 규칙은 그대로).
--      ⑨ fingerprint_components(위 ⑴) · fingerprint_components_changed(전날 줄과 다른 「구획.열쇠」 목록 — 이상 목록에는 넣지 않는다).
--      나머지 항목 · 이상 기준 · 기록 · 경보는 20261108050000과 바이트 그대로.
-- 사전 검사: observe.health_checks · observe_record_error 존재(없으면 42P01/42883 — 관측 뒤 사슬이 건너뛴다) · 지금 본문 = 20261108050000 본문
--   (md5 f33d6477…) 또는 이 파일 본문(재적용). 그 밖이면 멈춘다.
-- 사후 검사: 지문 넷 불변 · 두 함수 모두 anon · authenticated 실행 불가(구성요소 함수는 service_role도 불가) · 읽기 전용 호출 한 번으로
--   보고 version 2 · 새 칸 존재.
-- 복원: docs/sql/observe-daily-health-20261202-rollback.sql(20261108050000 본문으로 되돌리고 구성요소 함수를 지운다 — 기록 줄은 그대로).

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '120s';

CREATE TEMP TABLE ohp_pins (k text PRIMARY KEY, v text) ON COMMIT DROP;
CREATE FUNCTION pg_temp.ohp_measure() RETURNS TABLE (k text, v text) LANGUAGE plpgsql AS $m$
DECLARE f record; val text;
BEGIN
  FOR f IN SELECT * FROM (VALUES ('core', 'contract_hash_live'), ('manual', 'manual_contract_hash_live'),
      ('admission', 'admission_contract_hash_live'), ('activity', 'activity_profile_hash_live')) x(k, fn) LOOP
    IF EXISTS (SELECT 1 FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
               WHERE n.nspname = 'fsrs_private' AND p.proname = f.fn AND p.pronargs = 0) THEN
      EXECUTE format('SELECT fsrs_private.%I()::text', f.fn) INTO val;
    ELSE val := NULL; END IF;
    k := f.k; v := val; RETURN NEXT;
  END LOOP;
END $m$;
INSERT INTO pg_temp.ohp_pins SELECT * FROM pg_temp.ohp_measure();

DO $pre$
DECLARE body_md5 text;
BEGIN
  IF to_regclass('observe.health_checks') IS NULL OR to_regclass('observe.error_events') IS NULL THEN
    RAISE EXCEPTION 'relation observe.health_checks does not exist' USING ERRCODE = '42P01';
  END IF;
  IF to_regprocedure('public.observe_daily_health(timestamptz,boolean)') IS NULL
     OR to_regprocedure('public.observe_record_error(text,text,text,text,text,text,text,text)') IS NULL THEN
    RAISE EXCEPTION 'observe_daily_health / observe_record_error are required' USING ERRCODE = '42883';
  END IF;
  SELECT md5(p.prosrc) INTO body_md5 FROM pg_catalog.pg_proc p WHERE p.oid = 'public.observe_daily_health(timestamptz,boolean)'::regprocedure;
  IF body_md5 NOT IN ('f33d6477672bf39ca58ab4d50871c86c', '3562ffa57e29eab528585dd4788ef2ba') THEN
    RAISE EXCEPTION 'observe daily health body is neither the 20261108050000 body nor this file''s (md5 %) — re-read before applying', body_md5;
  END IF;
END $pre$;

CREATE OR REPLACE FUNCTION observe.contract_fingerprint_components()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_out jsonb := '{}'::jsonb;
  v_unavailable text[] := ARRAY[]::text[];
  v_row record;
  v_src text;
  v_part jsonb;
  -- 지문 함수 넷의 마지막 줄(md5 하나로 접는 SELECT). 이 줄만 묶음별 md5로 바꾼다 — 앞의 열쇠 · 값 계산은 본문 그대로.
  v_tail constant text := '\n \) SELECT md5\((?:string_agg|jsonb_object_agg)\(k[^\n]*\) FROM objects;?\s*$';
  v_expand constant text := '
 ), expanded AS (
  SELECT pg_catalog.split_part(o.k, '':'', 1) AS g, o.k AS k, pg_catalog.to_jsonb(o.v) AS v FROM objects o WHERE o.k NOT IN (''platform_catalog'', ''role_closure'')
  UNION ALL SELECT ''platform_catalog.'' || e.key, e.key, e.value FROM objects o, pg_catalog.jsonb_each(pg_catalog.to_jsonb(o.v)) e
   WHERE o.k = ''platform_catalog'' AND e.key <> ''functions''
  UNION ALL SELECT ''platform_catalog.function:'' || f.key, f.key, f.value FROM objects o, pg_catalog.jsonb_each(pg_catalog.to_jsonb(o.v) -> ''functions'') f
   WHERE o.k = ''platform_catalog''
  UNION ALL SELECT ''role_closure.role:'' || (r.value ->> ''rolname''), r.value ->> ''rolname'', r.value FROM objects o, pg_catalog.jsonb_array_elements(pg_catalog.to_jsonb(o.v) -> ''roles'') r
   WHERE o.k = ''role_closure''
  UNION ALL SELECT ''role_closure.memberships'', ''memberships'', pg_catalog.to_jsonb(o.v) -> ''memberships'' FROM objects o WHERE o.k = ''role_closure''
 ) SELECT pg_catalog.jsonb_object_agg(s.g, s.h) FROM (SELECT x.g, pg_catalog.md5(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_array(x.k, x.v) ORDER BY x.k COLLATE "C")::text) AS h
   FROM expanded x GROUP BY x.g) s';
BEGIN
  FOR v_row IN SELECT * FROM (VALUES ('core', 'contract_hash_live'), ('manual', 'manual_contract_hash_live'),
      ('admission', 'admission_contract_hash_live'), ('activity', 'activity_profile_hash_live')) x(k, fn) LOOP
    SELECT p.prosrc INTO v_src FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'fsrs_private' AND p.proname = v_row.fn AND p.pronargs = 0;
    IF v_src IS NULL OR v_src !~ v_tail THEN v_unavailable := v_unavailable || v_row.k; CONTINUE; END IF;
    BEGIN
      EXECUTE pg_catalog.regexp_replace(v_src, v_tail, v_expand) INTO v_part;
    EXCEPTION WHEN OTHERS THEN
      v_unavailable := v_unavailable || (v_row.k || ':' || SQLSTATE);
      CONTINUE;
    END;
    v_out := v_out || pg_catalog.jsonb_build_object(v_row.k, v_part);
  END LOOP;
  -- 전역 카탈로그(contract_platform_fingerprint가 보는 것)를 칸별로.
  v_part := pg_catalog.jsonb_build_object('server_version', pg_catalog.md5(pg_catalog.current_setting('server_version_num')))
    || (SELECT coalesce(pg_catalog.jsonb_object_agg('role:' || r.rolname, pg_catalog.md5((pg_catalog.to_jsonb(r) - 'rolpassword')::text)), '{}'::jsonb) FROM pg_catalog.pg_roles r)
    || pg_catalog.jsonb_build_object('memberships', (SELECT pg_catalog.md5(coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(m) ORDER BY m.roleid, m.member, m.grantor), '[]'::jsonb)::text)
         FROM pg_catalog.pg_auth_members m))
    || (SELECT coalesce(pg_catalog.jsonb_object_agg('role_setting:' || coalesce(d.datname::text, '*') || ':' || coalesce(r.rolname::text, '*'), pg_catalog.md5(pg_catalog.to_jsonb(s)::text)), '{}'::jsonb)
         FROM pg_catalog.pg_db_role_setting s LEFT JOIN pg_catalog.pg_database d ON d.oid = s.setdatabase LEFT JOIN pg_catalog.pg_roles r ON r.oid = s.setrole)
    || pg_catalog.jsonb_build_object('database', (SELECT pg_catalog.md5((pg_catalog.to_jsonb(d) - ARRAY['datfrozenxid', 'datminmxid'])::text)
         FROM pg_catalog.pg_database d WHERE d.datname = pg_catalog.current_database()))
    || (SELECT coalesce(pg_catalog.jsonb_object_agg('event_trigger:' || e.evtname, pg_catalog.md5(pg_catalog.to_jsonb(e)::text)), '{}'::jsonb) FROM pg_catalog.pg_event_trigger e)
    || (SELECT coalesce(pg_catalog.jsonb_object_agg('extension:' || x.extname, pg_catalog.md5(pg_catalog.to_jsonb(x)::text)), '{}'::jsonb) FROM pg_catalog.pg_extension x);
  RETURN v_out || pg_catalog.jsonb_build_object('platform', v_part, 'unavailable', pg_catalog.to_jsonb(v_unavailable));
END;
$function$;
REVOKE ALL ON FUNCTION observe.contract_fingerprint_components() FROM PUBLIC;
DO $cgrants$ DECLARE r text; BEGIN
  FOREACH r IN ARRAY ARRAY['anon', 'authenticated', 'service_role'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
      EXECUTE format('REVOKE ALL ON FUNCTION observe.contract_fingerprint_components() FROM %I', r);
    END IF;
  END LOOP;
END $cgrants$;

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
  v_pins jsonb := '{}'::jsonb;
  v_pin text;
  v_gate text;
  v_components jsonb;
  v_prev_components jsonb;
  v_components_changed jsonb := '[]'::jsonb;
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

  -- ⑧ 학습 계약 게시값 ≠ 게이트가 보는 지문(캐시 경유 이름 — require_admission_integrity · update_streak와 같은 비교).
  --    전날 비교(⑦)와 달리 어긋나 있는 동안 매일 울린다: 게이트가 닫혀 있다는 뜻이다(FP-DRIFT-1125 — 11/25 한 번만 울리고 7일 조용했다).
  --    게시 표 · 지문 함수가 없는 DB(지역 검사 등)에서는 그 칸을 null로 두고 울리지 않는다(없는 지문 함수는 ⑦이 fingerprint_missing으로 본다).
  FOR v_row IN SELECT * FROM (VALUES ('core', 'SELECT contract_hash FROM fsrs_private.settings', 'contract_hash'),
      ('manual', 'SELECT contract_hash FROM fsrs_private.manual_save_settings', 'manual_contract_hash'),
      ('admission', 'SELECT contract_hash FROM fsrs_private.admission_settings', 'admission_contract_hash'),
      ('activity', 'SELECT profile_contract_hash FROM fsrs_private.activity_settings', 'activity_profile_hash')) x(k, pin_sql, fn) LOOP
    BEGIN
      EXECUTE v_row.pin_sql INTO v_pin;
      EXECUTE pg_catalog.format('SELECT fsrs_private.%I()::text', v_row.fn) INTO v_gate;
      v_pins := v_pins || pg_catalog.jsonb_build_object(v_row.k, pg_catalog.jsonb_build_object('pinned', v_pin, 'gate', v_gate, 'ok', v_pin IS NOT DISTINCT FROM v_gate));
      IF v_pin IS DISTINCT FROM v_gate THEN v_anomalies := v_anomalies || ('contract_pin_drift:' || v_row.k); END IF;
    EXCEPTION WHEN undefined_table OR undefined_function OR invalid_schema_name THEN
      v_pins := v_pins || pg_catalog.jsonb_build_object(v_row.k, NULL);
    END;
  END LOOP;

  -- ⑨ 지문 구성요소별 md5(observe.contract_fingerprint_components) — 다음에 지문이 바뀌면 어느 칸인지(역할 · 함수 · 정책 묶음)를 그날 줄이
  --    바로 말한다. 전날 줄의 구성요소와 다른 열쇠만 fingerprint_components_changed에(이상 목록에는 넣지 않는다 — ⑦ · ⑧이 운다).
  BEGIN
    v_components := observe.contract_fingerprint_components();
  EXCEPTION WHEN OTHERS THEN
    v_components := pg_catalog.jsonb_build_object('error', SQLSTATE);
  END;
  SELECT h.report -> 'fingerprint_components' INTO v_prev_components FROM observe.health_checks h WHERE h.day < v_kst_day ORDER BY h.day DESC LIMIT 1;
  IF v_prev_components IS NOT NULL THEN
    SELECT coalesce(pg_catalog.jsonb_agg(z.name ORDER BY z.name COLLATE "C"), '[]'::jsonb) INTO v_components_changed
      FROM (SELECT coalesce(a.sec, b.sec) || '.' || coalesce(a.part, b.part) AS name
              FROM (SELECT s.key AS sec, e.key AS part, e.value AS h FROM pg_catalog.jsonb_each(v_components) s, pg_catalog.jsonb_each(s.value) e
                     WHERE pg_catalog.jsonb_typeof(s.value) = 'object') a
              FULL JOIN (SELECT s.key AS sec, e.key AS part, e.value AS h FROM pg_catalog.jsonb_each(v_prev_components) s, pg_catalog.jsonb_each(s.value) e
                     WHERE pg_catalog.jsonb_typeof(s.value) = 'object') b ON a.sec = b.sec AND a.part = b.part
             WHERE a.h IS DISTINCT FROM b.h) z;
  END IF;

  v_report := pg_catalog.jsonb_build_object(
    'version', 2, 'checked_at', v_now, 'kst_day', v_kst_day, 'window_since', v_since,
    'ok', pg_catalog.cardinality(v_anomalies) = 0, 'anomalies', pg_catalog.to_jsonb(v_anomalies),
    'crons', v_crons, 'suggestions', pg_catalog.jsonb_build_object('total', v_suggest_total, 'by_language_source', v_suggestions),
    'analysis_jobs', v_jobs_report, 'errors', pg_catalog.jsonb_build_object('server_rows', v_server_errors, 'by_kind', v_errors),
    'quota', v_quota, 'materials', v_materials, 'fingerprints', v_fp, 'fingerprints_previous', v_prev,
    'contract_pins', v_pins, 'fingerprint_components', v_components, 'fingerprint_components_changed', v_components_changed);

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

DO $post$
DECLARE r text; rep jsonb;
BEGIN
  FOREACH r IN ARRAY ARRAY['anon', 'authenticated'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) AND (
         has_function_privilege(r, 'public.observe_daily_health(timestamptz, boolean)', 'EXECUTE')
      OR has_function_privilege(r, 'observe.contract_fingerprint_components()', 'EXECUTE')) THEN
      RAISE EXCEPTION 'observe daily health must be closed to %', r;
    END IF;
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') AND (
       has_function_privilege('service_role', 'observe.contract_fingerprint_components()', 'EXECUTE')
    OR NOT has_function_privilege('service_role', 'public.observe_daily_health(timestamptz, boolean)', 'EXECUTE')) THEN
    RAISE EXCEPTION 'observe daily health grants changed (service_role runs the health check, never the components helper directly)';
  END IF;
  IF (SELECT md5(p.prosrc) FROM pg_catalog.pg_proc p WHERE p.oid = 'public.observe_daily_health(timestamptz,boolean)'::regprocedure) <> '3562ffa57e29eab528585dd4788ef2ba' THEN
    RAISE EXCEPTION 'observe daily health body is not this file''s';
  END IF;
  rep := public.observe_daily_health(now(), false);    -- 읽기만(p_record false) — 줄 · 경보를 쓰지 않는다
  IF (rep ->> 'version')::int <> 2 OR NOT (rep ? 'contract_pins' AND rep ? 'fingerprint_components' AND rep ? 'fingerprint_components_changed')
     OR NOT (rep -> 'fingerprint_components' ? 'platform') THEN
    RAISE EXCEPTION 'observe daily health v2 report shape missing: %', rep - 'crons' - 'quota' - 'errors' - 'analysis_jobs';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_temp.ohp_pins b FULL JOIN pg_temp.ohp_measure() a USING (k) WHERE a.v IS DISTINCT FROM b.v) THEN
    RAISE EXCEPTION 'observe daily health: learning contract fingerprint changed — abort';
  END IF;
END $post$;

DROP FUNCTION pg_temp.ohp_measure();
