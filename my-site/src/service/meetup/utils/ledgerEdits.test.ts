import { describe, expect, it } from 'vitest';
import { TREASURY, type MeetupExpense, type MeetupLedgerData, type MeetupParticipant } from '@/types/meetup';
import {
  addExpense,
  addMembers,
  applyTreasurers,
  expenseHasContent,
  paidExpenseCount,
  removeExpense,
  removeParticipant,
  settledMarkCount,
  settlementTreasurerMoves,
  toggleAttendance,
  toggleSettled,
  updateExpense,
  updateParticipant,
} from './ledgerEdits';
import { normalizeLedgerData } from './meetupSettlement';

const person = (id: string, over: Partial<MeetupParticipant> = {}): MeetupParticipant => ({
  id, userId: `u-${id}`, name: id, prepaid: 0, settledAmount: null, memo: '', ...over,
});
const expense = (id: string, amount: number, paidBy: string, absent: string[] = []): MeetupExpense => ({
  id, label: id, category: 'food', amount, paidBy, absent, memo: '',
});
const ledger = (over: Partial<MeetupLedgerData>): MeetupLedgerData => ({
  version: 2, treasurerId: null, participants: [], expenses: [], transferMode: 'hub', ...over,
});
/** 매번 n1, n2 … — 결과를 예측할 수 있게 */
const ids = () => {
  let n = 0;
  return () => `n${++n}`;
};
const member = (id: string, nickname: string) => ({ id, nickname });

describe('참가자', () => {
  it('addMembers: 닉네임이 겹치면 " (2)" · " (3)", 비었으면 "(닉네임 없음)", 처음엔 선입금 0 · 미정산', () => {
    const d = addMembers(
      ledger({ participants: [person('a', { name: '하나' })] }),
      [member('u1', '하나'), member('u2', ' 하나 '), member('u3', ''), member('u4', '둘')],
      ids(),
    );
    expect(d.participants.map((p) => [p.id, p.userId, p.name])).toEqual([
      ['a', 'u-a', '하나'],
      ['n1', 'u1', '하나 (2)'],
      ['n2', 'u2', '하나 (3)'],
      ['n3', 'u3', '(닉네임 없음)'],
      ['n4', 'u4', '둘'],
    ]);
    expect(d.participants[1]).toMatchObject({ prepaid: 0, settledAmount: null, memo: '' });
  });

  it('removeParticipant: ◉ 해제 · 결제는 모임 통장으로 · 불참 목록에서도 제거', () => {
    const before = ledger({
      treasurerId: 'b',
      participants: [person('a'), person('b'), person('c')],
      expenses: [expense('x', 9_000, 'b', ['b', 'c']), expense('y', 3_000, 'a', ['b'])],
    });
    expect(paidExpenseCount(before, 'b')).toBe(1);
    const after = removeParticipant(before, 'b');
    expect(after.treasurerId).toBeNull();
    expect(after.participants.map((p) => p.id)).toEqual(['a', 'c']);
    expect(after.expenses.map((e) => [e.paidBy, e.absent])).toEqual([[TREASURY, ['c']], ['a', []]]);
  });

  it('updateParticipant: 그 사람만, 나머지 그대로', () => {
    const d = updateParticipant(ledger({ participants: [person('a'), person('b')] }), 'b', { prepaid: 5_000 });
    expect(d.participants.map((p) => p.prepaid)).toEqual([0, 5_000]);
  });
});

