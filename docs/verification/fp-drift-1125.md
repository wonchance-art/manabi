# FP-DRIFT-1125 — 학습 계약 지문 activity · admission 변화 (2026-12-02 KST)

오케스트레이터 발주(읽기 전용 조사 → 조치 A · B). 운영 DB 조사는 읽기 전용 SELECT · CTE만 했다
(`BEGIN READ ONLY` + `SET LOCAL search_path = ''`, 임시 객체 없음). 사용자 행 · 사용자 자료는 읽거나 옮기지 않았다.
여기에는 카탈로그 · 지문 값만 적는다.

## 증상

- `observe.health_checks`에서 11/24 03:30 KST 줄과 11/25 03:30 KST 줄 사이에 지문 둘이 바뀌었다.
  - activity: 1f2a7625 → ae62f2e4
  - admission: da876300 → acb62aef
  - core ed94c465 · manual 1801ec03은 그대로다.
- 게시값(`fsrs_private.activity_settings.profile_contract_hash` · `admission_settings.contract_hash`)은 옛 값 그대로다.
  그래서 게이트가 닫혀 있다(fail-closed).
  - `require_admission_integrity()` → `learning_admission_unavailable`
  - `update_streak()` → `activity_catalog_drift`
  - 읽기 전용 판정(12/02): core_ok=t · manual_ok=t · admission_ok=f · activity_ok=f.
- 실제 피해는 아직 관측되지 않았다.
  - 마지막 학습 쓰기는 11/03(review_events), 마지막 로그인은 11/16이다.
  - 11/24~12/02 로그에 해당 오류가 없다.
  - 다만 다음 학습 세션부터 admission · FSRS 적용 · 연속 기록이 바로 거부된다.

## 원인 — Supabase 플랫폼 정비 두 가지 (11/25 00:15 KST 무렵, supabase_admin)

### 시점 좁히기 (xmin)

