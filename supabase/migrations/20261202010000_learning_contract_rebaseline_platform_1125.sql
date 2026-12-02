-- FP-DRIFT-1125 A — 플랫폼이 바꾼 두 가지만 증거로 맞춰 본 뒤 학습 계약 게시값 둘을 새 지문으로 다시 게시한다(재기준).
-- 근거 · 진행: 오너 11/6 「오류를 잡는 작업은 일단 바로 진행해」 + 백엔드 자율 범위(오케스트레이터 12/02 판단 — 결과는 오케스트레이터가 오너에게 보고).
-- 적용 경로 = PR이 main에 병합되면 supabase-migrations.yml(db push)이 운영에 바로 적용한다 → 병합 = 운영 적용.
-- 실행 형태: db push는 파일 전체 + 이력 INSERT를 한 파이프라인(암묵 트랜잭션 하나)으로 보낸다 → BEGIN/COMMIT 없음, SET LOCAL 실효를
--   첫 DO가 확인. 어느 검사든 RAISE하면 이력까지 함께 롤백된다. 실행 주체 postgres. 앱 사용자(JWT)를 만들지 않고 학습 쓰기를 하지 않는다.
-- 왜(운영 읽기 전용 실측 2026-12-02 KST, docs/verification/fp-drift-1125.md):
--   2026-11-25 00:15 KST 무렵 Supabase 플랫폼(supabase_admin — log_statement=none이라 로그 없음)이 두 가지를 바꿨다.
--     ⑴ 역할 authenticator의 전역 설정 session_preload_libraries 'safeupdate' → 'supautils, safeupdate'(pg_db_role_setting 0:authenticator).
--        authenticator는 anon · authenticated · service_role의 구성원이라 activity 지문의 role_closure에 든다 → activity 1f2a7625 → ae62f2e4.
--     ⑵ extensions.pgrst_ddl_watch · pgrst_drop_watch 본문(Supabase 내부 스키마 auth · realtime · storage의 DDL은 PostgREST 재적재 알림을
--        보내지 않게 좁힘. 소유자 · ACL · proconfig 그대로) → admission platform_catalog. ⑴(profile_catalog 경유)과 겹쳐 admission da876300 → acb62aef.
--   게시값은 옛 값 그대로라 require_admission_integrity가 'learning_admission_unavailable', update_streak가 'activity_catalog_drift'로
--   닫힌 채다(fail-closed) — 다음 학습 세션부터 admission · FSRS 적용 · 연속 기록이 바로 거부된다.
--   권한 · 정책 변화는 없다: 두 변경을 되돌려 다시 계산하면 옛 지문이 정확히 나온다 = 지문 범위의 다른 것은 하나도 바뀌지 않았다.
-- 바꾸는 것: fsrs_private.activity_settings.profile_contract_hash · fsrs_private.admission_settings.contract_hash 두 칸(각 1행)과
--   fsrs_private.contract_cache 재계산뿐. 카탈로그(역할 · 함수 · 정책 · 권한)는 건드리지 않는다. core · manual 게시값과 다른 열은 그대로.
--   옛 게시값은 backup_private.learning_contract_pins_20261125에 둔다.
-- 사전 검사(받는 상태는 둘뿐, 그 밖이면 RAISE):
--   ① 고칠 상태 — 아래를 모두 만족해야 다시 게시한다.
--     a. core · manual 게시값 = 지문(그대로 둘 둘이 이미 맞다)
--     b. 게시값 = 옛 값(admission da876300 · profile 1f2a7625), 실제 지문(_live) = 새 값(admission acb62aef · profile ae62f2e4)
--     c. authenticator 전역 설정 배열이 정확히 {session_preload_libraries=supautils, safeupdate, statement_timeout=8s, lock_timeout=8s}
--     d. extensions 함수 여섯의 본문 md5 · ACL · 소유자 · proconfig = 운영 실측(pgrst 둘은 새 본문, 넷은 관측 fixture 본문 그대로)
--     e. 지문 계산 함수와 게이트 함수 본문 md5 = 검토한 본문(다르면 다시 읽고 검토한다)
--     f. 설명된 차이 증명: 지문 함수 본문을 그대로 실행하되 ⑴ authenticator 설정만 옛 배열로, ⑵ pgrst 두 본문만 옛 본문으로 바꿔 계산하면
--        옛 게시값(1f2a7625 · da876300)이 정확히 나온다. 바꾸지 않고 실행하면 지금 값(ae62f2e4 · acb62aef)이 나온다.
--   ② 이미 맞는 상태(이 파일을 이미 적용했거나 지문이 처음부터 맞음) — 네 계약이 모두 게시값 = 지문이면 아무것도 바꾸지 않는다.
-- 사후 검사: 네 계약 동치(core_ok · manual_ok · admission_ok · activity_ok) · require_admission_integrity 통과 · update_streak의 drift 판정
--   (activity 켜짐 · profile 게시값 = 지문) 통과 · core · manual 게시값과 두 설정 행의 다른 열 불변 · 네 실제 지문(_live) 불변(카탈로그를 안 건드림) ·
--   캐시를 지금 다시 계산해(SET CONSTRAINTS … IMMEDIATE) 캐시 유효 · 플랫폼 지문 = 지금 · 캐시 넷 = 게시값 · 백업 두 줄 = 옛 값/새 값.
--   학습 쓰기는 하지 않는다(읽기 판정만).
-- 복원: docs/sql/learning-contract-rebaseline-1125-rollback.sql — 백업 표의 옛 값으로 두 게시값을 되돌리고 캐시를 다시 계산한다(게이트는 다시 닫힌다).
SET LOCAL search_path = '';
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '180s';