describe('총무', () => {
  const base = ledger({ treasurerId: 'a', participants: [person('a'), person('b')] });

  it('settlementTreasurerMoves: 지금 ◉ 가 새 총무 목록에 없으면 바뀐다', () => {
    expect(settlementTreasurerMoves(base, ['u-a', 'u-b'])).toBe(false);
    expect(settlementTreasurerMoves(base, ['u-b'])).toBe(true);
    expect(settlementTreasurerMoves(ledger({ participants: [person('a')] }), ['u-a'])).toBe(false);
  });

  it('applyTreasurers: ◉ 가 총무로 남으면 그대로', () => {
    expect(applyTreasurers(base, [member('u-a', 'a')], ids())).toEqual(base);
  });

  it('applyTreasurers: ◉ 가 빠지면 첫 총무로, 참가자가 아닌 총무는 참가자로 추가한 뒤 고른다', () => {
    const d = applyTreasurers(base, [member('u-new', '새총무'), member('u-b', 'b')], ids());
    expect(d.participants.map((p) => p.id)).toEqual(['a', 'b', 'n1']);
    expect(d.treasurerId).toBe('n1');
  });

  it('applyTreasurers: ◉ 가 없던 장부도 첫 총무로 정한다', () => {
    const d = applyTreasurers(ledger({ participants: [person('a'), person('b')] }), [member('u-b', 'b')], ids());
    expect(d.treasurerId).toBe('b');
  });

  it('settledMarkCount: hub 에서 완료 표시된 사람 수 (◉ 제외), min 이면 0', () => {
    const d = ledger({
      treasurerId: 'a',
      participants: [person('a', { settledAmount: 0 }), person('b', { settledAmount: -500 }), person('c')],
    });
    expect(settledMarkCount(d, 'hub')).toBe(1);
    expect(settledMarkCount(d, 'min')).toBe(0);
  });
});

describe('지출 · 참석 · 정산 완료', () => {
  it('addExpense: ◉ 가 있으면 모임 통장 결제, 없으면 첫 참가자, 아무도 없으면 통장. 전원 참석으로 시작', () => {
    const people = [person('a'), person('b')];
    expect(addExpense(ledger({ treasurerId: 'b', participants: people }), ids()).expenses[0]).toEqual({
      id: 'n1', label: '', category: 'etc', amount: 0, paidBy: TREASURY, absent: [], memo: '',
    });
    expect(addExpense(ledger({ participants: people }), ids()).expenses[0].paidBy).toBe('a');
    expect(addExpense(ledger({}), ids()).expenses[0].paidBy).toBe(TREASURY);
  });

  it('updateExpense · removeExpense · expenseHasContent', () => {
    const d = ledger({ expenses: [expense('x', 1_000, TREASURY), expense('y', 0, TREASURY)] });
    expect(updateExpense(d, 'y', { amount: 700 }).expenses.map((e) => e.amount)).toEqual([1_000, 700]);
    expect(removeExpense(d, 'x').expenses.map((e) => e.id)).toEqual(['y']);
    expect(expenseHasContent(expense('', 0, TREASURY))).toBe(false);
    expect(expenseHasContent(expense('  ', 1, TREASURY))).toBe(true);
    expect(expenseHasContent(expense('고기', 0, TREASURY))).toBe(true);
  });

  it('toggleAttendance: 불참 ↔ 참석, 불참 목록은 참가자 순서', () => {
    const d = ledger({ participants: [person('a'), person('b'), person('c')], expenses: [expense('x', 900, 'a', ['c'])] });
    expect(toggleAttendance(d, 'x', 'a').expenses[0].absent).toEqual(['a', 'c']);
    expect(toggleAttendance(d, 'x', 'c').expenses[0].absent).toEqual([]);
  });

  it('toggleSettled: 표시하면 그때 잔액을 기록, 다시 누르면 해제', () => {
    const d = ledger({ participants: [person('a'), person('b')] });
    const marked = toggleSettled(d, 'b', -3_000);
    expect(marked.participants[1].settledAmount).toBe(-3_000);
    expect(toggleSettled(marked, 'b', -3_000).participants[1].settledAmount).toBeNull();
    expect(toggleSettled(d, 'nobody', 1)).toBe(d);
  });
});

describe('키 순서 — 미저장 판정(JSON 비교)이 저장 직후 상태와 맞도록', () => {
  it('편집 결과를 normalizeLedgerData 에 다시 넣어도 JSON 이 같다', () => {
    const next = ids();
    let d = ledger({ participants: [person('a')] });
    d = addMembers(d, [member('u1', 'a'), member('u2', '둘')], next);
    d = applyTreasurers(d, [member('u2', '둘'), member('u9', '아홉')], next);
    d = addExpense(d, next);
    d = updateExpense(d, d.expenses[0].id, { label: '고기 1차', amount: 30_000 });
    d = toggleAttendance(d, d.expenses[0].id, 'a');
    d = updateParticipant(d, 'a', { prepaid: 10_000, memo: '메모' });
    d = toggleSettled(d, 'a', 1_234);
    d = removeParticipant(d, d.participants[1].id);
    expect(JSON.stringify(d)).toBe(JSON.stringify(normalizeLedgerData(d)));
  });
});
