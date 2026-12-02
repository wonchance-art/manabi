/** Local, disposable PGlite only — never connects to Supabase (FP-DRIFT-1125 B · 2026-12-02 KST).
 * 20261202020000_observe_health_pin_drift_components: 일일 점검 version 2 — 게시값 ≠ 게이트 지문이면 어긋나 있는 동안 매일 contract_pin_drift:<k>,
 * 지문 구성요소별 md5와 전날 대비 바뀐 칸 목록. 나머지 항목 · 이상 기준은 20261108050000 그대로(supabase/tests/observe-daily-health.mjs).
 * 실제 지문 본문 위의 구성요소(역할 · pgrst 함수 칸 이름)는 supabase/tests/learning-contract-rebaseline-1125.mjs가 관측 fixture로 본다.
 *   node supabase/tests/observe-health-pin-drift.mjs
 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const read = (p) => readFile(new URL(p, import.meta.url), 'utf8');
const errorEvents = await read('../migrations/20261106180000_error_events.sql');
const base = await read('../migrations/20261108050000_observe_daily_health.sql');
const migration = await read('../migrations/20261202020000_observe_health_pin_drift_components.sql');
const rollback = await read('../../docs/sql/observe-daily-health-20261202-rollback.sql');
let checks = 0;
const check = async (name, fn) => { await fn(); checks++; console.log(`PASS ${name}`); };
const DAY1 = '2026-11-24T18:30:00Z', DAY2 = '2026-11-25T18:30:00Z', DAY3 = '2026-11-26T18:30:00Z'; // 03:30 KST 11/25 · 11/26 · 11/27

async function fresh({ contracts = true } = {}) {
  const db = new PGlite();
  await db.exec(`create role anon nologin; create role authenticated nologin; create role service_role nologin;
    create schema fsrs_private;
    create function fsrs_private.contract_hash_live() returns text language sql as $$ select 'fp-core' $$;
    create function fsrs_private.manual_contract_hash_live() returns text language sql as $$ select 'fp-manual' $$;
    create function fsrs_private.admission_contract_hash_live() returns text language sql as $$ select 'fp-admission' $$;
    create function fsrs_private.activity_profile_hash_live() returns text language sql as $$ select 'fp-activity' $$;`);
  if (contracts) await db.exec(`
    create table fsrs_private.settings (contract_hash text); insert into fsrs_private.settings values ('fp-core');
    create table fsrs_private.manual_save_settings (contract_hash text); insert into fsrs_private.manual_save_settings values ('fp-manual');
    create table fsrs_private.admission_settings (contract_hash text); insert into fsrs_private.admission_settings values ('fp-admission');
    create table fsrs_private.activity_settings (profile_contract_hash text); insert into fsrs_private.activity_settings values ('fp-activity');
    create function fsrs_private.contract_hash() returns text language sql as $$ select fsrs_private.contract_hash_live() $$;
    create function fsrs_private.manual_contract_hash() returns text language sql as $$ select fsrs_private.manual_contract_hash_live() $$;
    create function fsrs_private.admission_contract_hash() returns text language sql as $$ select fsrs_private.admission_contract_hash_live() $$;
    create function fsrs_private.activity_profile_hash() returns text language sql as $$ select fsrs_private.activity_profile_hash_live() $$;`);
  await db.exec(errorEvents);
  await db.exec(base);
  await db.exec(migration);
  return db;
}
const health = async (db, record = false, now = DAY1) => (await db.query('select public.observe_daily_health($1::timestamptz, $2) r', [now, record])).rows[0].r;
const pinAnomalies = (r) => r.anomalies.filter((a) => a.startsWith('contract_pin_drift:'));

{
  const db = await fresh();
  await check('맞는 날 — version 2 · contract_pins 넷 ok · 이상 없음 · 지문 넷은 그대로', async () => {
    const r = await health(db);
    assert.equal(r.version, 2);
    assert.deepEqual(pinAnomalies(r), []);
    assert.deepEqual(r.contract_pins, {
      core: { pinned: 'fp-core', gate: 'fp-core', ok: true }, manual: { pinned: 'fp-manual', gate: 'fp-manual', ok: true },
      admission: { pinned: 'fp-admission', gate: 'fp-admission', ok: true }, activity: { pinned: 'fp-activity', gate: 'fp-activity', ok: true } });
    assert.deepEqual(r.fingerprints, { core: 'fp-core', manual: 'fp-manual', admission: 'fp-admission', activity: 'fp-activity' });
    // 지역 대역 지문 함수(한 줄 SELECT)는 바꿀 마지막 줄이 없다 — 넷 다 unavailable, 전역 카탈로그 칸은 있다
    assert.deepEqual(r.fingerprint_components.unavailable, ['core', 'manual', 'admission', 'activity']);
    assert.match(r.fingerprint_components.platform['role:anon'], /^[0-9a-f]{32}$/);
    assert.match(r.fingerprint_components.platform.server_version, /^[0-9a-f]{32}$/);
    assert.deepEqual(r.fingerprint_components_changed, []);
  });
  await check('게시값 ≠ 게이트 — 어긋나 있는 동안 매일 contract_pin_drift(전날 지문 비교는 조용해도), 날마다 경보 한 줄', async () => {
    await health(db, true, DAY1);                                        // 11/25 KST 줄(맞음)
    // 플랫폼이 지문 범위를 바꿨다 — 지문은 바뀌고 게시값은 옛 값 그대로(운영 11/25)
    await db.exec(`create or replace function fsrs_private.admission_contract_hash_live() returns text language sql as $$ select 'fp-admission-NEW' $$;
      create or replace function fsrs_private.activity_profile_hash_live() returns text language sql as $$ select 'fp-activity-NEW' $$;`);
    const d2 = await health(db, true, DAY2);
    assert.deepEqual(pinAnomalies(d2).sort(), ['contract_pin_drift:activity', 'contract_pin_drift:admission']);
    assert.ok(d2.anomalies.includes('fingerprint_changed:admission'));
    assert.deepEqual(d2.contract_pins.admission, { pinned: 'fp-admission', gate: 'fp-admission-NEW', ok: false });
    assert.equal(d2.alerted, true);
    const d3 = await health(db, true, DAY3);                             // 이튿날: 지문은 전날과 같아 fingerprint_changed는 조용
    assert.ok(!d3.anomalies.some((a) => a.startsWith('fingerprint_changed:')), JSON.stringify(d3.anomalies));
    assert.deepEqual(pinAnomalies(d3).sort(), ['contract_pin_drift:activity', 'contract_pin_drift:admission']);
    assert.equal(d3.alerted, true);
    // 두 날 모두 경보 줄에 contract_pin_drift가 실린다(11/25 첫날만 울리고 끝나지 않는다)
    const alerts = (await db.query("select message from observe.error_events where kind = 'health.alert' order by id")).rows.map((x) => x.message);
    assert.equal(alerts.filter((m) => /contract_pin_drift:admission/.test(m)).length, 2, JSON.stringify(alerts));
    // 다시 게시하면(재기준) 조용해진다
    await db.exec("update fsrs_private.admission_settings set contract_hash = 'fp-admission-NEW'; update fsrs_private.activity_settings set profile_contract_hash = 'fp-activity-NEW';");
    assert.deepEqual(pinAnomalies(await health(db, false, DAY3)), []);
  });
  await check('구성요소 — 전날 줄과 다른 칸만 fingerprint_components_changed(역할 설정 · 역할 행)', async () => {
    await db.exec("alter role anon set statement_timeout = '5s'");
    const r = await health(db, false, '2026-11-27T18:30:00Z');
    assert.deepEqual(r.fingerprint_components_changed, ['platform.role:anon', 'platform.role_setting:*:anon']);
    assert.ok(!r.anomalies.some((a) => a.startsWith('fingerprint_')), 'components never add anomalies by themselves');
  });
  await check('권한 — anon · authenticated는 두 함수 막힘, service_role은 점검만(구성요소 함수 직접 실행 불가)', async () => {
    for (const role of ['anon', 'authenticated']) {
      await db.exec(`set role ${role}`);
      await assert.rejects(db.query('select public.observe_daily_health()'), /permission denied/);
      await assert.rejects(db.query('select observe.contract_fingerprint_components()'), /permission denied/);
      await db.exec('reset role');
    }
    await db.exec('set role service_role');
    assert.equal((await db.query('select public.observe_daily_health() r')).rows[0].r.version, 2);
    await assert.rejects(db.query('select observe.contract_fingerprint_components()'), /permission denied/);
    await db.exec('reset role');
  });
  await check('재적용 — 멱등 · 복원 — version 1 본문(md5 f33d6477…) · 구성요소 함수 없음 · 기록 줄 그대로', async () => {
    const rows = (await db.query('select count(*)::int n from observe.health_checks')).rows[0].n;
    await db.exec(migration);
    await db.exec(rollback);
    assert.equal((await db.query("select md5(prosrc) m from pg_proc where oid='public.observe_daily_health(timestamptz,boolean)'::regprocedure")).rows[0].m, 'f33d6477672bf39ca58ab4d50871c86c');
    assert.equal((await db.query("select to_regprocedure('observe.contract_fingerprint_components()') f")).rows[0].f, null);
    assert.equal((await health(db)).version, 1);
    assert.equal((await db.query('select count(*)::int n from observe.health_checks')).rows[0].n, rows);
    await db.exec(migration);                                          // 복원 뒤 다시 적용 가능
    assert.equal((await health(db)).version, 2);
  });
  await check('검토하지 않은 본문 위에는 적용하지 않는다', async () => {
    await db.exec(rollback);
    await db.exec("create or replace function public.observe_daily_health(p_now timestamptz default now(), p_record boolean default false) returns jsonb language sql as $$ select '{}'::jsonb $$");
    await assert.rejects(db.exec(migration), /neither the 20261108050000 body nor this file/);
  });
  await db.close();
}
{
  const db = await fresh({ contracts: false });
  await check('게시 표 · 게이트 함수가 없는 DB — contract_pins 칸 null, 울리지 않는다', async () => {
    const r = await health(db);
    assert.deepEqual(r.contract_pins, { core: null, manual: null, admission: null, activity: null });
    assert.deepEqual(pinAnomalies(r), []);
  });
  await db.close();
}
{
  const d = new PGlite();
  await check('observe가 없는 환경 — 42P01(관측 뒤 마이그레이션 사슬이 건너뛴다)', async () => {
    await assert.rejects(d.exec(migration), (e) => e.code === '42P01');
  });
  await d.close();
}
console.log(`observe-health-pin-drift: ${checks} checks passed`);
