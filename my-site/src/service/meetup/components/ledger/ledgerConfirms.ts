// 모임 장부 편집 전 확인창 — 장부를 바꾸는 규칙은 utils/ledgerEdits, 여기는 사용자에게 묻는 문구만.

import type { MeetupExpense, MeetupLedgerData, MeetupTransferMode } from '@/types/meetup';
import { expenseHasContent, paidExpenseCount, participantName, settledMarkCount } from '../../utils/ledgerEdits';

/**
 * ◉ 정산 총무를 바꿔도 되는지. hub 정산 완료 기록은 그때 ◉ 기준의 금액이라, ◉ 를 바꾸면
 * 완료 송금의 받는 사람이 새 ◉ 로 바뀌고 차액 · 통장 잔액도 새 ◉ 기준으로 다시 계산된다 (계산 방식은 그대로).
 */
export function confirmSettlementTreasurerChange(data: MeetupLedgerData, transferMode: MeetupTransferMode): boolean {
  const marks = settledMarkCount(data, transferMode);
  return (
    marks === 0 ||
    confirm(
      `정산 완료로 표시된 사람이 ${marks}명 있습니다.\n` +
        '◉ 정산 총무를 바꾸면 이미 완료한 송금의 받는 사람이 새 총무로 표시되고, 차액도 새 총무 기준으로 다시 계산됩니다.\n계속할까요?',
    )
  );
}

/** 참가자 삭제 확인 — 결제한 지출이 있으면 모임 통장 결제로 바뀐다고 알린다 */
export function confirmRemoveParticipant(data: MeetupLedgerData, pid: string): boolean {
  const name = participantName(data, pid);
  const paidCount = paidExpenseCount(data, pid);
  return confirm(
    paidCount > 0
      ? `${name}: 이 참가자가 결제한 지출이 ${paidCount}건 있습니다.\n삭제하면 결제자가 '모임 통장'으로 바뀌고 분담 대상에서도 빠집니다. 삭제하시겠습니까?`
      : `${name} 참가자를 삭제하시겠습니까?`,
  );
}

/** 지출 삭제 확인 — 빈 지출(이름 · 금액 없음)은 묻지 않는다 */
export function confirmRemoveExpense(e: MeetupExpense): boolean {
  return !expenseHasContent(e) || confirm(`"${e.label.trim() || '이름 없는 지출'}" 지출을 삭제하시겠습니까?`);
}
