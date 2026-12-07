// 저장된 장부(jsonb data) 정규화 — 빠진 필드 기본값 + 이전 형식 변환 (읽을 때 · 다음 저장 때 새 형식)

import {
  TREASURY,
  type MeetupExpense,
  type MeetupLedgerData,
  type MeetupParticipant,
  type MeetupPeriod,
} from '@/types/meetup';
import { EXPENSE_CATEGORIES } from './categories';

export function emptyLedgerData(): MeetupLedgerData {
  return {
    version: 2,
    treasurerId: null,
    participants: [],
    expenses: [],
    transferMode: 'hub',
  };
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown, fb = ''): string => (typeof v === 'string' ? v : fb);
const int = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.trunc(v)) : 0);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const strs = (v: unknown): string[] => arr(v).filter((x): x is string => typeof x === 'string');
const oneOf = <T extends string>(v: unknown, options: readonly T[], fb: T): T =>
  options.includes(v as T) ? (v as T) : fb;
const dateOrNull = (v: unknown): string | null =>
  typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;

/**
 * DB 의 jsonb `data` (새 행은 `{}`) → 빠진 필드를 기본값으로 채운 장부.
 * 이전 형식은 여기서 바꾼다 (다음 저장 때 새 형식으로 기록) — `period` 는 그 변환에만 쓴다:
 * - 참가비 구간 + 선납 체크 → 선입금 (선납한 사람만 그 구간 금액, 미납은 0)
 * - 회비에서 충당 (fee) → 전원 분담
 * - 직접 선택 (split) → 고르지 않은 사람 불참
 * - 그날 참석자 (present) → 지출 날짜에 참석 기간 밖인 사람 불참 (하루짜리 모임이면 전원 참석)
 * - cover.event.absent → absent
 */
export function normalizeLedgerData(raw: unknown, period: MeetupPeriod = { start: null, end: null }): MeetupLedgerData {
  const base = emptyLedgerData();
  if (!isObj(raw)) return base;

  const tierAmount = new Map(
    arr(raw.feeTiers).filter(isObj).map((t) => [str(t.id), int(t.amount)] as const),
  );
  const rawParticipants = arr(raw.participants).filter(isObj);
  const participants: MeetupParticipant[] = rawParticipants.map((p) => ({
    id: str(p.id),
    userId: typeof p.userId === 'string' ? p.userId : null,
    name: str(p.name),
    prepaid: 'prepaid' in p
      ? int(p.prepaid)
      : p.feePaid === true && typeof p.feeTierId === 'string' ? (tierAmount.get(p.feeTierId) ?? 0) : 0,
    settledAmount: typeof p.settledAmount === 'number' && Number.isFinite(p.settledAmount) ? Math.trunc(p.settledAmount) : null,
    memo: str(p.memo),
  }));
  const pIds = participants.map((p) => p.id);
  const multiDay = !!period.start && !!period.end && period.end > period.start;

  /** 이전 형식의 cover → 불참자 목록 */
  const legacyAbsent = (e: Record<string, unknown>): string[] => {
    const c = isObj(e.cover) ? e.cover : {};
    if (c.kind === 'event') return strs(c.absent);
    if (c.kind === 'split') {
      const among = new Set(strs(c.among));
      return pIds.filter((id) => !among.has(id));
    }
    if (c.kind === 'present') {
      const date = dateOrNull(e.date) ?? period.start;
      if (!multiDay || !date) return [];
      return rawParticipants
        .filter((p) => {
          const from = dateOrNull(p.attendFrom) ?? (period.start as string);
          const to = dateOrNull(p.attendTo) ?? (period.end as string);
          return date < from || to < date;
        })
        .map((p) => str(p.id));
    }
    return []; // fee (회비에서) 또는 없음 → 전원 분담
  };

  const expenses: MeetupExpense[] = arr(raw.expenses).filter(isObj).map((e) => {
    const absent = new Set(Array.isArray(e.absent) ? strs(e.absent) : legacyAbsent(e));
    return {
      id: str(e.id),
      label: str(e.label),
      category: oneOf(e.category, EXPENSE_CATEGORIES, 'etc'),
      amount: int(e.amount),
      paidBy: str(e.paidBy, TREASURY),
      // 없는 참가자 id 정리 + 참가자 목록 순서
      absent: pIds.filter((id) => absent.has(id)),
      memo: str(e.memo),
    };
  });

  return {
    version: 2,
    treasurerId: typeof raw.treasurerId === 'string' ? raw.treasurerId : null,
    participants,
    expenses,
    transferMode: oneOf(raw.transferMode, ['hub', 'min'] as const, base.transferMode),
  };
}
