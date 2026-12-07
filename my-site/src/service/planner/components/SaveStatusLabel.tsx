import { Check, Loader2 } from 'lucide-react';
import type { SaveStatus } from '../hooks/useManualSave';

/** 저장 버튼 옆 상태 — 저장 중 / 저장됨(2초) / 저장 안 됨 */
export default function SaveStatusLabel({ status, isDirty }: { status: SaveStatus; isDirty: boolean }) {
  if (status === 'saving') {
    return (
      <span className="flex items-center gap-1 text-xs text-gray-500 dark:text-slate-400">
        <Loader2 size={14} className="animate-spin" />
        저장 중
      </span>
    );
  }
  if (status === 'saved') {
    return (
      <span className="flex items-center gap-1 text-xs text-green-600 dark:text-green-400">
        <Check size={14} />
        저장됨
      </span>
    );
  }
  if (isDirty) {
    return (
      <span className="text-xs font-medium text-amber-600 dark:text-amber-400">
        저장 안 됨
      </span>
    );
  }
  return null;
}
