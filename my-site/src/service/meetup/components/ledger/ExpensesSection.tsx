import { Plus, Trash2 } from 'lucide-react';
import { TREASURY, type MeetupExpense, type MeetupExpenseCategory, type MeetupLedgerData } from '@/types/meetup';
import NumberInput from '@/components/form/NumberInput';
import * as edits from '../../utils/ledgerEdits';
import { CATEGORY_LABELS, EXPENSE_CATEGORIES, expenseSharers, won } from '../../utils/meetupSettlement';
import { SectionCard } from '../SettlementSections';
import { confirmRemoveExpense } from './ledgerConfirms';
import { AttendanceChip, errorRing, inputCls, smallBtn } from './ledgerUi';

interface Props {
  data: MeetupLedgerData;
  /** 장부 변경 — 페이지의 setData 래퍼 */
  update: (fn: (d: MeetupLedgerData) => MeetupLedgerData) => void;
  /** 검증 오류가 있는 참가자 · 지출 id */
  issueIds: ReadonlySet<string | undefined>;
  /** 카드 제목의 총지출 (정산 결과 요약) */
  totalExpense: number;
}

/**
 * 지출 · 이벤트 카드 — 항목 · 금액 · 분류 · 결제자 · 참석자 칩 · 메모. 참석자끼리 똑같이 나눈다.
 * 입력 잠금은 페이지의 fieldset(disabled) 이 한다.
 */
export default function ExpensesSection({ data, update, issueIds, totalExpense }: Props) {
  const updateExpense = (eid: string, patch: Partial<MeetupExpense>) => update((d) => edits.updateExpense(d, eid, patch));
  const removeExpense = (e: MeetupExpense) => {
    if (confirmRemoveExpense(e)) update((d) => edits.removeExpense(d, e.id));
  };

  return (
    <SectionCard
      title={`지출 · 이벤트 ${data.expenses.length}건 · ${won(totalExpense)}`}
      right={<button type="button" onClick={() => update((d) => edits.addExpense(d))} className={`${smallBtn} bg-teal-600 hover:bg-teal-700 text-white`}><Plus size={14} />지출</button>}
    >
      {data.expenses.length === 0 ? (
        <p className="text-sm text-gray-500 dark:text-slate-400">
          고기 1차 · 노래방 2차 · 대관비처럼 쓴 돈을 추가하세요. 전원 참석으로 시작하니 안 간 사람만 빼면 되고, 간 사람끼리 똑같이 나눕니다.
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          {data.expenses.map((e) => {
            const n = expenseSharers(data, e).length;
            return (
              <div key={e.id} className={`flex flex-col gap-2 rounded-lg border border-gray-200 dark:border-slate-700 p-2 ${issueIds.has(e.id) ? errorRing : ''}`}>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={e.label}
                    onChange={(ev) => updateExpense(e.id, { label: ev.target.value })}
                    placeholder="항목 (예: 고기 1차)"
                    className={`${inputCls} flex-1 min-w-0`}
                  />
                  <NumberInput value={e.amount} onChange={(v) => updateExpense(e.id, { amount: v })} zeroAsEmpty placeholder="금액" className={`${inputCls} w-28 text-right tabular-nums`} />
                  <button type="button" onClick={() => removeExpense(e)} className="p-1.5 text-gray-400 hover:text-red-500" aria-label="지출 삭제"><Trash2 size={16} /></button>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-gray-600 dark:text-slate-300">
                  <select value={e.category} onChange={(ev) => updateExpense(e.id, { category: ev.target.value as MeetupExpenseCategory })} className={inputCls}>
                    {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}
                  </select>
                  <label className="inline-flex items-center gap-1">
                    결제
                    <select value={e.paidBy} onChange={(ev) => updateExpense(e.id, { paidBy: ev.target.value })} className={inputCls}>
                      <option value={TREASURY}>모임 통장</option>
                      {data.participants.map((p) => <option key={p.id} value={p.id}>{p.name.trim() || '(이름 없음)'}</option>)}
                    </select>
                  </label>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs text-gray-500 dark:text-slate-400 mr-1 tabular-nums">
                    참석 {n}/{data.participants.length}명
                    {n > 0 && e.amount > 0 && <> · 1인 {e.amount % n === 0 ? '' : '약 '}{won(Math.floor(e.amount / n))}</>}
                  </span>
                  {e.absent.length > 0 && (
                    <button type="button" onClick={() => updateExpense(e.id, { absent: [] })} className="text-xs text-teal-700 dark:text-teal-300 hover:underline mr-1">
                      전원 참석
                    </button>
                  )}
                  {data.participants.map((p) => (
                    <AttendanceChip
                      key={p.id}
                      on={!e.absent.includes(p.id)}
                      label={p.name.trim() || '(이름 없음)'}
                      onToggle={() => update((d) => edits.toggleAttendance(d, e.id, p.id))}
                    />
                  ))}
                </div>
                <input
                  type="text"
                  value={e.memo}
                  onChange={(ev) => updateExpense(e.id, { memo: ev.target.value })}
                  placeholder="메모 (비공개)"
                  className={`${inputCls} text-xs`}
                />
              </div>
            );
          })}
        </div>
      )}
    </SectionCard>
  );
}
