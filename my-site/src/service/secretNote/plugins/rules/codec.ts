import type { NoteTypeCodec } from '../types';
import type { RulesData } from '@/types/secretNote';

const EMPTY: RulesData = { heading: '', sections: [] };

/** 규칙 공지 — 섹션/행/배너/푸터 구조. structured_data 에 그대로 저장 (deserialize 는 검증 없는 캐스트) */
export const rulesCodec: NoteTypeCodec<RulesData> = {
  type: 'rules',
  label: '규칙 공지',
  createEmpty: () => structuredClone(EMPTY),
  deserialize: ({ structuredData }) => (structuredData as RulesData) ?? structuredClone(EMPTY),
  serialize: (data) => ({ content: '', structuredData: data }),
  badge: {
    label: '규칙',
    className: 'bg-indigo-50 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300',
  },
};
