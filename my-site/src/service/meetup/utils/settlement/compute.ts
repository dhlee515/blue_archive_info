// 오프라인 모임 회계 — 순수 계산 함수 (PLAN_meetup_ledger.md §3, §10)
//
// 모든 금액은 정수(원). 부호 규칙: balance > 0 = 받을 돈, < 0 = 보낼 돈.
// 참가자 i: 낸 돈 = 선입금 + 직접 결제한 지출, 부담 = 참석한 이벤트 몫의 합, balance = 낸 돈 − 부담.
// 모임 통장(TREASURY, 총무가 보관): 현금 C = 선입금 합계 − 통장 결제. 정산이 끝나면 0 이 되어야 하므로 b_T = −C.
// 불변식 Σb_i + b_T = 0 (모든 지출이 참석자에게 빠짐없이 나눠지므로).
// 총무(participant)와 모임 통장은 송금 목록에서 한 노드로 합친다.

import {
  TREASURY,
  type MeetupLedgerData,
  type MeetupSummary,
  type MeetupTransferMode,
  type SettlementTransfer,
} from '@/types/meetup';
import { effectiveTransferMode, expenseSharers } from './queries';

// ── 분배 ───────────────────────────────────────────────────

/** 균등 분배. 나머지 원은 목록 앞쪽부터 1원씩. 합계 = amount */
export function splitEven(amount: number, ids: string[]): Map<string, number> {
  const out = new Map<string, number>();
  const n = ids.length;
  if (n === 0) return out;
  const base = Math.floor(amount / n);
  const rest = amount - base * n;
  ids.forEach((id, k) => out.set(id, base + (k < rest ? 1 : 0)));
  return out;
}

// ── 정산 (§3.4) ─────────────────────────────────────────────

export interface ParticipantBalance {
  id: string;
  name: string;
  prepaid: number;
  /** 부담해야 할 돈 = 참석한 이벤트 몫의 합 */
  owed: number;
  /** 이미 낸 돈 = 선입금 + 직접 결제한 지출 */
  paid: number;
  /** paid − owed */
  balance: number;
  isTreasurer: boolean;
  settled: boolean;
  /** 정산 완료 후 생긴 차액 (hub 모드 + 완료자만, 그 외 0) */
  diff: number;
}

export interface SettlementResult {
  summary: MeetupSummary;
  rows: ParticipantBalance[];
  /** 모임 통장의 순잔액 b_T = −C (정산 후 통장은 0) */
  treasuryBalance: number;
  /** 지금 통장에 있는 돈 C = 선입금 합계 − 통장 결제 */
  treasuryCash: number;
  transferMode: MeetupTransferMode;
  transfers: SettlementTransfer[];
  /** 불변식 Σb_i + b_T = 0 */
  balanced: boolean;
  /** min 모드인데 정산 완료 기록이 남아 있는 사람이 있음 (기록은 무시됨) */
  ignoredSettled: boolean;
}

export function computeSettlement(data: MeetupLedgerData): SettlementResult {
  const share = new Map<string, number>();
  for (const e of data.expenses) {
    for (const [id, v] of splitEven(e.amount, expenseSharers(data, e))) share.set(id, (share.get(id) ?? 0) + v);
  }
  const paidExpense = new Map<string, number>();
  for (const e of data.expenses) {
    if (e.paidBy !== TREASURY) paidExpense.set(e.paidBy, (paidExpense.get(e.paidBy) ?? 0) + e.amount);
  }

  const mode = effectiveTransferMode(data);
  const rows: ParticipantBalance[] = data.participants.map((p) => {
    const owed = share.get(p.id) ?? 0;
    const paid = p.prepaid + (paidExpense.get(p.id) ?? 0);
    const balance = paid - owed;
    const isTreasurer = p.id === data.treasurerId;
    const settled = p.settledAmount !== null && !isTreasurer;
    return {
      id: p.id,
      name: p.name.trim(),
      prepaid: p.prepaid,
      owed,
      paid,
      balance,
      isTreasurer,
      settled,
      diff: settled && mode === 'hub' ? balance - (p.settledAmount as number) : 0,
    };
  });

  const totalExpense = data.expenses.reduce((s, e) => s + e.amount, 0);
  const totalPrepaid = data.participants.reduce((s, p) => s + p.prepaid, 0);
  const treasuryPaid = data.expenses.filter((e) => e.paidBy === TREASURY).reduce((s, e) => s + e.amount, 0);
  const treasuryCash = totalPrepaid - treasuryPaid;
  const treasuryBalance = -treasuryCash;
  const balanced = rows.reduce((s, r) => s + r.balance, 0) + treasuryBalance === 0;

  const transfers = mode === 'hub' ? hubTransfers(rows) : minTransfers(rows, treasuryBalance, !!data.treasurerId);

  return {
    summary: { totalExpense, totalPrepaid, treasuryPaid, treasuryCash },
    rows,
    treasuryBalance,
    treasuryCash,
    transferMode: mode,
    transfers,
    balanced,
    ignoredSettled: mode === 'min' && rows.some((r) => r.settled),
  };
}

/** 총무 경유 — 총무 외 각자 총무와만 주고받음. 정산 완료자는 차액만 */
function hubTransfers(rows: ParticipantBalance[]): SettlementTransfer[] {
  const out: SettlementTransfer[] = [];
  for (const r of rows) {
    if (r.isTreasurer) continue;
    const v = r.settled ? r.diff : r.balance;
    if (v < 0) out.push({ from: r.id, to: TREASURY, amount: -v });
    else if (v > 0) out.push({ from: TREASURY, to: r.id, amount: v });
  }
  return out;
}

/** 송금 건수 줄이기 — 금액 큰 순 그리디 매칭. 정산 완료 기록은 반영하지 않음 */
function minTransfers(rows: ParticipantBalance[], treasuryBalance: number, hasTreasurer: boolean): SettlementTransfer[] {
  // 노드 순서 = 동점 우선순위: 통장(총무) → 참가자 목록 순
  const nodes: { key: string; v: number }[] = [];
  if (hasTreasurer) {
    const treasurerBalance = rows.find((r) => r.isTreasurer)?.balance ?? 0;
    nodes.push({ key: TREASURY, v: treasuryBalance + treasurerBalance });
  }
  for (const r of rows) if (!r.isTreasurer) nodes.push({ key: r.id, v: r.balance });
  const order = new Map(nodes.map((n, k) => [n.key, k]));

  const cred = nodes.filter((n) => n.v > 0).map((n) => ({ ...n }));
  const debt = nodes.filter((n) => n.v < 0).map((n) => ({ key: n.key, v: -n.v }));
  const byAmount = (a: { key: string; v: number }, b: { key: string; v: number }) =>
    b.v - a.v || (order.get(a.key) as number) - (order.get(b.key) as number);

  const out: SettlementTransfer[] = [];
  while (cred.length && debt.length) {
    cred.sort(byAmount);
    debt.sort(byAmount);
    const c = cred[0];
    const d = debt[0];
    const m = Math.min(c.v, d.v);
    out.push({ from: d.key, to: c.key, amount: m });
    c.v -= m;
    d.v -= m;
    if (c.v === 0) cred.shift();
    if (d.v === 0) debt.shift();
  }
  return out;
}
