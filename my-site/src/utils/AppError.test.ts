import { describe, expect, it } from 'vitest';
import { AppError, errorMessage, nullIfNotFound } from './AppError';

describe('errorMessage', () => {
  it('AppError 면 그 한국어 문구, 그 밖의 오류(영어 원문일 수 있음)는 기본 문구', () => {
    expect(errorMessage(new AppError('정보글을 불러오지 못했습니다.', 'API_ERROR'), '실패')).toBe('정보글을 불러오지 못했습니다.');
    expect(errorMessage(new Error('Failed to fetch'), '실패')).toBe('실패');
    expect(errorMessage('문자열', '실패')).toBe('실패');
  });
});

describe('nullIfNotFound', () => {
  it('값은 그대로, NOT_FOUND 만 null', async () => {
    await expect(nullIfNotFound(Promise.resolve(3))).resolves.toBe(3);
    await expect(nullIfNotFound(Promise.reject(new AppError('없음', 'NOT_FOUND')))).resolves.toBeNull();
  });

  it('네트워크 · 서버 오류는 그대로 던진다 ("없음" 으로 보이지 않게)', async () => {
    const apiError = new AppError('불러오지 못했습니다.', 'API_ERROR');
    await expect(nullIfNotFound(Promise.reject(apiError))).rejects.toBe(apiError);
    await expect(nullIfNotFound(Promise.reject(new TypeError('Failed to fetch')))).rejects.toThrow('Failed to fetch');
  });
});
