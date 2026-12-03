// Supabase browser client implementation.
// Keep this module behind src/lib/supabase.js so the SDK is not part of the
// synchronous app shell. The first auth/data/realtime operation loads it once.
import { createBrowserClient } from '@supabase/ssr';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
  throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY environment variables. Copy .env.example to .env.local and fill in the values.');
}

// db.retry: false — supabase-js 2.119의 PostgREST 자동 재시도(GET이 네트워크 실패 · 503 · 520이면 1 · 2 · 4초 뒤 3번 더)를 끈다(SEC-DEPS-1203).
// 켜 두면 끊긴 채 연 뷰어 · 서재가 요청마다 7초 넘게 기다린 뒤에야 기기 사본으로 넘어간다(account-boundary e2e ⑥ 실측). 2.100까지의 동작 그대로.
export const supabase = createBrowserClient(SUPABASE_URL, SUPABASE_KEY, { db: { retry: false } });
