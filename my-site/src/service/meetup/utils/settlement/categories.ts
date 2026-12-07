// 모임 지출 분류 (표시 이름 · 선택지 순서)

import type { MeetupExpenseCategory } from '@/types/meetup';

export const CATEGORY_LABELS: Record<MeetupExpenseCategory, string> = {
  venue: '대관',
  food: '식음료',
  goods: '경품·굿즈',
  transport: '교통',
  etc: '기타',
};

export const EXPENSE_CATEGORIES = Object.keys(CATEGORY_LABELS) as MeetupExpenseCategory[];
