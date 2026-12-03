import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import { signOutWithLocalFallback } from '../authSignOut';
import { sliceBetween } from './helpers/sliceBetween';

// SIGNOUT-LOCAL-001(2026-12-03 KST) — 서버 로그아웃이 실패해도 이 기기 세션은 지운다. 실제 supabase-js(auth-js) 클라이언트로 확인한다.
const ROOT = path.resolve(__dirname, '../../..');
const URL = 'https://x.supabase.co';
const STORAGE_KEY = 'sb-x-auth-token';
const enc = (v) => Buffer.from(JSON.stringify(v)).toString('base64url');

function memoryStorage() {
  const map = new Map();
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => { map.set(k, v); }, removeItem: (k) => { map.delete(k); } };
}

function clientWithSession(fetch) {
  const storage = memoryStorage();
  const now = Math.floor(Date.now() / 1000);
  const user = { id: 'u1', aud: 'authenticated', role: 'authenticated', email: 'a@example.com', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() };
  const access_token = `${enc({ alg: 'HS256', typ: 'JWT' })}.${enc({ sub: 'u1', aud: 'authenticated', role: 'authenticated', exp: now + 3600, iat: now, session_id: 's1' })}.sig`;
  storage.setItem(STORAGE_KEY, JSON.stringify({ access_token, refresh_token: 'r1', token_type: 'bearer', expires_in: 3600, expires_at: now + 3600, user }));
  const client = createClient(URL, 'anon', { global: { fetch }, auth: { storage, storageKey: STORAGE_KEY, persistSession: true, autoRefreshToken: false, detectSessionInUrl: false } });
  return { client, storage };
}

const offline = () => vi.fn(async () => { throw new TypeError('Failed to fetch'); });
const ok = () => vi.fn(async () => new Response(null, { status: 204 }));
const logoutCalls = (fetch) => fetch.mock.calls.filter(([url]) => String(url).includes('/auth/v1/logout'));

describe('로그아웃 — 서버 오류여도 이 기기 세션은 지운다', () => {
  it('(근거) 설치된 supabase-js의 signOut()만으로는 서버 요청이 실패하면 세션이 남는다', async () => {
    const { client, storage } = clientWithSession(offline());
    const { error } = await client.auth.signOut();
    expect(error).toBeTruthy();
    expect(storage.map.has(STORAGE_KEY)).toBe(true);
  });

  it('① 서버 오류(오프라인)여도 로컬 세션이 지워지고 SIGNED_OUT이 온다', async () => {
    const fetch = offline();
    const { client, storage } = clientWithSession(fetch);
    const events = [];
    client.auth.onAuthStateChange((event) => { events.push(event); });
    const result = await signOutWithLocalFallback(client.auth);
    expect(result.fellBack).toBe(true);
    expect(result.error).toBeTruthy();
    expect(storage.map.has(STORAGE_KEY)).toBe(false);
    expect(events).toContain('SIGNED_OUT');
    expect((await client.auth.getSession()).data.session).toBeNull();
  });

  it('① 서버 5xx여도 로컬 세션이 지워진다', async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify({ message: 'boom' }), { status: 500, headers: { 'content-type': 'application/json' } }));
    const { client, storage } = clientWithSession(fetch);
    const result = await signOutWithLocalFallback(client.auth);
    expect(result.fellBack).toBe(true);
    expect(storage.map.has(STORAGE_KEY)).toBe(false);
  });

  it('② 정상 경로는 그대로 — 전역 로그아웃 한 번, local로 다시 부르지 않는다', async () => {
    const fetch = ok();
    const { client, storage } = clientWithSession(fetch);
    const spy = vi.spyOn(client.auth, 'signOut');
    const result = await signOutWithLocalFallback(client.auth);
    expect(result).toEqual({ error: null, fellBack: false });
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0]).toEqual([]);
    expect(logoutCalls(fetch)).toHaveLength(1);
    expect(String(logoutCalls(fetch)[0][0])).toContain('scope=global');
    expect(storage.map.has(STORAGE_KEY)).toBe(false);
  });

  it('AuthContext.signOut은 이 길로 지운 뒤 화면 상태를 비운다', () => {
    const src = fs.readFileSync(path.join(ROOT, 'src/lib/AuthContext.jsx'), 'utf8');
    const body = sliceBetween(src, 'async function signOut() {', 'setProfile(null);');
    expect(body).toContain('await signOutWithLocalFallback(supabase.auth);');
    expect(body).not.toMatch(/await supabase\.auth\.signOut\(\)/);
    expect(body.indexOf('signOutWithLocalFallback')).toBeLessThan(body.indexOf('adoptUser(null)'));
  });
});
