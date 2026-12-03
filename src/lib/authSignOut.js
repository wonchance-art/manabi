// 로그아웃 — 서버에서 세션을 끊지 못해도 이 기기 세션은 지운다(SIGNOUT-LOCAL-001, 2026-12-03 KST).
// supabase-js signOut()(기본 global)은 서버 요청이 실패하면(오프라인 · 5xx · 404/401/403 밖의 오류) 저장된 세션을 그대로 두고
// { error }만 돌려준다(2.100 · 2.119 같음). 예전 AuthContext는 그 오류를 보지 않고 화면 상태만 비워 「화면은 로그아웃인데 세션은 남는」
// 상태가 됐다 — 새로 고치면 다시 로그인돼 있었다. 오류면 scope: 'local'로 다시 부른다: local은 요청을 보내기 전에 이 기기 세션을 먼저
// 지운다(SIGNED_OUT 알림 포함). 서버의 갱신 토큰은 그 요청이 닿을 때만 끊긴다 — 오프라인이면 다른 기기 세션은 그대로다(전역 로그아웃이 아니다).
export async function signOutWithLocalFallback(auth) {
  const { error } = (await auth.signOut()) || {};
  if (!error) return { error: null, fellBack: false };
  await auth.signOut({ scope: 'local' });
  return { error, fellBack: true };
}
