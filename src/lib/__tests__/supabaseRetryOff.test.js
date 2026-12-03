import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import { sliceBetween } from './helpers/sliceBetween';

// SEC-DEPS-1203(2026-12-03 KST) — supabase-js 2.119의 PostgREST는 GET이 네트워크 실패 · 503 · 520이면 1 · 2 · 4초 뒤 3번 더 묻는다(기본 켜짐).
// 끊긴 채 연 뷰어 · 서재가 요청마다 7초 넘게 기다린 뒤에야 기기 사본으로 넘어가 account-boundary e2e ⑥이 실패했다 — 2.100까지처럼 끈다.
const ROOT = path.resolve(__dirname, '../../..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');

describe('PostgREST 자동 재시도 끔', () => {
  afterEach(() => vi.useRealTimers());

  it('브라우저 클라이언트 · 서버 공용 클라이언트 둘 다 db.retry: false', () => {
    expect(read('src/lib/supabaseClient.js')).toMatch(/createBrowserClient\(SUPABASE_URL, SUPABASE_KEY, \{ db: \{ retry: false \} \}\)/);
    const server = read('src/lib/supabaseServer.js');
    expect(sliceBetween(server, 'export async function createSupabaseServerClient()', 'cookies: {')).toContain('db: { retry: false },');
    expect(sliceBetween(server, 'export function createSupabasePublicClient()', '\n}')).toContain('db: { retry: false }');
  });

  const failingFetch = () => vi.fn(async () => { throw new TypeError('Failed to fetch'); });

  it('끈 클라이언트는 끊기면 한 번 묻고 바로 오류를 돌려준다', async () => {
    const fetch = failingFetch();
    const client = createClient('https://x.supabase.co', 'anon', { db: { retry: false }, global: { fetch }, auth: { persistSession: false } });
    const { error } = await client.from('reading_materials').select('id');
    expect(error).toBeTruthy();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('(근거) 기본값은 같은 실패를 세 번 더 묻는다 — 설치된 판이 이 동작을 바꾸면 여기서 드러난다', async () => {
    vi.useFakeTimers();
    const fetch = failingFetch();
    const client = createClient('https://x.supabase.co', 'anon', { global: { fetch }, auth: { persistSession: false } });
    const pending = client.from('reading_materials').select('id');
    const settled = pending.then((r) => r);
    await vi.advanceTimersByTimeAsync(1000 + 2000 + 4000 + 100);
    const { error } = await settled;
    expect(error).toBeTruthy();
    expect(fetch).toHaveBeenCalledTimes(4);
  });
});
