// 모임 장부 편집 동작 — 순수 함수. MeetupLedgerPage 는 확인창만 띄우고 `setData(d => fn(d, …))` 로 쓴다.
//
// ⚠ 화면의 미저장 판정이 JSON.stringify(data) 비교라서, 여기서 새로 만드는 객체는 normalizeLedgerData 와 같은 키 순서를 지킨다
//   (참가자 id · userId · name · prepaid · settledAmount · memo / 지출 id · label · category · amount · paidBy · absent · memo).
//   기존 객체는 spread 로 고쳐 키 순서가 그대로 남는다. ledgerEdits.test.ts 가 이 순서를 확인한다.

import {
  TREASURY,
  type MeetupExpense,
  type MeetupLedgerData,
  type MeetupParticipant,
  type MeetupTransferMode,
} from '@/types/meetup';
import { newId } from '@/utils/id';
import { toggleAbsent } from './meetupSettlement';

/** 참가자로 추가할 회원 (UserProfile 의 일부) */
export interface MemberRef {
  id: string;
  nickname: string;
}

/** 표시 이름 — 비었으면 "(이름 없음)" */
export function participantName(data: MeetupLedgerData, pid: string): string {
  return data.participants.find((p) => p.id === pid)?.name.trim() || '(이름 없음)';
}

/** 지출(이벤트) 표시 이름 — 비었으면 "(이름 없는 지출)" */
export function eventName(e: MeetupExpense): string {
  return e.label.trim() || '(이름 없는 지출)';
}

// ── 참가자 ──────────────────────────────────────────────────

/**
 * 회원을 참가자로 추가. 닉네임은 추가 시점 값을 복사하고, 장부 안에서 겹치면 " (2)" · " (3)" … 를 붙인다
 * (회원가입 시 닉네임 중복을 막지 않음). 기존 이벤트에는 자동으로 참석 (불참자만 저장하므로 할 일 없음).
 */
export function addMembers(data: MeetupLedgerData, members: readonly MemberRef[], makeId: () => string = newId): MeetupLedgerData {
  const taken = new Set(data.participants.map((p) => p.name.trim()));
  const uniqueName = (nickname: string) => {
    const base = nickname.trim() || '(닉네임 없음)';
    let name = base;
    for (let k = 2; taken.has(name); k++) name = `${base} (${k})`;
    taken.add(name);
    return name;
  };
  const added: MeetupParticipant[] = members.map((m) => ({
    id: makeId(),
    userId: m.id,
    name: uniqueName(m.nickname),
    prepaid: 0,
    settledAmount: null,
    memo: '',
  }));
  return { ...data, participants: [...data.participants, ...added] };
}

export function updateParticipant(data: MeetupLedgerData, pid: string, patch: Partial<MeetupParticipant>): MeetupLedgerData {
  return { ...data, participants: data.participants.map((p) => (p.id === pid ? { ...p, ...patch } : p)) };
}

/** 이 참가자가 결제한 지출 수 (삭제 확인 문구용) */
export function paidExpenseCount(data: MeetupLedgerData, pid: string): number {
  return data.expenses.filter((e) => e.paidBy === pid).length;
}

/** 참가자 삭제 — ◉ 정산 총무였으면 해제, 결제한 지출은 모임 통장 결제로, 불참 목록에서도 뺀다 */
export function removeParticipant(data: MeetupLedgerData, pid: string): MeetupLedgerData {
  return {
    ...data,
    treasurerId: data.treasurerId === pid ? null : data.treasurerId,
    participants: data.participants.filter((p) => p.id !== pid),
    expenses: data.expenses.map((e) => ({
      ...e,
      paidBy: e.paidBy === pid ? TREASURY : e.paidBy,
      absent: e.absent.filter((x) => x !== pid),
    })),
  };
}

// ── 총무 ────────────────────────────────────────────────────

/**
 * hub 모드에서 정산 완료로 표시된 사람 수(◉ 제외). 완료 기록은 그때 ◉ 기준의 금액이라 ◉ 를 바꾸면
 * 완료 송금의 받는 사람이 새 ◉ 로 바뀌고 차액 · 통장 잔액도 새 ◉ 기준으로 다시 계산된다 — 바꾸기 전에 확인할 수.
 */
