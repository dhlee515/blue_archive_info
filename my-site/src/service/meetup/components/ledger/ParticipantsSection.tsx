import { Trash2, UserCog, UserPlus } from 'lucide-react';
import type { MeetupLedgerData, MeetupParticipant, MeetupTransferMode } from '@/types/meetup';
import NumberInput from '@/components/form/NumberInput';
import * as edits from '../../utils/ledgerEdits';
import { SectionCard } from '../SettlementSections';
import { confirmRemoveParticipant, confirmSettlementTreasurerChange } from './ledgerConfirms';
import { AttendanceChip, errorRing, inputCls, smallBtn } from './ledgerUi';

interface Props {
  data: MeetupLedgerData;
  /** 장부 변경 — 페이지의 setData 래퍼 */
  update: (fn: (d: MeetupLedgerData) => MeetupLedgerData) => void;
  /** 편집 권한 총무 (저장 전 임명 · 해제 포함) */
  treasurerIds: readonly string[];
  /** ◉ 변경 확인에 쓰는 실제 송금 방식 */
  transferMode: MeetupTransferMode;
  isAdmin: boolean;
  readOnly: boolean;
  /** 검증 오류가 있는 참가자 · 지출 id */
  issueIds: ReadonlySet<string | undefined>;
  /** 정산 총무(◉) 관련 검증 오류 */
  treasurerIssue: boolean;
  onOpenMemberPicker: () => void;
  onOpenTreasurerPicker: () => void;
}

/**
 * 참가자 카드 — 총무 표시 · 참가자 행(닉네임 · 선입금 · ◉ 정산 · 메모 · 삭제 · 이벤트 참석 칩).
 * 입력 잠금은 페이지의 fieldset(disabled) 이 한다. 회원 선택 · 총무 지정 창은 페이지가 연다.
 */
