/** Local, disposable PGlite only — never connects to Supabase (FP-DRIFT-1125 A · 2026-12-02 KST).
 * 20261202010000_learning_contract_rebaseline_platform_1125: 플랫폼이 바꾼 두 가지(authenticator 전역 설정 · pgrst 두 본문)로만 설명되는
 * 지문 차이일 때만 admission · activity profile 게시값을 다시 게시한다.
 * 재현: 관측 fixture + 운영 순서의 마이그레이션 → authenticator 옛 설정(safeupdate)으로 건강한 게시 → 운영과 같은 「플랫폼 변경」
 *   (설정 'supautils, safeupdate' · 운영 새 본문 fixtures/supabase-platform-pgrst-watch-20261125.sql) → 게이트 닫힘(운영 11/25 상태).
 * 증명: 일치 → 다시 게시 · 게이트 열림 · 캐시 유효 · core/manual · 다른 열 · 실제 지문 불변 / 하나라도 다르면 멈춤(아무것도 안 바뀜) —
 *   authenticator 설정 다름 · pgrst 본문 다름 · 설명되지 않는 권한 확대(profiles 열 권한 · admission 표 권한) · 게시값 다름 · core 어긋남 /
 *   운영 상수 그대로면 fixture에서 멈춤 / 재적용 무변경 / 복원(docs/sql) → 옛 값 · 게이트 다시 닫힘 · 복원 재실행 무변경 · 다시 적용 가능.
 *   node supabase/tests/learning-contract-rebaseline-1125.mjs
 */
import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';
import { read, setup } from './perf-snapshot-fixture.mjs';

const FILE = '20261202010000_learning_contract_rebaseline_platform_1125.sql';
const raw = await read(`../migrations/${FILE}`);
const restore = await read('../../docs/sql/learning-contract-rebaseline-1125-rollback.sql');
const platformChange = await read('./fixtures/supabase-platform-pgrst-watch-20261125.sql');
const healthV2 = await read('../migrations/20261202020000_observe_health_pin_drift_components.sql'); // FP-DRIFT-1125 B — 실제 지문 본문 위 구성요소
const OUT_OF_FIXTURE = new Set(['42P01', '42883', '42704', '3F000']);
// 운영 상수(이 파일이 박은 옛 게시값 · 새 지문) — fixture에서는 같은 순간의 지역값으로 바꾼다.
const PROD = { oldProfile: '1f2a7625c0047c7a3f941244b11d48be', oldAdmission: 'da8763000d23d584b2dc993555b5367d',
  newProfile: 'ae62f2e402854a3b6e5847cfa9fa81d6', newAdmission: 'acb62aeff2cca7b9b0d090cd8fcde6e3' };
let checks = 0;
const check = async (name, fn) => { await fn(); checks++; console.log(`PASS ${name}`); };

