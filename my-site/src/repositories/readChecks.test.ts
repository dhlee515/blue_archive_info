import { describe, expect, it } from 'vitest';
import { AppError } from '@/utils/AppError';
import { requireRow } from './readChecks';

const messages = { fail: '불러오지 못했습니다.', notFound: '찾을 수 없습니다.' };

function codeOf(fn: () => unknown): string | undefined {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(AppError);
    return (e as AppError).code;
  }
  return undefined;
}

describe('requireRow', () => {
  it('행이 있으면 그 행', () => {
    expect(requireRow({ data: { id: 'a' }, error: null }, messages)).toEqual({ id: 'a' });
  });

  it('행 없음 (RLS 로 안 보이는 행 포함) → NOT_FOUND', () => {
    expect(codeOf(() => requireRow({ data: null, error: null }, messages))).toBe('NOT_FOUND');
  });

  it('id 가 uuid 모양이 아님 (22P02 — 주소를 잘못 친 경우) → NOT_FOUND', () => {
    expect(codeOf(() => requireRow({ data: null, error: { code: '22P02' } }, messages))).toBe('NOT_FOUND');
  });

  it('그 밖의 오류 (네트워크 · 서버) → API_ERROR — "찾을 수 없음" 으로 보이지 않게', () => {
    expect(codeOf(() => requireRow({ data: null, error: { code: 'PGRST301' } }, messages))).toBe('API_ERROR');
    expect(codeOf(() => requireRow({ data: null, error: { code: '' } }, messages))).toBe('API_ERROR');
  });
});