export default function ParticipantsSection({
  data,
  update,
  treasurerIds,
  transferMode,
  isAdmin,
  readOnly,
  issueIds,
  treasurerIssue,
  onOpenMemberPicker,
  onOpenTreasurerPicker,
}: Props) {
  /** 지출 = 이벤트 (고기 1차 · 노래방 2차 …) — 참가자 행에서 참석 칩으로도 보여 준다 */
  const events = data.expenses;
  const isTreasurerRow = (p: MeetupParticipant) => !!p.userId && treasurerIds.includes(p.userId);
  const updateParticipant = (pid: string, patch: Partial<MeetupParticipant>) =>
    update((d) => edits.updateParticipant(d, pid, patch));
  const removeParticipant = (pid: string) => {
    if (confirmRemoveParticipant(data, pid)) update((d) => edits.removeParticipant(d, pid));
  };
  const chooseSettlementTreasurer = (pid: string) => {
    if (data.treasurerId === pid || !confirmSettlementTreasurerChange(data, transferMode)) return;
    update((d) => edits.setSettlementTreasurer(d, pid));
  };

  return (
    <SectionCard
      title={`참가자 ${data.participants.length}명`}
      right={<button type="button" onClick={onOpenMemberPicker} className={`${smallBtn} bg-teal-600 hover:bg-teal-700 text-white`}><UserPlus size={14} />회원 추가</button>}
    >
      <div className="flex flex-col gap-3">
        {data.participants.length === 0 && (
          <p className="text-sm text-gray-500 dark:text-slate-400">
            '회원 추가'에서 사이트 회원을 골라 참가자로 등록하세요. 가입하지 않은 사람은 먼저 가입을 안내하세요.
          </p>
        )}
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="font-medium text-gray-600 dark:text-slate-300">총무</span>
          {treasurerIds.length === 0 ? (
            <span className="text-gray-400 dark:text-slate-500">미지정 — 최고 관리자만 편집할 수 있습니다</span>
          ) : (
            treasurerIds.map((uid) => (
              <span key={uid} className="px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300">
                {data.participants.find((p) => p.userId === uid)?.name ?? '(참가자 아님)'}
              </span>
            ))
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={onOpenTreasurerPicker}
              className="inline-flex items-center gap-1 text-teal-700 dark:text-teal-300 hover:underline ml-1"
            >
              <UserCog size={13} />총무 변경
            </button>
          )}
        </div>
        {treasurerIssue && (
          <p className="text-xs text-red-600 dark:text-red-400">정산 총무(◉ 정산)를 지정하세요.</p>
        )}
        {!readOnly && data.participants.length > 0 && (
          <p className="text-xs text-gray-500 dark:text-slate-400">
            총무는 이 모임을 편집할 수 있고(임명 · 해제는 최고 관리자만), ◉ 정산은 송금을 받는 대표 총무입니다.
            총무를 참가자에서 빼려면 먼저 총무에서 해제하세요.
          </p>
        )}
        {data.participants.map((p) => (
          <div
            key={p.id}
            className={`flex flex-wrap items-center gap-2 rounded-lg border border-gray-200 dark:border-slate-700 p-2 ${issueIds.has(p.id) ? errorRing : ''}`}
          >
            {p.userId ? (
              <span className="flex-1 min-w-[7rem] flex items-center gap-1.5 px-1 text-sm font-medium text-gray-800 dark:text-slate-100">
                <span className="truncate">{p.name}</span>
                <span className="shrink-0 text-[10px] font-normal px-1.5 py-0.5 rounded bg-teal-100 dark:bg-teal-900/40 text-teal-700 dark:text-teal-300">회원</span>
                {isTreasurerRow(p) && (
                  <span className="shrink-0 text-[10px] font-normal px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300">총무</span>
                )}
              </span>
            ) : (
              // 회원 연결 이전에 직접 입력한 참가자 (기존 데이터)
              <span className="flex-1 min-w-[7rem] flex items-center gap-1.5">
                <input
                  type="text"
                  value={p.name}
                  onChange={(e) => updateParticipant(p.id, { name: e.target.value })}
                  placeholder="닉네임"
                  className={`${inputCls} flex-1 min-w-0`}
                />
                <span className="shrink-0 text-[10px] px-1.5 py-0.5 rounded bg-gray-100 dark:bg-slate-700 text-gray-500 dark:text-slate-400" title="회원 연결 기능 이전에 직접 입력한 참가자">비회원</span>
              </span>
            )}
            <label className="inline-flex items-center gap-1 text-xs text-gray-700 dark:text-slate-300" title="정산 전에 총무(모임 통장)에게 미리 낸 돈 — 정산 때 자기 부담에서 빠집니다">
              선입금
              <NumberInput
                value={p.prepaid}
                onChange={(n) => updateParticipant(p.id, { prepaid: n })}
                zeroAsEmpty
                placeholder="0"
                className={`${inputCls} w-24 text-right tabular-nums`}
              />
            </label>
            {/* ◉ 정산 = 송금 받는 대표 총무. 총무가 임명돼 있으면 총무 중에서만, 아니면(이전 장부) 최고 관리자가 아무나 */}
            {(treasurerIds.length === 0 || isTreasurerRow(p)) && (
              <label className="inline-flex items-center gap-1 text-xs text-gray-700 dark:text-slate-300" title="정산 송금을 받는 대표 총무">
                <input
                  type="radio"
                  name="treasurer"
                  checked={data.treasurerId === p.id}
                  disabled={treasurerIds.length === 0 && !isAdmin}
                  onChange={() => chooseSettlementTreasurer(p.id)}
                />
                정산
              </label>
            )}
            <input
              type="text"
              value={p.memo}
              onChange={(e) => updateParticipant(p.id, { memo: e.target.value })}
              placeholder="메모 (비공개)"
              className={`${inputCls} flex-1 min-w-[8rem] text-xs`}
            />
            {/* 총무는 먼저 총무에서 해제해야 뺄 수 있음. 정산 총무(이전 장부)는 최고 관리자만 */}
            {!isTreasurerRow(p) && (isAdmin || p.id !== data.treasurerId) && (
              <button type="button" onClick={() => removeParticipant(p.id)} className="p-1.5 text-gray-400 hover:text-red-500" aria-label="참가자 삭제"><Trash2 size={16} /></button>
            )}
            {events.length > 0 && (
              <div className="basis-full flex flex-wrap items-center gap-1.5 text-xs text-gray-600 dark:text-slate-300">
                <span className="font-medium mr-0.5">참석</span>
                {events.map((e) => (
                  <AttendanceChip
                    key={e.id}
                    on={!e.absent.includes(p.id)}
                    label={edits.eventName(e)}
                    onToggle={() => update((d) => edits.toggleAttendance(d, e.id, p.id))}
                  />
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </SectionCard>
  );
}