-- 실행기 확인: SET LOCAL이 이 트랜잭션에 실제로 걸렸어야 한다(db push 파이프라인 = 암묵 트랜잭션 하나).
DO $runner$
BEGIN
 IF pg_catalog.current_setting('search_path') NOT IN ('', '""') OR pg_catalog.current_setting('lock_timeout') <> '5s'
    OR pg_catalog.current_setting('statement_timeout') <> '3min'
 THEN RAISE EXCEPTION 'rebaseline_1125: SET LOCAL not in effect (search_path=%, lock_timeout=%, statement_timeout=%)',
   pg_catalog.current_setting('search_path'), pg_catalog.current_setting('lock_timeout'), pg_catalog.current_setting('statement_timeout');
 END IF;
END $runner$;

-- ── 공통 도구(pg_temp, 이 세션 전용 · 끝에서 DROP).
-- 네 계약: 게시값 · 게이트가 보는 지문(캐시 경유 이름) · 실제 지문(_live).
CREATE FUNCTION pg_temp.rb_contracts() RETURNS jsonb LANGUAGE sql STABLE SET search_path = '' AS $q$
 SELECT pg_catalog.jsonb_build_object(
  'core_ok', s.contract_hash IS NOT DISTINCT FROM fsrs_private.contract_hash(),
  'manual_ok', m.contract_hash IS NOT DISTINCT FROM fsrs_private.manual_contract_hash(),
  'admission_ok', a.contract_hash IS NOT DISTINCT FROM fsrs_private.admission_contract_hash(),
  'activity_ok', t.profile_contract_hash IS NOT DISTINCT FROM fsrs_private.activity_profile_hash(),
  'core', s.contract_hash, 'manual', m.contract_hash, 'admission', a.contract_hash, 'profile', t.profile_contract_hash,
  'live', pg_catalog.jsonb_build_object('core', fsrs_private.contract_hash_live(), 'manual', fsrs_private.manual_contract_hash_live(),
    'admission', fsrs_private.admission_contract_hash_live(), 'profile', fsrs_private.activity_profile_hash_live()),
  'rows', pg_catalog.jsonb_build_object('settings', pg_catalog.to_jsonb(s), 'manual', pg_catalog.to_jsonb(m),
    'admission', pg_catalog.to_jsonb(a) - 'contract_hash', 'activity', pg_catalog.to_jsonb(t) - 'profile_contract_hash'))
 FROM fsrs_private.settings s, fsrs_private.manual_save_settings m, fsrs_private.admission_settings a, fsrs_private.activity_settings t
$q$;
CREATE FUNCTION pg_temp.rb_md5(p_sig text) RETURNS text LANGUAGE sql STABLE SET search_path = '' AS $q$
 SELECT pg_catalog.md5(p.prosrc) FROM pg_catalog.pg_proc p WHERE p.oid = pg_catalog.to_regprocedure(p_sig)
