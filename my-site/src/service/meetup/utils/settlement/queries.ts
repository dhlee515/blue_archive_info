// 장부 조회 헬퍼 — 분담자 · 불참 이벤트 · 참석 전환 · 총무 필요 여부 · 실제 송금 방식

import { TREASURY, type MeetupExpense, type MeetupLedgerData, type MeetupTransferMode } from '@/types/meetup';

/** 지출(이벤트)을 나눠 낼 참가자 id — 불참자를 뺀 전원 (목록 순서) */
export function expenseSharers(data: MeetupLedgerData, e: MeetupExpense): string[] {
  const absent = new Set(e.absent);
  return data.participants.filter((p) => !absent.has(p.id)).map((p) => p.id);
}

/** 이 참가자가 빠진 이벤트 이름 (입력 순서) */
export function absentEventsOf(data: MeetupLedgerData, pid: string): string[] {
  return data.expenses
    .map((e, k) => ({ e, k }))
    .filter(({ e }) => e.absent.includes(pid))
    .map(({ e, k }) => e.label.trim() || `지출 ${k + 1}번`);
}

/** 이벤트 참석 ↔ 불참 토글 (불참자 목록은 참가자 목록 순서 유지) */
export function toggleAbsent(data: MeetupLedgerData, e: MeetupExpense, pid: string): MeetupExpense {
  const absent = new Set(e.absent);
  if (absent.has(pid)) absent.delete(pid);
  else absent.add(pid);
  return { ...e, absent: data.participants.map((p) => p.id).filter((id) => absent.has(id)) };
}

/** 모임 통장(총무)이 관여하는 장부인지 — 선입금 / 통장 결제가 하나라도 있으면 정산 총무 필수 */
export function needsTreasurer(data: MeetupLedgerData): boolean {
  return data.participants.some((p) => p.prepaid > 0) || data.expenses.some((e) => e.paidBy === TREASURY);
}

/** 실제 적용되는 송금 방식 — 총무가 없으면 `min` 고정 */
export function effectiveTransferMode(data: MeetupLedgerData): MeetupTransferMode {
  return data.treasurerId ? data.transferMode : 'min';
}
