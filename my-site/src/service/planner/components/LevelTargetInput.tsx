import type { LevelRange } from '@/types/planner';
import { STUDENT_MAX_LEVEL } from '../utils/tables/studentExp';
import NumberInput from '@/components/form/NumberInput';

interface Props {
  value: LevelRange;
  onChange: (value: LevelRange) => void;
}

/**
 * 슬라이더는 바로 확정되므로 현재 ↔ 목표를 즉시 맞추고,
 * 숫자 칸은 입력 중 중간 값("90" 의 "9")으로 상대 칸이 바뀌지 않게 자기 값만 바꾼 뒤 확정(onCommit) 때 맞춘다.
 */
export default function LevelTargetInput({ value, onChange }: Props) {
  const clamp = (n: number) => Math.max(1, Math.min(STUDENT_MAX_LEVEL, n || 1));

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
      <div>
        <label className="block text-xs font-bold text-gray-600 dark:text-slate-400 mb-1">
          현재 레벨 <span className="font-normal text-gray-400">/ {STUDENT_MAX_LEVEL}</span>
        </label>
        <div className="flex items-center gap-2">
          <input
            type="range"
            min={1}
            max={STUDENT_MAX_LEVEL}
            value={value.current}
            onChange={(e) => {
              const current = clamp(Number(e.target.value));
              onChange({ current, target: Math.max(current, value.target) });
            }}
            className="flex-1 min-w-0 accent-blue-500 cursor-pointer"
          />
          <NumberInput
            min={1}
            max={STUDENT_MAX_LEVEL}
            value={value.current}
            onChange={(n) => onChange({ current: clamp(n), target: value.target })}
            onCommit={(n) => {
              const current = clamp(n);
              if (value.target < current) onChange({ current, target: current });
            }}
            className="w-16 p-1.5 text-sm border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none dark:bg-slate-700 dark:text-slate-100 text-center"
          />
        </div>
      </div>
      <div>
        <label className="block text-xs font-bold text-gray-600 dark:text-slate-400 mb-1">
          목표 레벨 <span className="font-normal text-gray-400">/ {STUDENT_MAX_LEVEL}</span>
        </label>
        <div className="flex items-center gap-2">
          <input
            type="range"
            min={1}
            max={STUDENT_MAX_LEVEL}
            value={value.target}
            onChange={(e) => {
              const target = clamp(Number(e.target.value));
              onChange({ current: Math.min(value.current, target), target });
            }}
            className="flex-1 min-w-0 accent-blue-500 cursor-pointer"
          />
          <NumberInput
            min={1}
            max={STUDENT_MAX_LEVEL}
            value={value.target}
            onChange={(n) => onChange({ current: value.current, target: clamp(n) })}
            onCommit={(n) => {
              const target = clamp(n);
              if (value.current > target) onChange({ current: target, target });
            }}
            className="w-16 p-1.5 text-sm border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none dark:bg-slate-700 dark:text-slate-100 text-center"
          />
        </div>
      </div>
    </div>
  );
}
