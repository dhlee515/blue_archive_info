import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import { useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard';
import { AlertTriangle, ArrowLeft, Check, Copy, RefreshCw } from 'lucide-react';
import type { MeetupLedger, MeetupLedgerData, MeetupLedgerStatus } from '@/types/meetup';
import type { UserProfile } from '@/types/auth';
import { MeetupRepository } from '@/repositories/meetupRepository';
import { AppError } from '@/utils/AppError';
import { useAuthStore, useIsAdmin } from '@/stores/authStore';
import {
  buildPublicSnapshot,
  buildShareText,
  computeSettlement,
  needsTreasurer,
  normalizePeriod,
  periodError,
  summaryText,
  transferTitle,
  validateLedger,
} from '../utils/meetupSettlement';
import * as edits from '../utils/ledgerEdits';
import ParticipantsSection from '../components/ledger/ParticipantsSection';
import ExpensesSection from '../components/ledger/ExpensesSection';
import { confirmSettlementTreasurerChange } from '../components/ledger/ledgerConfirms';
import { errorRing, inputCls, smallBtn } from '../components/ledger/ledgerUi';
import { BalanceList, SectionCard, SummaryGrid, TransferList } from '../components/SettlementSections';
import MemberPickerModal from '../components/MemberPickerModal';

/**
 * 모임 장부 편집 화면 — 불러오기 · 미저장 판정 · 저장(낙관적 잠금) · 정산 완료 / 다시 열기 · 공개 링크 · 결과 카드.
 * 참가자 · 지출 카드는 components/ledger 의 섹션, 장부 편집 규칙은 utils/ledgerEdits, 정산 계산은 utils/settlement.
 */
export default function MeetupLedgerPage() {
  const { id } = useParams<{ id: string }>();
  /** 편집 = 최고 관리자 + 이 모임의 총무. 그 외 (부관리자) 는 열람만 — RLS · 트리거도 동일 */
  const isAdmin = useIsAdmin();
  const userId = useAuthStore((s) => s.user?.id ?? null);
  /** 마지막으로 저장된 상태 (미저장 판정 기준 + 낙관적 잠금 토큰) */
  const [ledger, setLedger] = useState<MeetupLedger | null>(null);
  const [title, setTitle] = useState('');
  /** 기간 입력값 (YYYY-MM-DD, 빈 문자열 = 없음). 저장 시 normalizePeriod 로 변환 */
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [data, setData] = useState<MeetupLedgerData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedFlash, setSavedFlash] = useState(false);
  const [shareBusy, setShareBusy] = useState(false);
  const [copied, setCopied] = useState<'link' | 'text' | null>(null);
  const [account, setAccount] = useState('');
  const [showMemberPicker, setShowMemberPicker] = useState(false);
  /** 편집 권한 총무들 (최고 관리자만 변경, 저장 시 반영) */
  const [treasurerIds, setTreasurerIds] = useState<string[]>([]);
  const [showTreasurerPicker, setShowTreasurerPicker] = useState(false);
  const resultRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    async function fetchData() {
      if (!id) return;
      try {
        const l = await MeetupRepository.getLedgerById(id);
        setLedger(l);
        setTitle(l.title);
        setStartDate(l.meetupDate ?? '');
        setEndDate(l.meetupEndDate ?? '');
        setData(l.data);
        setTreasurerIds(l.treasurerUserIds);
      } catch (error) {
        console.error('Failed to fetch ledger:', error);
        setLoadError(error instanceof AppError ? error.message : '모임 장부를 불러오지 못했습니다.');
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, [id]);

  const isDirty = useMemo(() => {
    if (!ledger || !data) return false;
    return (
      title !== ledger.title
      || normalizePeriod(startDate, endDate).meetupDate !== ledger.meetupDate
      || normalizePeriod(startDate, endDate).meetupEndDate !== ledger.meetupEndDate
      || JSON.stringify(data) !== JSON.stringify(ledger.data)
      || JSON.stringify(treasurerIds) !== JSON.stringify(ledger.treasurerUserIds)
    );
  }, [ledger, data, title, startDate, endDate, treasurerIds]);

  // 이탈 경고: 새로고침 · 탭 닫기 · 앱 안 이동
  useUnsavedChangesGuard(isDirty);

  useEffect(() => {
    if (!savedFlash) return;
    const t = setTimeout(() => setSavedFlash(false), 2000);
    return () => clearTimeout(t);
  }, [savedFlash]);

  const issues = useMemo(() => (data ? validateLedger(data, treasurerIds) : []), [data, treasurerIds]);
  const result = useMemo(() => (data ? computeSettlement(data) : null), [data]);
  const snapshot = useMemo(() => (data && result ? buildPublicSnapshot(data, result) : null), [data, result]);
  const issueIds = useMemo(() => new Set(issues.map((i) => i.target?.id).filter(Boolean)), [issues]);
  const treasurerIssue = issues.some((i) => i.target?.kind === 'treasurer');

  if (loading) {
    return <div className="text-center py-12 text-gray-400 dark:text-slate-400">데이터를 불러오는 중...</div>;
  }
  if (!ledger || !data || !result || !snapshot) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-400 dark:text-slate-400 mb-4">{loadError ?? '모임 장부를 찾을 수 없습니다.'}</p>
        <Link to="/admin/meetups" className="text-blue-600 dark:text-blue-400 hover:underline">목록으로</Link>
      </div>
    );
  }

  /** 이 모임의 총무 본인 (최고 관리자가 아닐 때 의미) */
  const isLedgerTreasurer = !!userId && ledger.treasurerUserIds.includes(userId);
  const readOnly = !isAdmin && !isLedgerTreasurer;
  const locked = ledger.status === 'closed' || readOnly;
  // 저장 중에는 입력도 막는다 — 응답이 오면 화면 데이터를 저장된 값으로 바꾸므로, 그 사이 입력은 경고 없이 사라졌다
  const editLocked = locked || saving;
  const period = normalizePeriod(startDate, endDate);
  const periodErr = periodError(startDate, endDate);
  const canSave = !saving && issues.length === 0 && title.trim() !== '' && !periodErr;
  const hasTreasurer = !!data.treasurerId;

  // 장부를 바꾸는 규칙은 utils/ledgerEdits (순수 함수 · 테스트), 참가자 · 지출 편집은 components/ledger 의 섹션.
  // 여기는 회원 선택 창 · 총무 임명 · 정산 완료 체크처럼 페이지 상태가 얽힌 것만.
  const update = (fn: (d: MeetupLedgerData) => MeetupLedgerData) => setData((d) => (d ? fn(d) : d));

  const addMembers = (members: UserProfile[]) => update((d) => edits.addMembers(d, members));
  /** 총무 임명 (최고 관리자) — 총무 목록은 장부 밖(treasurer_user_ids), 참가자 추가 · ◉ 이동은 장부 안 */
  const applyTreasurers = (members: UserProfile[]) => {
    const ids = members.map((m) => m.id);
    if (edits.settlementTreasurerMoves(data, ids) && !confirmSettlementTreasurerChange(data, result.transferMode)) return;
    setTreasurerIds(ids);
    update((d) => edits.applyTreasurers(d, members));
  };

  // ── 정산 완료 체크 (hub 전용) ── 사람별 정산 표의 i 번째 = 참가자 i 번째
  const toggleSettled = (index: number) => {
    const row = result.rows[index];
    const p = data.participants[index];
    if (!row || !p || row.isTreasurer) return;
    update((d) => edits.toggleSettled(d, p.id, row.balance));
  };

  // ── 저장 · 상태 ──
  const handleSave = async (nextStatus?: MeetupLedgerStatus) => {
    // 공유 변경과 동시에 보내면 둘 다 같은 updated_at 으로 잠금 비교해 한쪽이 자기 자신과 충돌한다
    if (!id || !canSave || shareBusy) return;
    setSaving(true);
    setSaveError(null);
    try {
      const saved = await MeetupRepository.updateLedger(
        id,
        {
          title: title.trim(),
          ...period,
          status: nextStatus ?? ledger.status,
          data,
          // 총무 임명 · 해제는 최고 관리자만 (비관리자가 보내면 DB 트리거가 거부)
          ...(isAdmin ? { treasurerUserIds: treasurerIds } : {}),
        },
        ledger.updatedAt,
      );
      setLedger(saved);
      setTreasurerIds(saved.treasurerUserIds);
      setTitle(saved.title);
      setStartDate(saved.meetupDate ?? '');
      setEndDate(saved.meetupEndDate ?? '');
      setData(saved.data);
      setSavedFlash(true);
    } catch (error) {
      console.error('Failed to save ledger:', error);
      if (error instanceof AppError && (error.code === 'CONFLICT' || error.code === 'NOT_FOUND')) {
        setSaveError(error.message);
      } else {
        alert('저장에 실패했습니다.');
      }
    } finally {
      setSaving(false);
    }
  };

  /** 정산 완료 — 지금 편집 내용과 함께 저장 (검증을 통과해야 함) */
  const handleClose = () => {
    if (!confirm('정산 완료로 바꾸면 장부 편집이 잠깁니다. (다시 열기 가능)')) return;
    handleSave('closed');
  };

  /**
   * 다시 열기 — 상태만 바꾼다. 닫힌 장부는 편집이 잠겨 있어 고칠 수 없으므로, 검증 오류가 생긴 장부(옛 데이터 변환 등)도
   * 열 수 있어야 한다. 장부 내용과 공개 결산은 닫을 때 그대로 남는다.
   */
  const handleReopen = async () => {
    if (!id || saving || shareBusy) return;
    setSaving(true);
    setSaveError(null);
    try {
      const r = await MeetupRepository.setStatus(id, 'open', ledger.updatedAt);
      setLedger({ ...ledger, status: r.status, updatedAt: r.updatedAt });
    } catch (error) {
      console.error('Failed to reopen ledger:', error);
      if (error instanceof AppError && (error.code === 'CONFLICT' || error.code === 'NOT_FOUND')) setSaveError(error.message);
      else alert('다시 열기에 실패했습니다.');
    } finally {
      setSaving(false);
    }
  };

  // ── 공개 ──
  const shareUrl = `${window.location.origin}/m/${ledger.slug}`;
  const handleShareToggle = async () => {
    if (!id || saving) return;
    setShareBusy(true);
    setSaveError(null);
    try {
      const r = await MeetupRepository.setShareEnabled(id, !ledger.shareEnabled, ledger.updatedAt);
      setLedger({ ...ledger, shareEnabled: r.shareEnabled, updatedAt: r.updatedAt });
    } catch (error) {
      console.error('Failed to toggle share:', error);
      if (error instanceof AppError && (error.code === 'CONFLICT' || error.code === 'NOT_FOUND')) setSaveError(error.message);
      else alert('공개 설정 변경에 실패했습니다.');
    } finally {
      setShareBusy(false);
    }
  };
  const handleRegenerate = async () => {
    if (!id || saving || !confirm('기존 링크가 즉시 막힙니다. 새 링크를 발급하시겠습니까?')) return;
    setShareBusy(true);
    setSaveError(null);
    try {
      const r = await MeetupRepository.regenerateSlug(id, ledger.updatedAt);
      setLedger({ ...ledger, slug: r.slug, updatedAt: r.updatedAt });
    } catch (error) {
      console.error('Failed to regenerate slug:', error);
      if (error instanceof AppError && (error.code === 'CONFLICT' || error.code === 'NOT_FOUND')) setSaveError(error.message);
      else alert('링크 재발급에 실패했습니다.');
    } finally {
      setShareBusy(false);
    }
  };
  const copy = async (kind: 'link' | 'text', text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(kind);
      setTimeout(() => setCopied((c) => (c === kind ? null : c)), 1500);
    } catch (error) {
      console.error('Failed to copy:', error);
      alert('복사에 실패했습니다.');
    }
  };

  const shareText = issues.length === 0 ? buildShareText(title, period.meetupDate, period.meetupEndDate, data, result, account) : '';

  const saveLabel = saving ? '저장 중...' : savedFlash && !isDirty ? '저장됨' : '저장';

  return (
    <div className="max-w-6xl mx-auto flex flex-col gap-4 md:gap-6 pb-24 md:pb-0">
      {/* 헤더 */}
      <div className="flex flex-col gap-3">
        <Link to="/admin/meetups" className="inline-flex items-center gap-1 text-sm text-gray-500 dark:text-slate-400 hover:text-gray-700 dark:hover:text-slate-200 w-fit">
          <ArrowLeft size={16} /> 모임 목록
        </Link>
        <div className="flex flex-col md:flex-row md:items-center gap-2">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            disabled={editLocked}
            placeholder="모임 이름"
            className={`flex-1 min-w-0 text-xl md:text-2xl font-extrabold text-blue-900 dark:text-blue-300 bg-transparent border-b border-transparent hover:border-gray-300 focus:border-teal-500 dark:hover:border-slate-600 focus:outline-none py-1 disabled:opacity-80 ${title.trim() ? '' : 'border-red-400'}`}
          />
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1.5">
              <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} disabled={editLocked} aria-label="시작일" className={inputCls} />
              <span className="text-gray-400 dark:text-slate-500">~</span>
              <input
                type="date"
                value={endDate}
                min={startDate || undefined}
                onChange={(e) => setEndDate(e.target.value)}
                disabled={editLocked}
                aria-label="끝일 (하루 모임이면 비워 두세요)"
                title="하루 모임이면 비워 두세요"
                className={`${inputCls} ${periodErr ? errorRing : ''}`}
              />
            </div>
            {readOnly ? null : ledger.status === 'closed' ? (
              <button onClick={handleReopen} disabled={saving || shareBusy} className={`${smallBtn} bg-gray-100 dark:bg-slate-700 text-gray-700 dark:text-slate-200 hover:bg-gray-200 dark:hover:bg-slate-600`}>
                다시 열기
              </button>
            ) : (
              <button onClick={handleClose} disabled={!canSave || shareBusy} className={`${smallBtn} bg-gray-100 dark:bg-slate-700 text-gray-700 dark:text-slate-200 hover:bg-gray-200 dark:hover:bg-slate-600`}>
                정산 완료 처리
              </button>
            )}
            {!readOnly && (
              <button
                onClick={() => handleSave()}
                disabled={!canSave || !isDirty || shareBusy}
                className="hidden md:inline-flex items-center gap-1 bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white font-bold py-2 px-4 rounded-lg transition-colors text-sm"
              >
                {savedFlash && !isDirty && <Check size={16} />}
                {saveLabel}
              </button>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap text-xs">
          <span
            className={`font-medium px-1.5 py-0.5 rounded ${
              ledger.status === 'closed' ? 'bg-gray-200 dark:bg-slate-700 text-gray-600 dark:text-slate-300' : 'bg-teal-100 dark:bg-teal-900/40 text-teal-700 dark:text-teal-300'
            }`}
          >
            {ledger.status === 'closed' ? (readOnly ? '정산 완료' : '정산 완료 — 편집 잠김') : '진행 중'}
          </span>
          {readOnly && (
            <span className="font-medium px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300">
              열람 전용 — 수정은 최고 관리자와 이 모임의 총무만 가능합니다
            </span>
          )}
          {!isAdmin && isLedgerTreasurer && (
            <span className="font-medium px-1.5 py-0.5 rounded bg-teal-100 dark:bg-teal-900/40 text-teal-700 dark:text-teal-300">
              총무 — 이 모임을 편집할 수 있습니다
            </span>
          )}
          {isDirty && <span className="text-amber-600 dark:text-amber-400">● 저장하지 않은 변경</span>}
          {periodErr && <span className="text-red-600 dark:text-red-400">{periodErr}</span>}
        </div>
      </div>

      {saveError && (
        <div className="flex items-start gap-2 rounded-lg border border-red-300 dark:border-red-700 bg-red-50 dark:bg-red-900/30 px-3 py-2 text-sm text-red-700 dark:text-red-300">
          <AlertTriangle size={16} className="shrink-0 mt-0.5" />
          <span>{saveError} 지금 편집 내용은 화면에 남아 있습니다. 정산 문구 복사 등으로 옮긴 뒤 새로고침하세요.</span>
        </div>
      )}

      {issues.length > 0 && (
        <div className="rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-900/30 px-3 py-2 text-sm text-amber-800 dark:text-amber-200">
          <div className="font-bold mb-1">입력 오류 {issues.length}건 — 고칠 때까지 저장할 수 없습니다.</div>
          <ul className="list-disc pl-5 flex flex-col gap-0.5">
            {issues.map((i, k) => <li key={k}>{i.message}</li>)}
          </ul>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_22rem] gap-4 md:gap-6 items-start">
        {/* 왼쪽: 입력 */}
        <fieldset disabled={editLocked} className="min-w-0 flex flex-col gap-4 md:gap-6 border-0 p-0 m-0">
          {/* 참가자 · 지출 (components/ledger) — 편집 규칙은 utils/ledgerEdits */}
          <ParticipantsSection
            data={data}
            update={update}
            treasurerIds={treasurerIds}
            transferMode={result.transferMode}
            isAdmin={isAdmin}
            readOnly={readOnly}
            issueIds={issueIds}
            treasurerIssue={treasurerIssue}
            onOpenMemberPicker={() => setShowMemberPicker(true)}
            onOpenTreasurerPicker={() => setShowTreasurerPicker(true)}
          />

          <ExpensesSection data={data} update={update} issueIds={issueIds} totalExpense={result.summary.totalExpense} />

          {/* 정산 설정 */}
          <SectionCard title="정산 설정">
            <div className="flex flex-col gap-3 text-sm text-gray-700 dark:text-slate-300">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="text-xs font-medium text-gray-500 dark:text-slate-400 w-24">송금 방식</span>
                <label className="inline-flex items-center gap-1"><input type="radio" name="transfer" disabled={!hasTreasurer} checked={result.transferMode === 'hub'} onChange={() => update((d) => ({ ...d, transferMode: 'hub' }))} />총무 경유</label>
                <label className="inline-flex items-center gap-1"><input type="radio" name="transfer" disabled={!hasTreasurer} checked={result.transferMode === 'min'} onChange={() => update((d) => ({ ...d, transferMode: 'min' }))} />송금 건수 줄이기</label>
              </div>
              {!hasTreasurer && !needsTreasurer(data) && (
                <p className="text-xs text-gray-500 dark:text-slate-400">총무가 없는 장부는 '송금 건수 줄이기'로 계산합니다.</p>
              )}
            </div>
          </SectionCard>

          {/* 사람별 정산 */}
          <SectionCard title="사람별 정산">
            {issues.length > 0 ? (
              <p className="text-sm text-amber-700 dark:text-amber-300">입력 오류를 먼저 고치세요.</p>
            ) : (
              <div className="flex flex-col gap-2">
                {result.transferMode === 'hub' ? (
                  <p className="text-xs text-gray-500 dark:text-slate-400">
                    송금을 마친 사람은 '완료'를 체크하세요. 이후 금액이 바뀌면 차액만 송금 목록에 남습니다.
                  </p>
                ) : result.ignoredSettled ? (
                  <p className="text-xs text-amber-700 dark:text-amber-300">
                    정산 완료 기록은 '총무 경유' 방식에서만 반영됩니다. 지금 송금 목록은 완료 기록을 무시하고 계산했습니다.
                  </p>
                ) : null}
                <BalanceList
                  rows={snapshot.participants}
                  closed={ledger.status === 'closed'}
                  renderAction={(i) => {
                    const row = result.rows[i];
                    if (!row) return null;
                    if (row.isTreasurer) return null;
                    return (
                      <label className="inline-flex items-center gap-1 text-xs text-gray-600 dark:text-slate-300">
                        <input
                          type="checkbox"
                          checked={data.participants[i]?.settledAmount !== null}
                          disabled={result.transferMode !== 'hub'}
                          onChange={() => toggleSettled(i)}
                        />
                        완료
                      </label>
                    );
                  }}
                />
                {!result.balanced && (
                  <p className="text-xs text-red-600 dark:text-red-400">계산 합계가 맞지 않습니다. (버그 — 관리자에게 알려 주세요)</p>
                )}
              </div>
            )}
          </SectionCard>
        </fieldset>

        {/* 오른쪽: 결과 · 공유 */}
        <div ref={resultRef} className="flex flex-col gap-4 md:gap-6 lg:sticky lg:top-4 scroll-mt-20">
          <SectionCard title="요약">
            <SummaryGrid summary={result.summary} />
          </SectionCard>

          <SectionCard title={issues.length > 0 ? '송금 -건' : transferTitle(snapshot)}>
            {issues.length > 0 ? (
              <p className="text-sm text-amber-700 dark:text-amber-300">입력 오류를 먼저 고치세요.</p>
            ) : (
              <div className="flex flex-col gap-3">
                <TransferList transfers={snapshot.transfers} completed={snapshot.completedTransfers} />
                <input
                  type="text"
                  value={account}
                  onChange={(e) => setAccount(e.target.value)}
                  placeholder="송금 계좌 (문구에만 붙음, 저장 안 함)"
                  className={`${inputCls} text-xs`}
                />
                <textarea readOnly value={shareText} rows={6} className={`${inputCls} text-xs font-mono resize-y`} />
                <button
                  type="button"
                  onClick={() => copy('text', shareText)}
                  className={`${smallBtn} justify-center py-2 ${copied === 'text' ? 'bg-green-50 dark:bg-green-900/40 text-green-700 dark:text-green-300' : 'bg-teal-50 dark:bg-teal-900/40 text-teal-700 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/60'}`}
                >
                  {copied === 'text' ? <Check size={14} /> : <Copy size={14} />}
                  {copied === 'text' ? '복사됨!' : '정산 문구 복사'}
                </button>
              </div>
            )}
          </SectionCard>

          <SectionCard title="공개 결산 링크">
            <div className="flex flex-col gap-2 text-sm">
              <label className="inline-flex items-center gap-2 text-gray-700 dark:text-slate-300">
                <input type="checkbox" checked={ledger.shareEnabled} disabled={shareBusy || saving || readOnly} onChange={handleShareToggle} />
                링크로 결산 공개{readOnly && <span className="text-xs text-gray-400 dark:text-slate-500">(관리자만 변경)</span>}
              </label>
              <p className="text-xs text-gray-500 dark:text-slate-400">
                링크를 아는 사람은 로그인 없이 요약 · 송금 목록 · 지출 내역을 볼 수 있습니다. 메모는 공개되지 않으며,
                <b> 마지막으로 저장한 내용</b>이 보입니다.
              </p>
              <div className="flex items-center gap-1.5 min-w-0">
                <code className={`flex-1 min-w-0 truncate text-xs px-2 py-1.5 rounded bg-gray-50 dark:bg-slate-900 border border-gray-200 dark:border-slate-700 ${ledger.shareEnabled ? 'text-gray-700 dark:text-slate-300' : 'text-gray-400 dark:text-slate-500 line-through'}`}>
                  /m/{ledger.slug}
                </code>
                <button
                  type="button"
                  onClick={() => copy('link', shareUrl)}
                  disabled={!ledger.shareEnabled}
                  className={`${smallBtn} ${copied === 'link' ? 'bg-green-50 dark:bg-green-900/40 text-green-700 dark:text-green-300' : 'bg-teal-50 dark:bg-teal-900/40 text-teal-700 dark:text-teal-300 hover:bg-teal-100'}`}
                >
                  {copied === 'link' ? '복사됨!' : '복사'}
                </button>
                {!readOnly && (
                  <button
                    type="button"
                    onClick={handleRegenerate}
                    disabled={shareBusy || saving}
                    title="링크 재발급"
                    className={`${smallBtn} bg-yellow-50 dark:bg-yellow-900/40 text-yellow-700 dark:text-yellow-300 hover:bg-yellow-100`}
                  >
                    <RefreshCw size={14} />
                  </button>
                )}
              </div>
              {ledger.shareEnabled && isDirty && (
                <p className="text-xs text-amber-600 dark:text-amber-400">저장하지 않은 변경은 공개 페이지에 아직 반영되지 않았습니다.</p>
              )}
            </div>
          </SectionCard>
        </div>
      </div>

      {/* 모바일 하단 바: 요약 + 저장 */}
      <div className="md:hidden fixed inset-x-0 bottom-0 z-30 flex items-center gap-3 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] bg-white/95 dark:bg-slate-800/95 backdrop-blur border-t border-gray-200 dark:border-slate-700 shadow-[0_-2px_8px_rgba(0,0,0,0.08)]">
        <button
          type="button"
          onClick={() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
          className="flex-1 min-w-0 text-left"
        >
          <div className="text-[11px] text-gray-500 dark:text-slate-400">
            {issues.length > 0 ? `입력 오류 ${issues.length}건` : `송금 ${result.transfers.length}건 보기`}
          </div>
          <div className="text-sm font-bold text-gray-800 dark:text-slate-100 truncate tabular-nums">
            {summaryText(result.summary)}
          </div>
        </button>
        {!readOnly && (
          <button
            type="button"
            onClick={() => handleSave()}
            disabled={!canSave || !isDirty || shareBusy}
            className="shrink-0 inline-flex items-center gap-1 bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white font-bold py-2 px-4 rounded-lg transition-colors text-sm"
          >
            {savedFlash && !isDirty && <Check size={16} />}
            {isDirty && !saving ? '● 저장' : saveLabel}
          </button>
        )}
      </div>

      {showTreasurerPicker && (
        <MemberPickerModal
          treasurers
          title="총무 지정"
          initialSelected={treasurerIds}
          nameOf={(uid) => data.participants.find((p) => p.userId === uid)?.name ?? '(알 수 없음)'}
          addedUserIds={new Set()}
          onClose={() => setShowTreasurerPicker(false)}
          onAdd={applyTreasurers}
        />
      )}
      {showMemberPicker && (
        <MemberPickerModal
          addedUserIds={new Set(data.participants.map((p) => p.userId).filter((x): x is string => !!x))}
          onClose={() => setShowMemberPicker(false)}
          onAdd={addMembers}
        />
      )}
    </div>
  );
}
