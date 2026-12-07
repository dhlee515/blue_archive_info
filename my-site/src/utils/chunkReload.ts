// 지연 로딩 청크를 못 받았을 때 (주로 새 배포 직후의 옛 탭).
//
// 새 버전이 배포되면 옛 청크 파일(해시 이름)이 사라진다. 옛 버전을 열어 둔 탭이 지연 로딩 페이지로 이동하면
// 그 파일 요청이 vercel.json 재작성(`/(.*)` → index.html)으로 HTML 을 받아 동적 import 가 실패한다.
// 새로고침하면 새 index.html 과 새 청크를 받으므로 한 번 자동으로 새로고침한다.

const RELOAD_KEY = 'app.chunkReloadAt';
/** 이 시간 안에 또 실패하면 배포가 아니라 다른 문제(네트워크 등)로 보고 자동 새로고침하지 않는다 */
const RELOAD_GUARD_MS = 10_000;

/** 브라우저별 동적 import 실패 메시지 (Chrome · Firefox · Safari) + Vite CSS preload 실패 */
const CHUNK_ERROR_PATTERN =
  /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS/i;

export function isChunkLoadError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : typeof error === 'string' ? error : '';
  return CHUNK_ERROR_PATTERN.test(message);
}

/**
 * 한 번만 새로고침한다. 새로고침했으면 true.
 * 오프라인이거나, 방금(10초 안) 이미 새로고침했거나, sessionStorage 를 못 쓰면 false — 무한 새로고침 방지.
 */
export function reloadOnceForNewVersion(): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY) ?? 0);
    if (Date.now() - last < RELOAD_GUARD_MS) return false;
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch {
    return false;
  }
  window.location.reload();
  return true;
}
