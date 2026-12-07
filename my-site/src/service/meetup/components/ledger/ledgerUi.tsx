// 모임 장부 편집 화면 공통 조각 — 페이지와 섹션 컴포넌트가 같이 쓴다 (모임 회계는 teal 색 계열).

/** 장부 입력칸 (teal 포커스 · fieldset 잠금 시 흐리게) */
export const inputCls =
  'p-2 border border-gray-300 dark:border-slate-600 rounded-lg bg-white dark:bg-slate-700 dark:text-slate-100 text-sm focus:ring-2 focus:ring-teal-500 focus:outline-none disabled:opacity-60';
/** 검증 오류가 있는 행 */
export const errorRing = 'ring-2 ring-red-400 dark:ring-red-500';
/** 작은 버튼 공통 모양 (색은 따로) */
export const smallBtn =
  'inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors disabled:opacity-50';

/** 이벤트 참석 칩 — 참가자 행(이벤트 이름)과 지출 카드(참가자 이름) 양쪽에서 쓴다. 누르면 참석 ↔ 불참 */
export function AttendanceChip({ on, label, onToggle }: { on: boolean; label: string; onToggle: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onToggle}
      title={on ? '누르면 불참으로' : '누르면 참석으로'}
      className={`px-2 py-0.5 rounded-full text-xs border transition-colors ${
        on
          ? 'bg-teal-600 border-teal-600 text-white'
          : 'bg-white dark:bg-slate-800 border-gray-300 dark:border-slate-600 text-gray-400 dark:text-slate-500 line-through'
      }`}
    >
      {label}
    </button>
  );
}
