import type { MaterialInfo } from '../utils/materialInfo';

interface Props {
  info: MaterialInfo;
  /** 주 수치 (필요량 또는 부족량) */
  primary: number;
  /** 보조 수치 (보유량 등) — 작게 표시 */
  secondary?: { label: string; value: number };
  /** 부족 상태 강조 */
  deficit?: boolean;
  /**
   * 출처 분해 — `gear` 는 애장품만이 아니라 인연 외 모든 육성 수요(레벨 · 무기 · 장비 · 스킬 · 잠재 · 애장품),
   * `bond` 는 인연 권장 선물. 둘 다 > 0 일 때 hover 툴팁 + 시각 마커
   */
  breakdown?: { gear: number; bond: number };
}

export default function MaterialCell({ info, primary, secondary, deficit, breakdown }: Props) {
  const hasBondMix = (breakdown?.bond ?? 0) > 0 && (breakdown?.gear ?? 0) > 0;
  const tooltip = breakdown
    ? `${info.name}\n  육성:   ${breakdown.gear.toLocaleString()}\n  인연:   ${breakdown.bond.toLocaleString()}\n  합계:   ${(breakdown.gear + breakdown.bond).toLocaleString()}`
    : undefined;

  return (
    <div
      title={tooltip}
      className={`flex items-center gap-2 p-2 rounded-lg border ${
        deficit
          ? 'border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/20'
          : 'border-gray-200 dark:border-slate-700 bg-gray-50 dark:bg-slate-900'
      }`}
    >
      {info.iconUrl ? (
        <img
          src={info.iconUrl}
          alt={info.name}
          className="w-10 h-10 rounded object-cover shrink-0"
        />
      ) : (
        <div className="w-10 h-10 rounded bg-gray-200 dark:bg-slate-700 flex items-center justify-center text-[10px] text-gray-500 dark:text-slate-400 shrink-0">
          {info.isSynthetic ? '₩' : '?'}
        </div>
      )}
      <div className="flex-1 min-w-0">
        <div className="text-xs font-medium text-gray-700 dark:text-slate-300 truncate flex items-center gap-1">
          <span className="truncate">{info.name}</span>
          {hasBondMix && (
            <span
              className="shrink-0 text-[9px] font-bold text-pink-600 dark:text-pink-400 bg-pink-100 dark:bg-pink-900/40 rounded px-1 py-0.5"
              aria-label="육성 + 인연 공용"
            >
              인연
            </span>
          )}
        </div>
        <div className={`text-sm font-bold ${deficit ? 'text-red-700 dark:text-red-300' : 'text-gray-900 dark:text-slate-100'}`}>
          {primary.toLocaleString()}
        </div>
        {secondary && (
          <div className="text-[10px] text-gray-500 dark:text-slate-400">
            {secondary.label}: {secondary.value.toLocaleString()}
          </div>
        )}
      </div>
    </div>
  );
}
