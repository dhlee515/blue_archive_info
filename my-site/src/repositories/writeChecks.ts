// 쓰기 결과 확인 — RLS 에 막힌 update 는 오류 없이 0 행으로 끝나 성공처럼 보인다 (CLAUDE.md Gotchas).
// 대상 행이 꼭 바뀌어야 하는 쓰기는 `.select('id')` 를 붙이고 여기서 확인한다.
//
// ⚠ `.select(...)` 를 붙이면 바뀐 뒤의 행이 그 사용자의 SELECT 정책도 통과해야 한다 (못 하면 Postgres 가 오류).
//   예: 소프트 삭제한 행을 SELECT 정책이 숨기는 사용자는 삭제 자체가 실패한다. 새 쓰기에 붙일 때는 정책부터 확인할 것
//   (2026-12-07 적용분은 PLAN_refactoring_2026-12 §7 6-4 에서 확인).

import type { PostgrestError } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { AppError } from '@/utils/AppError';

/** `.select(...)` 를 붙인 쓰기의 결과 — 바뀐 행이 없으면 NOT_FOUND (이미 없거나 권한이 없음) */
export function requireChanged(rows: readonly unknown[] | null, notFoundMessage: string): void {
  if (!rows || rows.length === 0) throw new AppError(notFoundMessage, 'NOT_FOUND');
}

export interface LockedUpdateOptions {
  table: string;
  id: string;
  patch: Record<string, unknown>;
  /** 편집 화면이 불러온 `updated_at` — 잠금 토큰 */
  loadedUpdatedAt: string;
  /** 돌려받을 열 (기본 전체) */
  columns?: string;
  messages: {
    /** 요청 자체가 실패 */
    fail: string;
    /** 그 사이 다른 곳에서 먼저 수정 */
    conflict: string;
    /** 행이 없음 · 삭제됨 · 권한 없음 */
    notFound: string;
  };
  /** update 오류를 바꿀 때 (예: 슬러그 중복 → CONFLICT). 없으면 messages.fail 의 API_ERROR */
  writeError?: (error: PostgrestError) => AppError;
}

/**
 * 낙관적 잠금 update — `updated_at` 이 불러온 값과 같을 때만 바꾸고, 바뀐 행을 돌려준다.
 * 0 행이면 다시 조회해 원인을 가른다 (RLS 는 거부된 행을 오류 없이 0 행으로 처리한다):
 * - 삭제되지 않은 행이 보임 → CONFLICT (다른 곳에서 먼저 수정 — 테이블 트리거가 update 마다 updated_at 을 바꾼다)
 * - 안 보임 → NOT_FOUND (삭제 · 권한 없음)
 * 읽을 수는 있지만 고칠 수 없는 사용자(예: 모임 장부의 editor)도 CONFLICT 가 된다.
 */
export async function updateWithLock({
  table,
  id,
  patch,
  loadedUpdatedAt,
  columns = '*',
  messages,
  writeError,
}: LockedUpdateOptions): Promise<Record<string, unknown>> {
  const { data, error } = await supabase
    .from(table)
    .update(patch)
    .eq('id', id)
    .eq('updated_at', loadedUpdatedAt)
    .select(columns);

  if (error) throw writeError ? writeError(error) : new AppError(messages.fail, 'API_ERROR', error);
  const row = (data as unknown as Record<string, unknown>[] | null)?.[0];
  if (row) return row;

  const { data: current, error: checkError } = await supabase
    .from(table)
    .select('id')
    .eq('id', id)
    .is('deleted_at', null)
    .maybeSingle();

  if (checkError) throw new AppError(messages.fail, 'API_ERROR', checkError);
  if (current) throw new AppError(messages.conflict, 'CONFLICT');
  throw new AppError(messages.notFound, 'NOT_FOUND');
}