$q$;
-- extensions 함수 여섯: 본문 md5 · ACL(풀어서 바이트 순 정렬 — 로캘과 무관) · 소유자 · proconfig.
CREATE FUNCTION pg_temp.rb_platform_functions() RETURNS jsonb LANGUAGE sql STABLE SET search_path = '' AS $q$
 SELECT pg_catalog.jsonb_object_agg(p.proname, pg_catalog.jsonb_build_object('md5', pg_catalog.md5(p.prosrc),
   'owner', pg_catalog.pg_get_userbyid(p.proowner), 'proconfig', p.proconfig,
   'acl', (SELECT pg_catalog.jsonb_agg(pg_catalog.jsonb_build_array(y.grantee, y.grantor, y.privilege_type, y.is_grantable)
            ORDER BY y.grantee COLLATE "C", y.grantor COLLATE "C", y.privilege_type COLLATE "C")
           FROM (SELECT CASE WHEN x.grantee = 0 THEN 'PUBLIC' ELSE pg_catalog.pg_get_userbyid(x.grantee)::text END AS grantee,
                   pg_catalog.pg_get_userbyid(x.grantor)::text AS grantor, x.privilege_type, x.is_grantable
                 FROM pg_catalog.aclexplode(p.proacl) x) y)))
 FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
 WHERE n.nspname = 'extensions' AND p.pronargs = 0 AND p.proname IN ('grant_pg_cron_access', 'grant_pg_graphql_access', 'grant_pg_net_access',
   'pgrst_ddl_watch', 'pgrst_drop_watch', 'set_graphql_placeholder')
$q$;
-- 운영 실측(2026-12-02 KST 읽기 전용). pgrst 둘 = 11/25 새 본문, 넷 = 관측 fixture(supabase/tests/fixtures/m09-learning-contracts-20261010.sql) 그대로.
CREATE FUNCTION pg_temp.rb_platform_expected() RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path = '' AS $q$
 SELECT pg_catalog.jsonb_build_object(
  'grant_pg_cron_access', pg_catalog.jsonb_build_object('md5', '3a3917aad6ddd66182bf45b7490c3029', 'acl', d.dash),
  'grant_pg_net_access', pg_catalog.jsonb_build_object('md5', '2ee4e6920eeba3068bcfa838105352e2', 'acl', d.dash),
  'grant_pg_graphql_access', pg_catalog.jsonb_build_object('md5', 'dd3f3e2bb94cff45ef24b9cecb6af1c8', 'acl', d.pg),
  'set_graphql_placeholder', pg_catalog.jsonb_build_object('md5', 'a2bc2d00b2cc2f5e8d2d6b8d73e2c360', 'acl', d.pg),
  'pgrst_ddl_watch', pg_catalog.jsonb_build_object('md5', '13ad6c2de901981ef320c4c3fd688d80', 'acl', d.pg),
  'pgrst_drop_watch', pg_catalog.jsonb_build_object('md5', 'af2fdf1fa2d2d85d3e56f51dfa61dbe4', 'acl', d.pg))
 FROM (SELECT
   '[["PUBLIC","supabase_admin","EXECUTE",false],["dashboard_user","supabase_admin","EXECUTE",false],["supabase_admin","supabase_admin","EXECUTE",true]]'::jsonb dash,
   '[["PUBLIC","supabase_admin","EXECUTE",false],["postgres","supabase_admin","EXECUTE",true],["supabase_admin","supabase_admin","EXECUTE",false]]'::jsonb pg) d
$q$;
CREATE FUNCTION pg_temp.rb_authenticator() RETURNS text[] LANGUAGE sql STABLE SET search_path = '' AS $q$
 SELECT s.setconfig FROM pg_catalog.pg_db_role_setting s JOIN pg_catalog.pg_roles r ON r.oid = s.setrole
 WHERE s.setdatabase = 0 AND r.rolname = 'authenticator'
$q$;

-- 설명된 차이 증명(f). 지문 함수 본문(prosrc)을 그대로 실행하되 정해진 자리만 바꾼다. 바꿀 자리가 정확히 그 수만큼 있어야 한다.
CREATE FUNCTION pg_temp.rb_count(p_src text, p_pat text) RETURNS integer LANGUAGE sql IMMUTABLE SET search_path = '' AS $q$
 SELECT (pg_catalog.length(p_src) - pg_catalog.length(pg_catalog.replace(p_src, p_pat, ''))) / pg_catalog.length(p_pat)