const h = await setup();
const { db, one } = h;
try {
  // 운영 순서대로: view(165910 · 170000 — setup 사슬 밖) + 191500 뒤 · 이 파일 전 마이그레이션(anki-v2는 운영처럼 그 자리에서). fixture 밖은 건너뛴다.
  const chain = ['20261016165910_public_profiles_view.sql', '20261016170000_public_profiles_view_select_only.sql',
    ...(await readdir(new URL('../migrations/', import.meta.url))).filter(f => f.slice(0, 14) > '20261016191500' && f < FILE && f.endsWith('.sql')).sort()];
  let ankiV2 = false;
  for (const f of chain) {
    if (!ankiV2 && f >= '20261030050000') { await db.exec(h.localize(await read('../../docs/sql/fsrs-anki-v2-policy.sql'))); ankiV2 = true; }
    try { await db.exec(h.localize(await read(`../migrations/${f}`))); }
    catch (e) { await db.exec('ROLLBACK').catch(() => {}); assert.ok(OUT_OF_FIXTURE.has(e.code), `${f}: ${e.message}`); }
  }
  assert.ok(chain.includes('20261124020000_library_hide_conversations_chain.sql'), 'chain reaches the production order');
  assert.notEqual((await one("SELECT to_regprocedure('public.observe_daily_health(timestamptz,boolean)') f")).f, null, 'observe chain applied');

  const state = () => one(`SELECT (SELECT contract_hash FROM fsrs_private.settings) core, (SELECT contract_hash FROM fsrs_private.manual_save_settings) manual,
    (SELECT contract_hash FROM fsrs_private.admission_settings) admission, (SELECT profile_contract_hash FROM fsrs_private.activity_settings) profile,
    fsrs_private.admission_contract_hash_live() live_admission, fsrs_private.activity_profile_hash_live() live_profile,
    (SELECT contract_hash FROM fsrs_private.settings)=fsrs_private.contract_hash() core_ok,
    (SELECT contract_hash FROM fsrs_private.manual_save_settings)=fsrs_private.manual_contract_hash() manual_ok,
    (SELECT contract_hash FROM fsrs_private.admission_settings)=fsrs_private.admission_contract_hash() admission_ok,
    (SELECT profile_contract_hash FROM fsrs_private.activity_settings)=fsrs_private.activity_profile_hash() activity_ok,
    (SELECT row_to_json(c)::jsonb - 'refreshed_at' FROM fsrs_private.contract_cache c) cache,
    (SELECT c.fingerprint = fsrs_private.contract_platform_fingerprint() FROM fsrs_private.contract_cache c) cache_current,
    (SELECT to_jsonb(a) - 'contract_hash' FROM fsrs_private.admission_settings a) admission_row,
    (SELECT to_jsonb(t) - 'profile_contract_hash' FROM fsrs_private.activity_settings t) activity_row`);
  const backup = async () => (await db.query(`SELECT pin, previous, repinned, backed_up_at FROM backup_private.learning_contract_pins_20261125 ORDER BY pin`)).rows;
  const gateRaises = async () => assert.rejects(db.query('SELECT fsrs_private.require_admission_integrity()'), /learning_admission_unavailable/);
  const gateOpen = async () => { await db.query('SELECT fsrs_private.require_admission_integrity()'); };
  const tx = async sql => { await db.exec('BEGIN'); try { await db.exec(sql); await db.exec('COMMIT'); } catch (e) { await db.exec('ROLLBACK').catch(() => {}); throw e; } };
  const refreshCache = () => tx('SELECT fsrs_private.contract_cache_invalidate_now();');
  const health = async (at, record = true) => (await db.query('SELECT public.observe_daily_health($1::timestamptz, $2) r', [at, record])).rows[0].r;
  const pinDrift = r => r.anomalies.filter(a => a.startsWith('contract_pin_drift:')).sort();
  await tx(healthV2); // B는 계약을 건드리지 않는다(자체 사후 검사가 지문 넷 불변 확인) — 플랫폼 변경 전에 두어 전날 줄을 남긴다
  /** 이 파일의 운영 상수 넷을 지역값으로(옛 게시값 = 플랫폼 변경 전 게시, 새 지문 = 지금 실제 지문). */
  const localize = (sql, v) => {
    let out = sql;
    for (const [k, prod] of Object.entries(PROD)) { assert.ok(out.includes(prod), `${k} constant present`); out = out.replaceAll(prod, v[k]); }
    return out;
  };

  // ── 운영 11/24까지의 모양: authenticator 옛 설정 + 건강한 게시(관측 fixture에는 역할 설정이 없다 — 운영 실측 배열을 같은 순서로).
  await db.exec("ALTER ROLE authenticator SET session_preload_libraries = safeupdate; ALTER ROLE authenticator SET statement_timeout = '8s'; ALTER ROLE authenticator SET lock_timeout = '8s';");
  await tx(`UPDATE fsrs_private.activity_settings SET profile_contract_hash = fsrs_private.activity_profile_hash_live();
    UPDATE fsrs_private.admission_settings SET contract_hash = fsrs_private.admission_contract_hash_live();`);
  await refreshCache();
  const healthy = await state();
  assert.ok(healthy.core_ok && healthy.manual_ok && healthy.admission_ok && healthy.activity_ok && healthy.cache.valid, 'healthy before the platform change');
  await gateOpen();
  await check('B 점검(실제 지문 본문) — 구성요소 넷 모두 계산 · 게시값 = 지문이라 contract_pin_drift 없음(11/25 03:30 KST 줄)', async () => {
    const r = await health('2026-11-24T18:30:00Z');
    assert.deepEqual(r.fingerprint_components.unavailable, []);
    for (const k of ['core', 'manual', 'admission', 'activity']) assert.ok(Object.keys(r.fingerprint_components[k]).length > 3, k);
    assert.ok('role_closure.role:authenticator' in r.fingerprint_components.activity);
    assert.ok('platform_catalog.function:extensions.pgrst_ddl_watch()' in r.fingerprint_components.admission);
    assert.deepEqual(pinDrift(r), []);
  });
  await check('관측 fixture 위 연습: 이미 맞는 상태에서는 아무것도 바꾸지 않는다(운영 상수 그대로여도 — no-op 갈래)', async () => {
    await tx(raw);
    assert.deepEqual(await state(), healthy);
    assert.equal((await one("SELECT to_regclass('backup_private.learning_contract_pins_20261125') t")).t, null);
  });

  // ── 운영 11/25 00:15 KST의 플랫폼 변경(supabase_admin): 설정 제자리 교체 · pgrst 두 본문.
  await db.exec('ALTER ROLE authenticator SET session_preload_libraries = supautils, safeupdate');
  await db.exec(platformChange);
  const drift = await state();
  const v = { oldProfile: healthy.profile, oldAdmission: healthy.admission, newProfile: drift.live_profile, newAdmission: drift.live_admission };
  await check('플랫폼 변경 재현 — admission · activity 게시 ≠ 지문, core · manual 그대로, 게이트 닫힘(운영 11/25 상태)', async () => {
    assert.deepEqual((await one("SELECT rolconfig FROM pg_roles WHERE rolname='authenticator'")).rolconfig,
      ['session_preload_libraries=supautils, safeupdate', 'statement_timeout=8s', 'lock_timeout=8s']);
    assert.equal(drift.core_ok, true); assert.equal(drift.manual_ok, true);
    assert.equal(drift.admission_ok, false); assert.equal(drift.activity_ok, false);
    assert.notEqual(v.newProfile, v.oldProfile); assert.notEqual(v.newAdmission, v.oldAdmission);
    assert.equal(await h.fnmd5('extensions.pgrst_ddl_watch()'), '13ad6c2de901981ef320c4c3fd688d80');
    assert.equal(await h.fnmd5('extensions.pgrst_drop_watch()'), 'af2fdf1fa2d2d85d3e56f51dfa61dbe4');
    await gateRaises();
  });
  await check('B 점검 — 다음 날 줄이 게이트 닫힘(contract_pin_drift)과 바뀐 칸(authenticator · pgrst 두 함수)을 바로 말한다', async () => {
    const r = await health('2026-11-25T18:30:00Z');
    assert.deepEqual(pinDrift(r), ['contract_pin_drift:activity', 'contract_pin_drift:admission']);
    assert.deepEqual(r.fingerprint_components_changed, [
      'activity.role_closure.role:authenticator',
      'admission.platform_catalog.function:extensions.pgrst_ddl_watch()',
      'admission.platform_catalog.function:extensions.pgrst_drop_watch()',
      'admission.profile_catalog',
      'platform.role:authenticator',
      'platform.role_setting:*:authenticator']);
    const again = await health('2026-11-26T18:30:00Z');                 // 이튿날도 닫혀 있으면 또 운다(전날 대비 변화는 없음)
    assert.deepEqual(pinDrift(again), ['contract_pin_drift:activity', 'contract_pin_drift:admission']);
    assert.deepEqual(again.fingerprint_components_changed, []);
  });
  const migration = localize(raw, v);

  /** 한 트랜잭션에서 catalog를 바꾸고(선택) 지역화한 마이그레이션을 실행 — 거부되어야 하고, 되돌린 뒤 상태가 그대로여야 한다. */
  const refuses = async (name, re, { mutate = '', relocalize = false, sql } = {}) => check(`거부 — ${name}`, async () => {
    await db.exec('BEGIN');
    try {
      if (mutate) await db.exec(mutate);
      let body = sql ?? migration;
      if (relocalize) { const s = await state(); body = localize(raw, { ...v, newProfile: s.live_profile, newAdmission: s.live_admission }); }
      await assert.rejects(db.exec(body), e => { assert.match(e.message, re); return true; });
    } finally { await db.exec('ROLLBACK').catch(() => {}); }
    assert.deepEqual(await state(), drift, 'state untouched after the refusal');
    assert.equal((await one("SELECT to_regclass('backup_private.learning_contract_pins_20261125') t")).t, null);
  });
  await refuses('운영 상수 그대로(fixture 지문과 다름) — 게시값 단계에서 멈춤', /pins are not the reviewed previous values/, { sql: raw });
  await refuses('authenticator 설정이 운영 값과 다름(lock_timeout 9s)', /authenticator settings are not the reviewed platform value/,
    { mutate: "ALTER ROLE authenticator SET lock_timeout = '9s';", relocalize: true });
  await refuses('pgrst 본문이 검토한 새 본문과 다름', /extensions\.pgrst_drop_watch is not the reviewed platform function/,
    { mutate: platformChange.replace('-- no pg_temp objects', '-- no pg_temp objects (x)'), relocalize: true });
  await refuses('pgrst ACL이 넓어짐(anon 실행)', /extensions\.pgrst_ddl_watch is not the reviewed platform function/,
    { mutate: 'GRANT EXECUTE ON FUNCTION extensions.pgrst_ddl_watch() TO anon;', relocalize: true });
  await refuses('설명되지 않는 권한 확대 — profiles 열 권한(authenticated UPDATE avatar_url)', /unexplained drift/,
    { mutate: 'GRANT UPDATE (avatar_url) ON public.profiles TO authenticated;', relocalize: true });
  await refuses('설명되지 않는 권한 확대 — 플랫폼 스키마 권한(authenticated CREATE ON SCHEMA extensions)', /unexplained drift/,
    { mutate: 'GRANT CREATE ON SCHEMA extensions TO authenticated;', relocalize: true });
  await refuses('게시값이 옛 값이 아님', /pins are not the reviewed previous values/,
    { mutate: "UPDATE fsrs_private.activity_settings SET profile_contract_hash = md5('other');" });
  await refuses('core 어긋남', /core\/manual contracts drifted/, { mutate: "UPDATE fsrs_private.settings SET contract_hash = md5('other');" });
  await refuses('검토한 게이트 본문이 바뀜', /a reviewed function body changed/,
    { mutate: `DO $x$ DECLARE src text; BEGIN SELECT prosrc INTO src FROM pg_proc WHERE oid='fsrs_private.require_admission_integrity()'::regprocedure;
      EXECUTE format('CREATE OR REPLACE FUNCTION fsrs_private.require_admission_integrity() RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO '''' AS %L', src || ' '); END $x$;` });

  let applied;
  await check('일치 → 다시 게시 · 게이트 열림 · update_streak drift 판정 통과 · 캐시 유효 · core/manual · 다른 열 · 실제 지문 불변 · 백업 두 줄', async () => {
    await tx(migration);
    applied = await state();
    assert.equal(applied.profile, v.newProfile); assert.equal(applied.admission, v.newAdmission);
    assert.ok(applied.core_ok && applied.manual_ok && applied.admission_ok && applied.activity_ok);
    assert.equal(applied.core, drift.core); assert.equal(applied.manual, drift.manual);
    assert.deepEqual(applied.admission_row, drift.admission_row); assert.deepEqual(applied.activity_row, drift.activity_row);
    assert.equal(applied.live_profile, drift.live_profile); assert.equal(applied.live_admission, drift.live_admission);
    assert.equal(applied.cache.valid, true); assert.equal(applied.cache_current, true);
    assert.equal(applied.cache.profile, v.newProfile); assert.equal(applied.cache.admission, v.newAdmission);
    await gateOpen();
    assert.equal((await one(`SELECT t.enabled AND t.profile_contract_hash = fsrs_private.activity_profile_hash() ok FROM fsrs_private.activity_settings t`)).ok, true);
    assert.deepEqual((await backup()).map(({ backed_up_at, ...r }) => r), [
      { pin: 'admission', previous: v.oldAdmission, repinned: v.newAdmission }, { pin: 'profile', previous: v.oldProfile, repinned: v.newProfile }]);
    assert.deepEqual(pinDrift(await health('2026-11-27T18:30:00Z', false)), [], 'B health check is quiet once re-pinned');
    for (const role of ['anon', 'authenticated', 'service_role']) {
      assert.equal((await one(`SELECT has_table_privilege('${role}', 'backup_private.learning_contract_pins_20261125', 'SELECT') p`)).p, false, role);
    }
  });
  await check('재적용 무변경 — 게시 · 캐시 · 백업 그대로', async () => {
    const before = await backup();
    await tx(migration);
    assert.deepEqual(await state(), applied);
    assert.deepEqual(await backup(), before);
  });
  await check('복원(docs/sql) → 옛 게시값 · 게이트 다시 닫힘 · core/manual · 다른 열 그대로 · 캐시 유효', async () => {
    await tx(restore);
    const r = await state();
    assert.equal(r.profile, v.oldProfile); assert.equal(r.admission, v.oldAdmission);
    assert.equal(r.admission_ok, false); assert.equal(r.activity_ok, false);
    assert.equal(r.core, drift.core); assert.equal(r.manual, drift.manual);
    assert.deepEqual(r.admission_row, drift.admission_row); assert.deepEqual(r.activity_row, drift.activity_row);
    assert.equal(r.cache.valid, true); assert.equal(r.cache_current, true);
    await gateRaises();
    await tx(restore);
    assert.deepEqual(await state(), r, 'restore re-run is a no-op');
  });
  await check('복원 뒤 다시 적용 가능(같은 결과)', async () => {
    await tx(migration);
    assert.deepEqual(await state(), applied);
    await gateOpen();
  });
  await check('복원 SQL — 누가 다른 값으로 다시 게시했으면 멈춘다', async () => {
    await db.exec('BEGIN');
    try {
      await db.exec("UPDATE fsrs_private.activity_settings SET profile_contract_hash = md5('other');");
      await assert.rejects(db.exec(restore), /neither the re-pinned nor the previous values/);
    } finally { await db.exec('ROLLBACK').catch(() => {}); }
    assert.deepEqual(await state(), applied);
  });
  console.log(`learning-contract-rebaseline-1125: ${checks} checks passed`);
} catch (error) {
  console.error('FAIL', error.code ?? '', error.message);
  process.exitCode = 1;
} finally {
  await db.close();
}
