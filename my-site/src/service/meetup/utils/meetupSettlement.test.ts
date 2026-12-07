import { describe, expect, it } from 'vitest';
import { TREASURY, type MeetupExpense, type MeetupLedgerData, type MeetupParticipant } from '@/types/meetup';
import {
  computeSettlement,
  effectiveTransferMode,
  needsTreasurer,
  normalizeLedgerData,
  splitEven,
  toggleAbsent,
  validateLedger,
} from './meetupSettlement';

const person = (id: string, over: Partial<MeetupParticipant> = {}): MeetupParticipant => ({
  id, userId: `u-${id}`, name: id, prepaid: 0, settledAmount: null, memo: '', ...over,
});
const expense = (id: string, amount: number, paidBy: string, absent: string[] = []): MeetupExpense => ({
  id, label: id, category: 'food', amount, paidBy, absent, memo: '',
});
const ledger = (over: Partial<MeetupLedgerData>): MeetupLedgerData => ({
  version: 2, treasurerId: null, participants: [], expenses: [], transferMode: 'hub', ...over,
});
const byId = (rows: { id: string; balance: number }[]) => Object.fromEntries(rows.map((r) => [r.id, r.balance]));

describe('splitEven', () => {
  it('나머지 원은 앞사람부터 1원씩, 합계는 그대로', () => {
    expect([...splitEven(10_000, ['a', 'b', 'c'])]).toEqual([['a', 3334], ['b', 3333], ['c', 3333]]);
    expect([...splitEven(10_001, ['a', 'b', 'c'])]).toEqual([['a', 3334], ['b', 3334], ['c', 3333]]);
    expect(splitEven(500, []).size).toBe(0);
  });
});

describe('computeSettlement — 손으로 계산한 예', () => {
  it('총무 없음: 한 사람이 전부 결제 → 나머지가 그 사람에게 송금 (min 고정)', () => {
    const r = computeSettlement(ledger({
      participants: [person('A'), person('B'), person('C')],
      expenses: [expense('고기', 30_000, 'B')],
      transferMode: 'hub', // 총무가 없으면 무시된다
    }));
    expect(r.transferMode).toBe('min');
    expect(byId(r.rows)).toEqual({ A: -10_000, B: 20_000, C: -10_000 });
    expect(r.transfers).toEqual([
      { from: 'A', to: 'B', amount: 10_000 },
      { from: 'C', to: 'B', amount: 10_000 },
    ]);
    expect(r.balanced).toBe(true);
  });

  // 전원 선입금 20,000 (통장 60,000). 통장으로 45,000 (전원), B 가 9,000 (C 불참 → A · B 4,500 씩).
  // 부담: A 19,500 · B 19,500 · C 15,000 / 낸 돈: A 20,000 · B 29,000 · C 20,000
  // 잔액: A +500 · B +9,500 · C +5,000, 통장 현금 15,000 → b_T = −15,000, 합 0
  const withTreasury = (over: Partial<MeetupLedgerData> = {}) => ledger({
    treasurerId: 'A',
    participants: [person('A', { prepaid: 20_000 }), person('B', { prepaid: 20_000 }), person('C', { prepaid: 20_000 })],
    expenses: [expense('대관', 45_000, TREASURY), expense('2차', 9_000, 'B', ['C'])],
    ...over,
  });

  it('잔액 · 통장 현금 · 불변식', () => {
    const r = computeSettlement(withTreasury());
    expect(byId(r.rows)).toEqual({ A: 500, B: 9_500, C: 5_000 });
    expect(r.treasuryCash).toBe(15_000);
    expect(r.treasuryBalance).toBe(-15_000);
    expect(r.summary).toEqual({ totalExpense: 54_000, totalPrepaid: 60_000, treasuryPaid: 45_000, treasuryCash: 15_000 });
    expect(r.balanced).toBe(true);
  });

  it('hub: 총무를 뺀 각자가 총무와만 주고받는다', () => {
    expect(computeSettlement(withTreasury()).transfers).toEqual([
      { from: TREASURY, to: 'B', amount: 9_500 },
      { from: TREASURY, to: 'C', amount: 5_000 },
    ]);
  });

  it('min: 총무와 통장을 한 노드로 합쳐 큰 금액부터 매칭', () => {
    const r = computeSettlement(withTreasury({ transferMode: 'min' }));
    expect(r.transfers).toEqual([
      { from: TREASURY, to: 'B', amount: 9_500 },
      { from: TREASURY, to: 'C', amount: 5_000 },
    ]);
  });

  it('hub: 정산 완료자는 그 뒤 생긴 차액만, min 은 완료 기록을 무시', () => {
    const settledAll = withTreasury({
      participants: [
        person('A', { prepaid: 20_000 }),
        person('B', { prepaid: 20_000 }),
        person('C', { prepaid: 20_000, settledAmount: 3_000 }),
      ],
    });
    const hub = computeSettlement(settledAll);
    expect(hub.rows.find((x) => x.id === 'C')).toMatchObject({ settled: true, diff: 2_000 });
    expect(hub.transfers).toContainEqual({ from: TREASURY, to: 'C', amount: 2_000 });

    const min = computeSettlement({ ...settledAll, transferMode: 'min' });
    expect(min.ignoredSettled).toBe(true);
    expect(min.transfers).toContainEqual({ from: TREASURY, to: 'C', amount: 5_000 });
  });

  it('총무 본인에게 완료 표시가 있어도 정산 완료로 보지 않는다', () => {
    const r = computeSettlement(withTreasury({
      participants: [person('A', { prepaid: 20_000, settledAmount: 500 }), person('B', { prepaid: 20_000 }), person('C', { prepaid: 20_000 })],
    }));
    expect(r.rows.find((x) => x.id === 'A')?.settled).toBe(false);
  });
});

