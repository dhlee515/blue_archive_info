import type { NoteType } from '@/types/secretNote';
import { getCodec } from './codecs';

interface Props {
  noteType: NoteType;
}

/** 노트 타입 배지. 해당 codec 에 `badge` 가 정의된 경우에만 렌더 (목록 화면이 편집기를 끌고 오지 않게 codec 만 본다). */
export function TypeBadge({ noteType }: Props) {
  const { badge } = getCodec(noteType);
  if (!badge) return null;
  return (
    <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold whitespace-nowrap shrink-0 ${badge.className}`}>
      {badge.label}
    </span>
  );
}