$q$;
-- activity: role_closure의 authenticator 행만 rolconfig를 p_cfg로(NULL이면 바꾸지 않음).
CREATE FUNCTION pg_temp.rb_activity(p_cfg text[]) RETURNS text LANGUAGE plpgsql STABLE SET search_path = '' AS $q$
DECLARE src text; pat constant text := 'fsrs_private.activity_platform_role_catalog()'; v text; n integer;
BEGIN
 SELECT p.prosrc INTO STRICT src FROM pg_catalog.pg_proc p WHERE p.oid = 'fsrs_private.activity_profile_hash_live()'::pg_catalog.regprocedure;
 IF pg_temp.rb_count(src, pat) <> 1 THEN RAISE EXCEPTION 'rebaseline_1125: activity body has % role_closure calls (expected 1)', pg_temp.rb_count(src, pat); END IF;
 SELECT pg_catalog.count(*) INTO n FROM pg_catalog.jsonb_array_elements(fsrs_private.activity_platform_role_catalog() -> 'roles') e WHERE e ->> 'rolname' = 'authenticator';
 IF n <> 1 THEN RAISE EXCEPTION 'rebaseline_1125: authenticator appears % times in role_closure (expected 1)', n; END IF;
 IF p_cfg IS NOT NULL THEN
  src := pg_catalog.replace(src, pat, pg_catalog.format(
   '(SELECT pg_catalog.jsonb_set(c, ''{roles}'', (SELECT pg_catalog.jsonb_agg(CASE WHEN e ->> ''rolname'' = ''authenticator'' '
   'THEN pg_catalog.jsonb_set(e, ''{rolconfig}'', %L::jsonb) ELSE e END ORDER BY o) FROM pg_catalog.jsonb_array_elements(c -> ''roles'') WITH ORDINALITY x(e, o))) '
   'FROM (SELECT fsrs_private.activity_platform_role_catalog() c) s)', pg_catalog.to_jsonb(p_cfg)::text));
 END IF;
 EXECUTE pg_catalog.regexp_replace(src, ';\s*$', '') INTO v;
 RETURN v;
END
$q$;
-- admission: profile_catalog를 p_profile로, platform_catalog의 pgrst 두 본문을 옛 본문으로(p_old_pgrst).
CREATE FUNCTION pg_temp.rb_admission(p_profile text, p_old_pgrst boolean) RETURNS text LANGUAGE plpgsql STABLE SET search_path = '' AS $q$
DECLARE src text; v text; srcx text;
 p_prof constant text := 'to_jsonb(fsrs_private.activity_profile_hash())';
 p_md5 constant text := 'pg_catalog.md5(p.prosrc)';
 p_def constant text := 'pg_catalog.pg_get_functiondef(p.oid)';
 -- 관측 fixture(2026-10-10)와 11/24까지의 운영 본문(md5 7f27b8118fea5c88b0164331292859e3 · bc09cc3003d66f91844af4cb05e203b7).
 old_ddl constant text := $old_ddl$
DECLARE
  cmd record;
BEGIN
  FOR cmd IN SELECT * FROM pg_event_trigger_ddl_commands()
  LOOP
    IF cmd.command_tag IN (
      'CREATE SCHEMA', 'ALTER SCHEMA'
    , 'CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO', 'ALTER TABLE'
    , 'CREATE FOREIGN TABLE', 'ALTER FOREIGN TABLE'
    , 'CREATE VIEW', 'ALTER VIEW'
    , 'CREATE MATERIALIZED VIEW', 'ALTER MATERIALIZED VIEW'
    , 'CREATE FUNCTION', 'ALTER FUNCTION'
    , 'CREATE TRIGGER'
    , 'CREATE TYPE', 'ALTER TYPE'
    , 'CREATE RULE'
    , 'COMMENT'
    )
    -- don't notify in case of CREATE TEMP table or other objects created on pg_temp
    AND cmd.schema_name is distinct from 'pg_temp'
    THEN
      NOTIFY pgrst, 'reload schema';
    END IF;
  END LOOP;
END; $old_ddl$;
 old_drop constant text := $old_drop$
DECLARE
  obj record;
BEGIN
  FOR obj IN SELECT * FROM pg_event_trigger_dropped_objects()
  LOOP
    IF obj.object_type IN (
      'schema'
    , 'table'
    , 'foreign table'
    , 'view'
    , 'materialized view'
    , 'function'
    , 'trigger'
    , 'type'
    , 'rule'
    )
    AND obj.is_temporary IS false -- no pg_temp objects
    THEN
      NOTIFY pgrst, 'reload schema';
    END IF;
  END LOOP;
