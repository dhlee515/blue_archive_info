// 장부 입력 검증 (PLAN_meetup_ledger.md §3.0) — 오류가 있으면 저장 · 정산 완료가 막히고 정산 카드가 숨겨진다

import { TREASURY, type MeetupLedgerData } from '@/types/meetup';
import { expenseSharers, needsTreasurer } from './queries';

export interface LedgerIssue {
  message: string;
  /** 오류 표시할 행 */
  target?: { kind: 'participant' | 'expense' | 'treasurer'; id?: string };
}

/**
 * @param treasurerUserIds 편집 권한 총무들 — 비어 있지 않으면 정산 총무(◉)는 이 중 한 명이어야 한다
 */
export function validateLedger(data: MeetupLedgerData, treasurerUserIds: string[] = []): LedgerIssue[] {
  const issues: LedgerIssue[] = [];
  const pIds = new Set(data.participants.map((p) => p.id));

  const seen = new Map<string, string>();
  const seenUsers = new Set<string>();
  data.participants.forEach((p, i) => {
    const name = p.name.trim();
    if (p.userId) {
      if (seenUsers.has(p.userId)) {
        issues.push({ message: `${name || `참가자 ${i + 1}번`}: 같은 회원이 두 번 추가되었습니다.`, target: { kind: 'participant', id: p.id } });
      }
      seenUsers.add(p.userId);
    }
    if (!name) {
      issues.push({ message: `참가자 ${i + 1}번의 닉네임이 비어 있습니다.`, target: { kind: 'participant', id: p.id } });
      return;
    }
    if (seen.has(name)) {
      issues.push({ message: `닉네임 "${name}" 이(가) 중복됩니다.`, target: { kind: 'participant', id: p.id } });
    }
    seen.set(name, p.id);
  });

  data.expenses.forEach((e, i) => {
    const name = e.label.trim() || `지출 ${i + 1}번`;
    if (!e.label.trim()) issues.push({ message: `지출 ${i + 1}번의 항목명이 비어 있습니다.`, target: { kind: 'expense', id: e.id } });
    if (!(e.amount > 0)) issues.push({ message: `${name}: 금액을 입력하세요.`, target: { kind: 'expense', id: e.id } });
    if (e.paidBy !== TREASURY && !pIds.has(e.paidBy)) {
      issues.push({ message: `${name}: 결제자가 삭제되었습니다. 다시 선택하세요.`, target: { kind: 'expense', id: e.id } });
    }
    if (expenseSharers(data, e).length === 0) {
      issues.push({ message: `${name}: 참석자가 없습니다. 1명 이상 참석으로 두세요.`, target: { kind: 'expense', id: e.id } });
    }
  });

  const settleTreasurer = data.participants.find((p) => p.id === data.treasurerId);
  if (data.treasurerId && !settleTreasurer) {
    issues.push({ message: '총무로 지정된 참가자가 삭제되었습니다. 다시 지정하세요.', target: { kind: 'treasurer' } });
  } else if (settleTreasurer && treasurerUserIds.length > 0 && !treasurerUserIds.includes(settleTreasurer.userId ?? '')) {
    issues.push({ message: '정산 총무(송금 받는 사람)는 총무 중 한 명이어야 합니다.', target: { kind: 'treasurer' } });
  } else if (!data.treasurerId && needsTreasurer(data)) {
    issues.push({ message: '선입금이나 모임 통장 결제가 있으면 정산 총무를 지정해야 합니다.', target: { kind: 'treasurer' } });
  }

  return issues;
}
