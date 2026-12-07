// 조회 결과 확인 — 오류와 "없음" 을 나눈다 (쓰기 쪽은 writeChecks.ts).
// 화면은 NOT_FOUND 면 "찾을 수 없음", 그 밖의 오류면 "불러오지 못했습니다 + 다시 시도" 를 보여 준다
// (예전에는 `.single()` 의 오류를 모두 NOT_FOUND 로 던져 네트워크 오류도 "찾을 수 없음" 이 됐다).

import type { PostgrestError } from '@supabase/supabase-js';
import { AppError } from '@/utils/AppError';

/** 22P02 invalid_text_representation — id 가 컬럼 형식(uuid)이 아님. 주소를 잘못 친 경우라 "없음" 과 같다 */
const MALFORMED_KEY = '22P02';

/**
 * id 로 한 행을 조회한 결과(`.maybeSingle()`)에서 행을 꺼낸다.
 * - 행 없음 (RLS 로 안 보이는 행 포함) · id 형식이 다름 → NOT_FOUND
 * - 그 밖의 오류 (네트워크 · 서버) → API_ERROR
 *
 * 행 타입은 Record<string, unknown> — 클라이언트에 DB 스키마 타입이 없어 열 이름 · 타입을 검사할 수 없다
 * (PLAN_refactoring_2026-12 §7 "DB 스키마 타입" 이 생기면 여기서 테이블별 행 타입을 받게 바꾼다).
 */
export function requireRow(
  result: { data: unknown; error: Pick<PostgrestError, 'code'> | null },
  messages: { fail: string; notFound: string },
): Record<string, unknown> {
  const { data, error } = result;
  if (error && error.code !== MALFORMED_KEY) throw new AppError(messages.fail, 'API_ERROR', error);
  if (!data) throw new AppError(messages.notFound, 'NOT_FOUND', error ?? undefined);
  return data as Record<string, unknown>;
}
