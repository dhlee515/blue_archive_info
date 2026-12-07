import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '@/utils/AppError';

// lib/supabase 는 환경변수가 없으면 import 할 때 오류 — 쿼리 빌더를 흉내 내는 가짜로 바꾼다
vi.mock('@/lib/supabase', () => ({ supabase: { from: vi.fn() } }));

import { supabase } from '@/lib/supabase';
import { requireChanged, updateWithLock } from './writeChecks';

/** update().eq().select() · select().eq().is().maybeSingle() 체인이 끝에서 result 를 내는 가짜 */
function fakeQuery(result: { data: unknown; error: unknown }) {
  const q: Record<string, unknown> = {};
  for (const m of ['update', 'eq', 'is', 'select']) q[m] = vi.fn(() => q);
  q.maybeSingle = vi.fn(() => Promise.resolve(result));
  q.then = (ok: (v: unknown) => unknown, fail: (e: unknown) => unknown) => Promise.resolve(result).then(ok, fail);
  return q;
}

/** from() 이 차례로 돌려줄 쿼리들 */
function queue(...results: { data: unknown; error: unknown }[]) {
  const queries = results.map(fakeQuery);
  const from = vi.mocked(supabase.from);
  for (const q of queries) from.mockReturnValueOnce(q as never);
  return queries;
}

const messages = { fail: '수정 실패', conflict: '먼저 수정됨', notFound: '없음' };
const base = { table: 't', id: 'r1', patch: { title: 'x' }, loadedUpdatedAt: 'T0', messages };

async function rejection(p: Promise<unknown>): Promise<AppError> {
  const e = await p.then(() => null, (err: unknown) => err);
  expect(e).toBeInstanceOf(AppError);
  return e as AppError;
}

beforeEach(() => vi.mocked(supabase.from).mockReset());

describe('updateWithLock', () => {
  it('불러온 updated_at 으로 걸러 갱신하고, 바뀐 행을 돌려준다', async () => {
    const [q] = queue({ data: [{ id: 'r1', title: 'x' }], error: null });
    await expect(updateWithLock(base)).resolves.toEqual({ id: 'r1', title: 'x' });
    expect(q.eq).toHaveBeenCalledWith('updated_at', 'T0');
    expect(supabase.from).toHaveBeenCalledTimes(1);
  });

  it('0 행인데 살아 있는 행이 보이면 CONFLICT (다른 곳에서 먼저 수정)', async () => {
    const [, check] = queue({ data: [], error: null }, { data: { id: 'r1' }, error: null });
    const e = await rejection(updateWithLock(base));
    expect([e.code, e.message]).toEqual(['CONFLICT', '먼저 수정됨']);
    expect(check.is).toHaveBeenCalledWith('deleted_at', null);
  });

  it('0 행이고 행이 안 보이면 NOT_FOUND (삭제 · 권한 없음)', async () => {
    queue({ data: [], error: null }, { data: null, error: null });
    const e = await rejection(updateWithLock(base));
    expect([e.code, e.message]).toEqual(['NOT_FOUND', '없음']);
  });

  it('update 오류는 writeError 로 바꾸고, 없으면 fail 문구의 API_ERROR', async () => {
    const dbError = { code: '23505', message: 'duplicate' };
    queue({ data: null, error: dbError });
    const mapped = await rejection(updateWithLock({ ...base, writeError: () => new AppError('슬러그 중복', 'CONFLICT') }));
    expect([mapped.code, mapped.message]).toEqual(['CONFLICT', '슬러그 중복']);

    queue({ data: null, error: dbError });
    const plain = await rejection(updateWithLock(base));
    expect([plain.code, plain.message, plain.cause]).toEqual(['API_ERROR', '수정 실패', dbError]);
  });
});

describe('requireChanged', () => {
  it('바뀐 행이 없으면 (빈 배열 · null) NOT_FOUND, 있으면 통과', () => {
    expect(() => requireChanged([], '없음')).toThrow('없음');
    expect(() => requireChanged(null, '없음')).toThrow(AppError);
    expect(() => requireChanged([{ id: 'r1' }], '없음')).not.toThrow();
  });
});