/** 시드 고정 난수 (mulberry32) — 실패하면 같은 장부로 재현된다 */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomLedger(seed: number): MeetupLedgerData {
  const r = rng(seed);
  const int = (n: number) => Math.floor(r() * n);
  const ids = Array.from({ length: 2 + int(7) }, (_, i) => `p${i}`);
  // 총무가 없으면 선입금 · 통장 결제도 없다 (있으면 validateLedger 가 막는 장부 — 정산 화면에 안 나온다)
  const treasurerId = r() < 0.8 ? ids[int(ids.length)] : null;
  const participants = ids.map((id) =>
    person(id, { prepaid: treasurerId && r() < 0.5 ? int(5) * 10_000 + int(1000) : 0 }));
  const expenses = Array.from({ length: 1 + int(6) }, (_, k) => {
    const absent = ids.filter(() => r() < 0.3);
    if (absent.length === ids.length) absent.pop(); // 참석자 최소 1명
    const paidBy = treasurerId && r() < 0.4 ? TREASURY : ids[int(ids.length)];
    return expense(`e${k}`, 1 + int(200_000), paidBy, absent);
  });
  const data = ledger({ participants, expenses, treasurerId, transferMode: r() < 0.5 ? 'hub' : 'min' });
  expect(validateLedger(data), `seed ${seed} 장부가 유효해야 함`).toEqual([]);
  return data;
}

describe('computeSettlement — 무작위 장부 200개 불변식', () => {
  it('Σ 잔액 + 통장 = 0, 송금대로 보내면 모두 0 이 된다', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const data = randomLedger(seed);
      const r = computeSettlement(data);
      expect(r.balanced, `seed ${seed}`).toBe(true);

      // 노드별 잔액: 총무가 있으면 총무 + 통장이 한 노드(TREASURY)
      const node = new Map<string, number>();
      for (const row of r.rows) {
        const key = row.isTreasurer ? TREASURY : row.id;
        node.set(key, (node.get(key) ?? 0) + row.balance);
      }
      if (data.treasurerId) node.set(TREASURY, (node.get(TREASURY) ?? 0) + r.treasuryBalance);

      // 받을 사람(+)은 받고, 보낼 사람(−)은 보낸다 → 모두 0
      for (const t of r.transfers) {
        expect(t.amount, `seed ${seed}`).toBeGreaterThan(0);
        node.set(t.from, (node.get(t.from) ?? 0) + t.amount);
        node.set(t.to, (node.get(t.to) ?? 0) - t.amount);
      }
      for (const [key, v] of node) expect(v, `seed ${seed} node ${key}`).toBe(0);
    }
  });
});

