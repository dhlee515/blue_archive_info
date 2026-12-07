import type { NoteType } from '@/types/secretNote';
import type { NoteTypeCodec } from './types';
import { freeCodec } from './free/codec';
import { rulesCodec } from './rules/codec';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyCodec = NoteTypeCodec<any>;

/**
 * 노트 타입 codec 레지스트리 (React 없음) — repository · 타입 배지용.
 * 화면이 필요하면 `registry.ts` 의 getPlugin. 새 타입은 여기와 registry.ts 양쪽에 한 줄씩 등록한다.
 */
const CODECS: Partial<Record<NoteType, AnyCodec>> = {
  free: freeCodec,
  rules: rulesCodec,
};

export function getCodec(type: NoteType): AnyCodec {
  const codec = CODECS[type];
  if (!codec) throw new Error(`Unknown note type: ${type}`);
  return codec;
}
