import type { NoteTypeCodec } from '../types';

/** 자유 본문 — 기존 비밀 노트의 기본 동작. content = HTML (repository 가 Base64 로 저장) */
export const freeCodec: NoteTypeCodec<string> = {
  type: 'free',
  label: '자유 본문',
  createEmpty: () => '',
  deserialize: ({ content }) => content,
  serialize: (html) => ({ content: html, structuredData: null }),
  // free 타입에는 배지 없음 (기본 타입)
};