END; $old_drop$;
BEGIN
 IF pg_catalog.md5(old_ddl) <> '7f27b8118fea5c88b0164331292859e3' OR pg_catalog.md5(old_drop) <> 'bc09cc3003d66f91844af4cb05e203b7'
 THEN RAISE EXCEPTION 'rebaseline_1125: embedded previous pgrst bodies are not the observed ones'; END IF;
 SELECT p.prosrc INTO STRICT src FROM pg_catalog.pg_proc p WHERE p.oid = 'fsrs_private.admission_contract_hash_live()'::pg_catalog.regprocedure;
 IF pg_temp.rb_count(src, p_prof) <> 1 OR pg_temp.rb_count(src, p_md5) <> 12 OR pg_temp.rb_count(src, p_def) <> 10
 THEN RAISE EXCEPTION 'rebaseline_1125: admission body shape changed (profile %, md5 %, functiondef %)',
   pg_temp.rb_count(src, p_prof), pg_temp.rb_count(src, p_md5), pg_temp.rb_count(src, p_def); END IF;
 IF p_profile IS NOT NULL THEN src := pg_catalog.replace(src, p_prof, pg_catalog.format('to_jsonb(%L::text)', p_profile)); END IF;
 IF p_old_pgrst THEN
  srcx := pg_catalog.format('(CASE p.oid WHEN pg_catalog.to_regprocedure(''extensions.pgrst_ddl_watch()'')::oid THEN %L '
    'WHEN pg_catalog.to_regprocedure(''extensions.pgrst_drop_watch()'')::oid THEN %L ELSE p.prosrc END)', old_ddl, old_drop);
  src := pg_catalog.replace(src, p_md5, 'pg_catalog.md5(' || srcx || ')');
  src := pg_catalog.replace(src, p_def, 'pg_catalog.replace(pg_catalog.pg_get_functiondef(p.oid), p.prosrc, ' || srcx || ')');
 END IF;
 EXECUTE src INTO v;
 RETURN v;
END
$q$;

CREATE TEMP TABLE rb_state ON COMMIT DROP AS SELECT NULL::text AS mode, pg_temp.rb_contracts() AS before;