| 기준 | xid |
|---|---|
| `contract_cache` 갱신(#1812, 11/24 18:56 KST) | 35311 |
| 11/25 health 줄 | 35331 |

그 사이에 카탈로그 행을 바꾼 트랜잭션은 아래 둘뿐이다(pg_class · pg_attribute · pg_proc · pg_namespace · pg_auth_members ·
pg_db_role_setting · pg_database · pg_extension · pg_event_trigger · pg_policy · pg_trigger · pg_type · pg_default_acl ·
pg_constraint · pg_index · pg_shdepend 전수).

1. xid 35315 — `pg_db_role_setting (db 0, authenticator)`
   - `session_preload_libraries`가 `safeupdate`에서 `supautils, safeupdate`로 바뀌었다.
   - 배열은 `{session_preload_libraries=supautils, safeupdate, statement_timeout=8s, lock_timeout=8s}`다.
2. xid 35321~35326 — `extensions` 함수 여섯을 CREATE OR REPLACE했다.
   - 대상: grant_pg_graphql_access · set_graphql_placeholder · grant_pg_cron_access · grant_pg_net_access · pgrst_ddl_watch · pgrst_drop_watch.
   - 넷은 본문 md5 · ACL이 관측 fixture(2026-10-10)와 같다.
   - 본문이 실제로 바뀐 것은 둘이다.
     - `pgrst_ddl_watch` 7f27b811 → 13ad6c2d
     - `pgrst_drop_watch` bc09cc30 → af2fdf1f
     - 바뀐 내용: auth · realtime · _realtime · storage 스키마 객체의 DDL에는 PostgREST `reload schema` 알림을 보내지 않는다.
       트리거 · 룰은 소속 테이블의 스키마로 판정한다.
     - 소유자 · ACL · proconfig는 그대로다.
     - 새 본문 원문은 `supabase/tests/fixtures/supabase-platform-pgrst-watch-20261125.sql`에 있다.

### 로그 · 플랫폼 이벤트

- 11/25 00:15:07 KST에 pgbouncer 장기 연결(age 1128032s)이 끊겼다.
- 00:15:15에 PostgREST가 `pgrst` 채널로 schema reload를 6번 받았다(함수 여섯 재정의와 같은 수). 이어 재연결했고, `Config reloaded`가 2번 찍혔다.
- Postgres 로그에는 checkpoint만 있다.
  - 전역 `log_statement=ddl`인데 `supabase_admin`만 `log_statement=none`이다.
  - 따라서 실행 주체는 supabase_admin(플랫폼)이다. postgres · 대시보드가 실행했다면 로그에 남았어야 한다.
- 03:06의 `immediate force wait` checkpoint는 매일 같은 시각에 찍히는 백업이라 무관하다.
- 그 밖의 확인:
  - 재시작 없음(postmaster 10/29 기동), PG 17.6 그대로.
  - 콜레이션 버전 일치, 확장 목록 그대로.
  - 11/24 18:56 KST 이후 새 역할 · 소속 · profiles 정책/트리거/제약/인덱스 없음(oid 기준).

### 재현으로 확정 — 두 변경을 되돌려 계산하면 옛 지문이 정확히 나온다

지문 함수 본문(prosrc)을 그대로 실행하되 정해진 자리만 바꿨다. 운영에서 읽기 전용으로 계산했다(`query_to_xml`).

| 계산 | activity | admission |
|---|---|---|
| 지금 그대로 | ae62f2e4 (live와 같음) | acb62aef (live와 같음) |
| authenticator 설정만 옛 배열 | **1f2a7625** (옛 게시값) | — |
| profile만 옛 값 | — | 31512c7f |
| pgrst 두 본문만 옛 본문 | — | 198ad57a |
| 둘 다 옛 값 | — | **da876300** (옛 게시값) |

- 지문 범위에서 이 두 가지 말고 바뀐 것은 없다. activity는 role_closure 전체 pg_roles 행 · 소속 · profiles 정책/권한까지 덮는다.
- admission은 ⑴(profile_catalog 경유)과 ⑵(platform_catalog) 두 원인이 겹쳐 바뀌었다.

재현 쿼리(읽기 전용, 운영 SQL 편집기 · 그대로 실행) — activity:

```sql
BEGIN READ ONLY; SET LOCAL search_path TO '';
SELECT pg_catalog.substring(pg_catalog.query_to_xml(pg_catalog.regexp_replace(pg_catalog.replace(p.prosrc,
  'fsrs_private.activity_platform_role_catalog()',
  '(SELECT pg_catalog.jsonb_set(c, ''{roles}'', (SELECT pg_catalog.jsonb_agg(CASE WHEN e ->> ''rolname'' = ''authenticator'' '
  || 'THEN pg_catalog.jsonb_set(e, ''{rolconfig}'', ''["session_preload_libraries=safeupdate","statement_timeout=8s","lock_timeout=8s"]''::jsonb) '
  || 'ELSE e END ORDER BY o) FROM pg_catalog.jsonb_array_elements(c -> ''roles'') WITH ORDINALITY x(e, o))) '
  || 'FROM (SELECT fsrs_private.activity_platform_role_catalog() c) s)'), ';\s*$', ''), false, false, '')::text, '<md5>(.*)</md5>') AS activity_with_old_authenticator
FROM pg_catalog.pg_proc p WHERE p.oid = 'fsrs_private.activity_profile_hash_live()'::pg_catalog.regprocedure;
ROLLBACK;
-- → 1f2a7625c0047c7a3f941244b11d48be
```

- admission도 같은 방법이다. `to_jsonb(fsrs_private.activity_profile_hash())`를 위 값으로 바꾼다.
  `pg_catalog.md5(p.prosrc)` · `pg_catalog.pg_get_functiondef(p.oid)`의 pgrst 두 함수 자리는 옛 본문으로 바꿔 실행한다.
  옛 본문은 관측 fixture의 두 본문이다.
- 마이그레이션 A의 `pg_temp.rb_activity` · `pg_temp.rb_admission`이 이 계산을 그대로 한다.
  운영에서 그 식 그대로 읽기 전용으로 계산하면 1f2a7625 · da876300이 나온다(12/02 확인).
- 주의: 지문 함수는 `SET search_path TO ''`로 돈다. 다시 계산할 때도 `search_path=''`여야 같은 값이 나온다.
  그렇지 않으면 `pg_get_expr` · `pg_get_functiondef` 출력의 스키마 표기가 달라진다.

## 영향

- 권한 · 정책: 확대 없음.
  - 소속 변경 행이 없다.
  - role_closure 역할 행은 rolconfig 한 칸 말고 같다.
  - profiles · admission 대상 표의 정책 · RLS · ACL이 같다(위 재현이 증명).
  - supautils는 Supabase가 예약 역할 · 특권 조작을 막는 제약 확장이다.
  - pgrst 변경은 알림만 줄였다.
- 운영: 학습 게이트가 닫혔다(위). `contract_cache`도 플랫폼 지문 불일치로 쓰이지 않는다(1bbd6726 vs live c1d48715).
- 감시 공백: 점검은 「전날 대비」만 봐서 11/25에 한 번 울리고(alerted_at 03:30) 11/26부터 7일 조용했다.

## 조치

### A — 재기준 `supabase/migrations/20261202010000_learning_contract_rebaseline_platform_1125.sql`

- 사전 검사(하나라도 다르면 RAISE)
  - a. core · manual이 이미 맞음
  - b. 게시값 = 옛 값 · live = 새 값
  - c. authenticator 배열 전체 일치
  - d. extensions 함수 여섯의 md5 · ACL(풀어서 바이트 순) · 소유자 · proconfig
  - e. 지문 · 캐시 · 게이트 함수 본문 md5
  - f. 위 재현을 마이그레이션 안에서 다시 계산 — 되돌린 값 = 게시값, 그대로 = live
- 다시 게시하는 칸: `activity_settings.profile_contract_hash` · `admission_settings.contract_hash` 둘(각 1행, profile → admission 순서).
  - 백업: `backup_private.learning_contract_pins_20261125`(옛 값/새 값).
  - 캐시는 무효로 표시한 뒤 지금 다시 계산한다.
  - 카탈로그는 건드리지 않는다.
- 이미 맞는 상태(재적용 · 관측 fixture 사슬)에서는 아무것도 바꾸지 않는다.
- 사후 검사:
  - 네 계약 동치 · `require_admission_integrity` 통과
  - update_streak drift 판정 통과(쓰기 없이 조건만)
  - core · manual · 다른 열 · live 넷 불변
  - 캐시 유효 · 백업 두 줄 · API 역할 읽기 불가
- 복원: `docs/sql/learning-contract-rebaseline-1125-rollback.sql`. 백업의 옛 값으로 되돌리면 게이트가 다시 닫힌다.
- 계약: PGlite `supabase/tests/learning-contract-rebaseline-1125.mjs`(CI).
  - 관측 fixture + 운영 순서 마이그레이션 위에서 운영과 같은 플랫폼 변경을 재현하고 게이트가 닫히는 것을 확인한다.
  - 일치하면 다시 게시한다.
  - 거부 9가지: 운영 상수 그대로 · authenticator 다름 · pgrst 본문 다름 · pgrst ACL 넓어짐 · profiles 열 권한 확대 ·
    extensions 스키마 권한 확대 · 게시값 다름 · core 어긋남 · 게이트 본문 바뀜.
    거부된 뒤에는 상태가 그대로다.
  - 재적용 무변경 · 복원 · 복원 재실행 무변경 · 다시 적용을 확인한다.
  - `supabase/tests/post-observation-migrations.mjs`에서는 no-op으로 통과한다.

### B — 감시 보강 `supabase/migrations/20261202020000_observe_health_pin_drift_components.sql`

- `observe_daily_health` 보고를 version 2로 올린다.
  - `contract_pins`: 게시값과 게이트 지문을 비교한다. 다르면 이상 `contract_pin_drift:<k>`를 어긋나 있는 동안 매일 낸다.
  - `fingerprint_components`: 계약 넷의 열쇠 묶음별 md5와 전역 카탈로그 칸별 md5.
  - `fingerprint_components_changed`: 전날 줄과 다른 칸.
- 관측 fixture 위에서 이번 변경을 재현하면 다음 날 줄이 바뀐 칸을 바로 말한다:
  `activity.role_closure.role:authenticator` · `admission.platform_catalog.function:extensions.pgrst_ddl_watch()` ·
  `admission.platform_catalog.function:extensions.pgrst_drop_watch()` · `admission.profile_catalog` · `platform.role:authenticator` ·
  `platform.role_setting:*:authenticator`.
- 복원: `docs/sql/observe-daily-health-20261202-rollback.sql`(20261108050000 본문으로 바이트 그대로).
- 계약: PGlite `supabase/tests/observe-health-pin-drift.mjs`(CI) + 위 rebaseline 계약의 실제 본문 구성요소 검사.

## 남은 것

- supautils는 superuser 세션에서 사용자 이벤트 트리거를 건너뛴다. 그래서 플랫폼이 superuser로 바꾸면 캐시 무효화는 그 순간 모른다.
  플랫폼 지문 비교가 대신 잡는다(20261023170000에 문서화된 틈 그대로).
- 다음 플랫폼 정비가 지문 범위를 또 건드리면 B가 그날부터 매일 울린다. 그때도 같은 방식으로 원인을 증명한 뒤 재기준한다.
