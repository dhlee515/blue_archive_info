// 커스텀 애플리케이션 에러 — repository 계층은 모든 실패를 AppError 로 던집니다.

/** 애플리케이션 에러 코드 */
export type AppErrorCode =
  | 'API_ERROR'      // Supabase / 외부 API 호출 실패
  | 'NOT_FOUND'      // 대상 리소스 없음
  | 'VALIDATION'     // 입력값 검증 실패 (메시지를 그대로 사용자에게 보여도 됨)
  | 'UNAUTHORIZED'   // 로그인 필요
  | 'CONFLICT'       // 다른 사용자가 먼저 수정함 (낙관적 잠금 실패)
  | 'UNKNOWN';

/** 커스텀 애플리케이션 에러 클래스 */
export class AppError extends Error {
  readonly code: AppErrorCode;
  /** 원본 에러 (Supabase PostgrestError / AuthError / REST 응답 등) — 디버깅용 */
  readonly cause?: unknown;

  constructor(message: string, code: AppErrorCode = 'UNKNOWN', cause?: unknown) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.cause = cause;
  }
}

/**
 * 사용자에게 보여 줄 오류 문구 — AppError 면 repository 가 만든 한국어 메시지,
 * 그 밖의 오류(브라우저 저장소 · 네트워크 원문 등 영어일 수 있음)는 fallback. 원본은 호출한 쪽이 console 에 남긴다.
 */
export function errorMessage(error: unknown, fallback: string): string {
  return error instanceof AppError ? error.message : fallback;
}

/**
 * "없음"(NOT_FOUND)만 null 로 바꾼다 — 화면이 "찾을 수 없음" 을 따로 보여 줄 때.
 * 다른 오류(네트워크 · 서버)는 그대로 던져 불러오기 실패로 보이게 한다 (예전에는 `.catch(() => null)` 로 모두 "없음" 이 됐다).
 */
export async function nullIfNotFound<T>(promise: Promise<T>): Promise<T | null> {
  try {
    return await promise;
  } catch (e) {
    if (e instanceof AppError && e.code === 'NOT_FOUND') return null;
    throw e;
  }
}