DO $pre$
DECLARE c jsonb := (SELECT s.before FROM rb_state s); act_now text; act_old text; adm_now text; adm_old text; fn jsonb; ex jsonb; k text;
BEGIN
 -- e. 검토한 본문(운영 실측 md5) — 지문 계산 · 캐시 · 게이트. 다르면 이 증명 방법 자체를 다시 검토한다.
 IF pg_temp.rb_md5('fsrs_private.activity_profile_hash_live()') IS DISTINCT FROM '2c3b288d2739925159418048da75a65d'
    OR pg_temp.rb_md5('fsrs_private.admission_contract_hash_live()') IS DISTINCT FROM 'ef7227c3f7d3ff47760d9ce06c844231'
    OR pg_temp.rb_md5('fsrs_private.activity_platform_role_catalog()') IS DISTINCT FROM '5e76c86d0fe5fddf1329cf17de1ba732'
    OR pg_temp.rb_md5('fsrs_private.activity_profile_hash()') IS DISTINCT FROM '736951378f33fd64a83eddc0e28d3925'
    OR pg_temp.rb_md5('fsrs_private.admission_contract_hash()') IS DISTINCT FROM 'be0c24ae4f995b25532d9c5b4b49c416'
    OR pg_temp.rb_md5('fsrs_private.contract_platform_fingerprint()') IS DISTINCT FROM '1c18154e056abc91c36aa5fbe79c8d70'
    OR pg_temp.rb_md5('fsrs_private.contract_cache_refresh()') IS DISTINCT FROM '74a07851b2962298a5bb32d314c187e7'
    OR pg_temp.rb_md5('fsrs_private.contract_cache_invalidate_now()') IS DISTINCT FROM 'c52a261688da9e8ce930134f23292b14'
    OR pg_temp.rb_md5('fsrs_private.require_admission_integrity()') IS DISTINCT FROM '84a89f959af0863e337a9b55bae8ca3c'
    OR pg_temp.rb_md5('public.update_streak(uuid)') IS DISTINCT FROM 'f9e83f7b770c391541c961a7704f16c3'
 THEN RAISE EXCEPTION 'rebaseline_1125: a reviewed function body changed — re-read before applying'; END IF;
 -- a. core · manual은 이미 맞아야 한다(이 파일은 둘을 건드리지 않는다).
 IF NOT (c->>'core_ok')::boolean OR NOT (c->>'manual_ok')::boolean THEN RAISE EXCEPTION 'rebaseline_1125: core/manual contracts drifted %', c - 'rows'; END IF;
 -- ② 이미 맞는 상태 — 아무것도 바꾸지 않는다.
 IF (c->>'admission_ok')::boolean AND (c->>'activity_ok')::boolean THEN
  UPDATE rb_state SET mode = 'noop';
  RAISE NOTICE 'rebaseline_1125: contracts already consistent (admission %, profile %) — no-op', c->>'admission', c->>'profile';
  RETURN;
 END IF;
 -- b. 게시값 = 옛 값 · 실제 지문 = 새 값.
 IF c->>'admission' IS DISTINCT FROM 'da8763000d23d584b2dc993555b5367d' OR c->>'profile' IS DISTINCT FROM '1f2a7625c0047c7a3f941244b11d48be'
 THEN RAISE EXCEPTION 'rebaseline_1125: pins are not the reviewed previous values (admission %, profile %)', c->>'admission', c->>'profile'; END IF;
 IF c->'live'->>'admission' IS DISTINCT FROM 'acb62aeff2cca7b9b0d090cd8fcde6e3' OR c->'live'->>'profile' IS DISTINCT FROM 'ae62f2e402854a3b6e5847cfa9fa81d6'
 THEN RAISE EXCEPTION 'rebaseline_1125: live fingerprints are not the reviewed drifted values (admission %, profile %)', c->'live'->>'admission', c->'live'->>'profile'; END IF;
 -- c. authenticator 전역 설정(배열 전체가 정확히 같아야 한다).
 IF pg_temp.rb_authenticator() IS DISTINCT FROM ARRAY['session_preload_libraries=supautils, safeupdate', 'statement_timeout=8s', 'lock_timeout=8s']::text[]
 THEN RAISE EXCEPTION 'rebaseline_1125: authenticator settings are not the reviewed platform value (%)', pg_temp.rb_authenticator(); END IF;
 -- d. extensions 함수 여섯.
 fn := pg_temp.rb_platform_functions(); ex := pg_temp.rb_platform_expected();
 IF (SELECT pg_catalog.count(*) FROM pg_catalog.jsonb_object_keys(fn)) <> 6 THEN RAISE EXCEPTION 'rebaseline_1125: platform functions missing %', fn; END IF;
 FOR k IN SELECT pg_catalog.jsonb_object_keys(ex) LOOP
  IF fn->k->>'md5' IS DISTINCT FROM ex->k->>'md5' OR fn->k->'acl' IS DISTINCT FROM ex->k->'acl' OR fn->k->>'owner' IS DISTINCT FROM 'supabase_admin'
     OR fn->k->'proconfig' IS DISTINCT FROM '["search_path=\"\""]'::jsonb
  THEN RAISE EXCEPTION 'rebaseline_1125: extensions.% is not the reviewed platform function (got %, expected %)', k, fn->k, ex->k; END IF;
 END LOOP;
 -- f. 설명된 차이 증명.
 act_now := pg_temp.rb_activity(NULL);
 act_old := pg_temp.rb_activity(ARRAY['session_preload_libraries=safeupdate', 'statement_timeout=8s', 'lock_timeout=8s']::text[]);
 adm_now := pg_temp.rb_admission(NULL, false);
 adm_old := pg_temp.rb_admission(act_old, true);
 IF act_now IS DISTINCT FROM c->'live'->>'profile' OR adm_now IS DISTINCT FROM c->'live'->>'admission'
 THEN RAISE EXCEPTION 'rebaseline_1125: re-executed bodies do not reproduce the live fingerprints (activity %, admission %)', act_now, adm_now; END IF;
 IF act_old IS DISTINCT FROM c->>'profile' OR adm_old IS DISTINCT FROM c->>'admission'
 THEN RAISE EXCEPTION 'rebaseline_1125: reverting the two platform changes does not reproduce the pins (activity % vs %, admission % vs %) — unexplained drift',
   act_old, c->>'profile', adm_old, c->>'admission'; END IF;
 UPDATE rb_state SET mode = 'repin';
 RAISE NOTICE 'rebaseline_1125: drift fully explained by the two platform changes — re-pinning';