describe('normalizeLedgerData', () => {
  it('객체가 아니면 빈 장부 (hub, 총무 없음)', () => {
    expect(normalizeLedgerData(null)).toEqual(ledger({}));
    expect(normalizeLedgerData({})).toEqual(ledger({}));
  });

  it('옛 참가비 구간 + 선납 → 선입금, 옛 cover → 불참자 목록', () => {
    const data = normalizeLedgerData({
      feeTiers: [{ id: 't1', amount: 30_000 }],
      participants: [
        { id: 'a', name: 'A', feeTierId: 't1', feePaid: true },
        { id: 'b', name: 'B', feeTierId: 't1', feePaid: false },
        { id: 'c', name: 'C' },
      ],
      expenses: [
        { id: 'fee', label: '회비', amount: 9_000, paidBy: 'treasury', cover: { kind: 'fee' } },
        { id: 'split', label: '나눔', amount: 6_000, paidBy: 'a', cover: { kind: 'split', among: ['a', 'b'] } },
        { id: 'event', label: '이벤트', amount: 3_000, paidBy: 'b', cover: { kind: 'event', absent: ['b', 'ghost'] } },
      ],
    });
    expect(data.participants.map((p) => p.prepaid)).toEqual([30_000, 0, 0]);
    expect(data.expenses.map((e) => e.absent)).toEqual([[], ['c'], ['b']]);
  });

  it('여러 날 모임의 present → 그 날짜에 참석 기간 밖인 사람만 불참', () => {
    const data = normalizeLedgerData(
      {
        participants: [
          { id: 'a', name: 'A' },
          { id: 'b', name: 'B', attendFrom: '2026-12-02' },
        ],
        expenses: [{ id: 'd1', label: '첫날', amount: 1_000, date: '2026-12-01', cover: { kind: 'present' } }],
      },
      { start: '2026-12-01', end: '2026-12-02' },
    );
    expect(data.expenses[0].absent).toEqual(['b']);
  });

  it('잘못된 값은 기본값으로 (분류 etc, 음수 금액 0, 송금 방식 hub)', () => {
    const data = normalizeLedgerData({
      transferMode: 'weird',
      expenses: [{ id: 'x', amount: -500, category: 'unknown' }],
    });
    expect(data.transferMode).toBe('hub');
    expect(data.expenses[0]).toMatchObject({ amount: 0, category: 'etc', paidBy: TREASURY });
  });
});

describe('validateLedger', () => {
  it('참가자: 빈 닉네임 · 중복 닉네임 · 같은 회원 두 번', () => {
    const issues = validateLedger(ledger({
      participants: [person('a', { name: '' }), person('b', { name: '하나' }), person('c', { name: '하나', userId: 'u-b' })],
    }));
    expect(issues.map((i) => i.message)).toEqual([
      '참가자 1번의 닉네임이 비어 있습니다.',
      '하나: 같은 회원이 두 번 추가되었습니다.',
      '닉네임 "하나" 이(가) 중복됩니다.',
    ]);
  });

  it('지출: 항목명 · 금액 · 삭제된 결제자 · 참석자 없음', () => {
    const issues = validateLedger(ledger({
      participants: [person('a')],
      expenses: [{ ...expense('', 0, 'gone', ['a']) }],
    }));
    expect(issues.map((i) => i.target?.kind)).toEqual(['expense', 'expense', 'expense', 'expense']);
  });

  it('선입금이나 통장 결제가 있으면 정산 총무 필수, 지정했다면 총무 중 한 명', () => {
    const prepaid = ledger({ participants: [person('a', { prepaid: 1_000 })] });
    expect(validateLedger(prepaid).map((i) => i.target?.kind)).toEqual(['treasurer']);
    expect(validateLedger({ ...prepaid, treasurerId: 'a' }, ['u-zzz']).map((i) => i.target?.kind)).toEqual(['treasurer']);
    expect(validateLedger({ ...prepaid, treasurerId: 'a' }, ['u-a'])).toEqual([]);
  });
});

describe('헬퍼', () => {
  const data = ledger({ participants: [person('a'), person('b'), person('c')] });

  it('toggleAbsent: 불참 ↔ 참석, 불참자 목록은 참가자 순서', () => {
    const e = expense('x', 1_000, 'a', ['c']);
    expect(toggleAbsent(data, e, 'a').absent).toEqual(['a', 'c']);
    expect(toggleAbsent(data, e, 'c').absent).toEqual([]);
  });

  it('needsTreasurer · effectiveTransferMode', () => {
    expect(needsTreasurer(data)).toBe(false);
    expect(needsTreasurer({ ...data, expenses: [expense('x', 1, TREASURY)] })).toBe(true);
    expect(effectiveTransferMode({ ...data, transferMode: 'hub' })).toBe('min');
    expect(effectiveTransferMode({ ...data, transferMode: 'hub', treasurerId: 'a' })).toBe('hub');
  });
});
