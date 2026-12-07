import type { NoteTypeCodec } from '../types';
import type { RulesData } from '@/types/secretNote';
import { newId } from '@/utils/id';

const EMPTY: RulesData = { heading: '', sections: [] };

/**
 * 예전 노트는 섹션 · 항목에 id 가 없다 — 불러올 때 채운다 (편집 화면의 key · 순서 바꾸기용, DB 는 다음 저장 때 바뀜).
 * 예전에는 RulesEditor 가 마운트 때 채우며 onChange 를 불러, 열자마자 "저장 안 한 변경" 이 됐다.
 * id 가 모두 있으면 받은 객체를 그대로 돌려준다.
 */
function withIds(data: RulesData): RulesData {
  let changed = false;
  const sections = data.sections.map((s) => {
    const items = s.items.map((it) => {
      if (it.id) return it;
      changed = true;
      return { ...it, id: newId() };
    });
    const id = s.id || newId();
    if (id === s.id && items.every((it, i) => it === s.items[i])) return s;
    changed = true;
    return { ...s, id, items };
  });
  return changed ? { ...data, sections } : data;
}

/** 규칙 공지 — 섹션/행/배너/푸터 구조. structured_data 에 그대로 저장 (deserialize 는 검증 없는 캐스트 + 빠진 id 채우기) */
export const rulesCodec: NoteTypeCodec<RulesData> = {
  type: 'rules',
  label: '규칙 공지',
  createEmpty: () => structuredClone(EMPTY),
  deserialize: ({ structuredData }) => (structuredData ? withIds(structuredData as RulesData) : structuredClone(EMPTY)),
  serialize: (data) => ({ content: '', structuredData: data }),
  badge: {
    label: '규칙',
    className: 'bg-indigo-50 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300',
  },
};