END $pre$;

-- ── 백업 · 다시 게시(고칠 상태에서만). 백업 표 생성은 임시 객체가 아닌 DDL이라 캐시를 무효로 표시한다(아래에서 지금 다시 계산).
DO $change$
DECLARE n integer;
BEGIN
 IF (SELECT s.mode FROM rb_state s) IS DISTINCT FROM 'repin' THEN RETURN; END IF;
 CREATE SCHEMA IF NOT EXISTS backup_private;
 REVOKE ALL ON SCHEMA backup_private FROM PUBLIC, anon, authenticated;
 CREATE TABLE IF NOT EXISTS backup_private.learning_contract_pins_20261125 (
  pin text PRIMARY KEY CHECK (pin IN ('admission', 'profile')),
  previous text NOT NULL CHECK (previous ~ '^[0-9a-f]{32}$'),
  repinned text NOT NULL CHECK (repinned ~ '^[0-9a-f]{32}$'),
  backed_up_at timestamptz NOT NULL DEFAULT pg_catalog.now()
 );
 ALTER TABLE backup_private.learning_contract_pins_20261125 ENABLE ROW LEVEL SECURITY;
 REVOKE ALL ON TABLE backup_private.learning_contract_pins_20261125 FROM PUBLIC, anon, authenticated, service_role;
 INSERT INTO backup_private.learning_contract_pins_20261125 (pin, previous, repinned) VALUES
  ('profile', '1f2a7625c0047c7a3f941244b11d48be', 'ae62f2e402854a3b6e5847cfa9fa81d6'),
  ('admission', 'da8763000d23d584b2dc993555b5367d', 'acb62aeff2cca7b9b0d090cd8fcde6e3')
 ON CONFLICT (pin) DO UPDATE SET previous = EXCLUDED.previous, repinned = EXCLUDED.repinned, backed_up_at = pg_catalog.now();
 -- profile → admission 순서(admission이 profile 지문 값을 품는다 — 선례 20261026010000).
 UPDATE fsrs_private.activity_settings SET profile_contract_hash = 'ae62f2e402854a3b6e5847cfa9fa81d6' WHERE profile_contract_hash = '1f2a7625c0047c7a3f941244b11d48be';
 GET DIAGNOSTICS n = ROW_COUNT;
 IF n <> 1 THEN RAISE EXCEPTION 'rebaseline_1125: profile pin touched % rows', n; END IF;
 UPDATE fsrs_private.admission_settings SET contract_hash = 'acb62aeff2cca7b9b0d090cd8fcde6e3' WHERE contract_hash = 'da8763000d23d584b2dc993555b5367d';
 GET DIAGNOSTICS n = ROW_COUNT;
 IF n <> 1 THEN RAISE EXCEPTION 'rebaseline_1125: admission pin touched % rows', n; END IF;
 -- 캐시: 플랫폼 지문이 옛 값이라 지금은 쓰이지 않는다 → 무효로 표시하고 아래에서 다시 계산한다.
 PERFORM fsrs_private.contract_cache_invalidate_now();
END $change$;

-- 캐시 갱신을 지금 실행한다(커밋 때 할 일과 같은 함수 — 20261023170000). 무효가 아니면 아무 일도 없다.
SET CONSTRAINTS fsrs_private.contract_cache_refresh IMMEDIATE;
SET CONSTRAINTS fsrs_private.contract_cache_refresh DEFERRED;