export function settledMarkCount(data: MeetupLedgerData, transferMode: MeetupTransferMode): number {
  if (transferMode !== 'hub') return 0;
  return data.participants.filter((p) => p.id !== data.treasurerId && p.settledAmount !== null).length;
}

/** ◉ 정산 총무 지정 */
export function setSettlementTreasurer(data: MeetupLedgerData, pid: string): MeetupLedgerData {
  return { ...data, treasurerId: pid };
}

/** 총무 임명으로 ◉ 정산 총무가 바뀌는지 — 지금 ◉ 가 새 총무 목록에 없으면 바뀐다 */
export function settlementTreasurerMoves(data: MeetupLedgerData, treasurerUserIds: readonly string[]): boolean {
  const current = data.participants.find((p) => p.id === data.treasurerId);
  return !!current && !(current.userId && treasurerUserIds.includes(current.userId));
}

/**
 * 총무 임명 (최고 관리자) 을 장부에 반영 — 참가자가 아닌 총무는 참가자로 추가하고,
 * ◉ 정산 총무가 총무가 아니게 되면(또는 없으면) 첫 총무로 바꾼다. 총무 목록 자체는 장부 밖(treasurer_user_ids)이다.
 */
export function applyTreasurers(data: MeetupLedgerData, members: readonly MemberRef[], makeId: () => string = newId): MeetupLedgerData {
  const ids = members.map((m) => m.id);
  const missing = members.filter((m) => !data.participants.some((p) => p.userId === m.id));
  const d = missing.length > 0 ? addMembers(data, missing, makeId) : data;
  const current = d.participants.find((p) => p.id === d.treasurerId);
  if (current?.userId && ids.includes(current.userId)) return d;
  const first = ids.map((uid) => d.participants.find((p) => p.userId === uid)).find(Boolean);
  return first ? { ...d, treasurerId: first.id } : d;
}

// ── 지출 ────────────────────────────────────────────────────

/** 새 지출 — ◉ 총무가 있으면 모임 통장 결제, 없으면 첫 참가자. 전원 참석으로 시작 (안 간 사람만 뺀다) */
export function addExpense(data: MeetupLedgerData, makeId: () => string = newId): MeetupLedgerData {
  const expense: MeetupExpense = {
    id: makeId(),
    label: '',
    category: 'etc',
    amount: 0,
    paidBy: data.treasurerId ? TREASURY : (data.participants[0]?.id ?? TREASURY),
    absent: [],
    memo: '',
  };
  return { ...data, expenses: [...data.expenses, expense] };
}

export function updateExpense(data: MeetupLedgerData, eid: string, patch: Partial<MeetupExpense>): MeetupLedgerData {
  return { ...data, expenses: data.expenses.map((e) => (e.id === eid ? { ...e, ...patch } : e)) };
}

/** 내용이 있는 지출(이름이나 금액)이면 삭제 전에 확인할 것 */
export function expenseHasContent(e: MeetupExpense): boolean {
  return e.label.trim() !== '' || e.amount > 0;
}

export function removeExpense(data: MeetupLedgerData, eid: string): MeetupLedgerData {
  return { ...data, expenses: data.expenses.filter((e) => e.id !== eid) };
}

/** 이벤트 참석 ↔ 불참 (지출 카드 · 참가자 행 어느 쪽에서 눌러도 같음) */
export function toggleAttendance(data: MeetupLedgerData, eid: string, pid: string): MeetupLedgerData {
  return { ...data, expenses: data.expenses.map((e) => (e.id === eid ? toggleAbsent(data, e, pid) : e)) };
}

// ── 정산 완료 (hub 전용) ─────────────────────────────────────

/** 정산 완료 표시 ↔ 해제. 표시할 때는 그 시점의 잔액을 기록한다 (이후 바뀌면 차액만 송금) */
export function toggleSettled(data: MeetupLedgerData, pid: string, balance: number): MeetupLedgerData {
  const p = data.participants.find((x) => x.id === pid);
  if (!p) return data;
  return updateParticipant(data, pid, { settledAmount: p.settledAmount === null ? balance : null });
}
