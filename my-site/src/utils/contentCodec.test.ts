import { describe, expect, it } from 'vitest';
import { decodeContent, encodeContent } from './contentCodec';

describe('contentCodec', () => {
  it('한글 · 이모지 HTML 이 그대로 왕복한다 (UTF-8 → Base64)', () => {
    const html = '<p>선생님, 오늘도 <strong>수고</strong>하셨어요 🍰</p>';
    const encoded = encodeContent(html);
    expect(encoded).toMatch(/^[A-Za-z0-9+/]+=*$/);
    expect(decodeContent(encoded)).toBe(html);
  });

  it('빈 문자열', () => {
    expect(encodeContent('')).toBe('');
    expect(decodeContent('')).toBe('');
  });

  it('Base64 가 아닌 옛 평문은 그대로 돌려준다', () => {
    const legacy = '<p>인코딩 이전에 저장된 본문</p>';
    expect(decodeContent(legacy)).toBe(legacy);
  });
});