-- ── 사후 검사(읽기 판정만 — 학습 쓰기 없음).
DO $post$
DECLARE s record; c jsonb := pg_temp.rb_contracts(); k record; b record;
BEGIN
 SELECT * INTO STRICT s FROM rb_state;
 IF NOT ((c->>'core_ok')::boolean AND (c->>'manual_ok')::boolean AND (c->>'admission_ok')::boolean AND (c->>'activity_ok')::boolean)
 THEN RAISE EXCEPTION 'rebaseline_1125: contracts not consistent after run %', c - 'rows'; END IF;
 IF c->>'core' IS DISTINCT FROM s.before->>'core' OR c->>'manual' IS DISTINCT FROM s.before->>'manual'
 THEN RAISE EXCEPTION 'rebaseline_1125: core/manual pins moved'; END IF;
 IF c->'rows' IS DISTINCT FROM s.before->'rows' THEN RAISE EXCEPTION 'rebaseline_1125: other settings columns changed % -> %', s.before->'rows', c->'rows'; END IF;
 IF c->'live' IS DISTINCT FROM s.before->'live' THEN RAISE EXCEPTION 'rebaseline_1125: live fingerprints moved (catalog must stay untouched) % -> %', s.before->'live', c->'live'; END IF;
 PERFORM fsrs_private.require_admission_integrity();
 -- update_streak의 drift 판정(본문 그대로의 두 조건) — 실제 호출은 쓰기라 하지 않는다.
 IF NOT (SELECT t.enabled AND t.profile_contract_hash IS NOT DISTINCT FROM fsrs_private.activity_profile_hash() FROM fsrs_private.activity_settings t)
 THEN RAISE EXCEPTION 'rebaseline_1125: update_streak would still raise activity_disabled/activity_catalog_drift'; END IF;
 IF s.mode = 'noop' THEN
  IF c - 'rows' IS DISTINCT FROM s.before - 'rows' THEN RAISE EXCEPTION 'rebaseline_1125: no-op run changed contracts'; END IF;
  RAISE NOTICE 'rebaseline_1125: no-op ok %', c - 'rows' - 'live';
  RETURN;
 END IF;
 IF c->>'admission' IS DISTINCT FROM 'acb62aeff2cca7b9b0d090cd8fcde6e3' OR c->>'profile' IS DISTINCT FROM 'ae62f2e402854a3b6e5847cfa9fa81d6'
 THEN RAISE EXCEPTION 'rebaseline_1125: pins are not the reviewed new values %', c - 'rows'; END IF;
 SELECT * INTO STRICT k FROM fsrs_private.contract_cache;
 IF NOT k.valid OR k.fingerprint IS DISTINCT FROM fsrs_private.contract_platform_fingerprint()
    OR k.core IS DISTINCT FROM c->>'core' OR k.manual IS DISTINCT FROM c->>'manual' OR k.admission IS DISTINCT FROM c->>'admission' OR k.profile IS DISTINCT FROM c->>'profile'
 THEN RAISE EXCEPTION 'rebaseline_1125: contract cache not refreshed to the pins (valid %, admission %, profile %)', k.valid, k.admission, k.profile; END IF;
 IF (SELECT pg_catalog.jsonb_object_agg(x.pin, pg_catalog.jsonb_build_array(x.previous, x.repinned)) FROM backup_private.learning_contract_pins_20261125 x)
    IS DISTINCT FROM '{"profile":["1f2a7625c0047c7a3f941244b11d48be","ae62f2e402854a3b6e5847cfa9fa81d6"],"admission":["da8763000d23d584b2dc993555b5367d","acb62aeff2cca7b9b0d090cd8fcde6e3"]}'::jsonb
 THEN RAISE EXCEPTION 'rebaseline_1125: backup rows are not the previous/new pins'; END IF;
 IF pg_catalog.has_table_privilege('anon', 'backup_private.learning_contract_pins_20261125', 'SELECT')
    OR pg_catalog.has_table_privilege('authenticated', 'backup_private.learning_contract_pins_20261125', 'SELECT')
    OR pg_catalog.has_table_privilege('service_role', 'backup_private.learning_contract_pins_20261125', 'SELECT')
 THEN RAISE EXCEPTION 'rebaseline_1125: backup table readable by API roles'; END IF;
 RAISE NOTICE 'rebaseline_1125: re-pinned admission % -> %, profile % -> % · cache valid · gate open',
   s.before->>'admission', c->>'admission', s.before->>'profile', c->>'profile';
END $post$;

DROP FUNCTION pg_temp.rb_admission(text, boolean); DROP FUNCTION pg_temp.rb_activity(text[]); DROP FUNCTION pg_temp.rb_count(text, text);
DROP FUNCTION pg_temp.rb_authenticator(); DROP FUNCTION pg_temp.rb_platform_expected(); DROP FUNCTION pg_temp.rb_platform_functions();
DROP FUNCTION pg_temp.rb_md5(text); DROP FUNCTION pg_temp.rb_contracts();
DROP TABLE pg_temp.rb_state;
