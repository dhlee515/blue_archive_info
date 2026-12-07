import type { ReactNode } from 'react';
import { errorMessage } from '@/utils/AppError';

/** 데이터를 불러오는 동안의 안내 (여러 화면에 같은 마크업이 복사되어 있던 것) */
export function LoadingState({ message = '데이터를 불러오는 중...' }: { message?: string }) {
  return <div className="text-center py-12 text-gray-400 dark:text-slate-400">{message}</div>;
}

/** 목록이 비었을 때 점선 상자 */
export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <div className="text-center py-12 text-gray-400 dark:text-slate-400 border border-dashed border-gray-300 dark:border-slate-600 rounded-lg">
      {children}
    </div>
  );
}

/**
 * 불러오기 실패 — "없음" 과 구분해서 보여 주고 다시 시도하게 한다 (useAsyncData 의 error · reload).
 * 문구는 repository 의 AppError 메시지, 그 밖의 오류면 fallback. 오프라인이면 연결 확인을 덧붙인다.
 */
export function ErrorState({
  error,
  fallback = '데이터를 불러오지 못했습니다.',
  onRetry,
}: {
  error: unknown;
  fallback?: string;
  onRetry?: () => void;
}) {
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  return (
    <div role="alert" className="text-center py-12 flex flex-col items-center gap-3">
      <p className="text-red-600 dark:text-red-400">
        {errorMessage(error, fallback)}
        {offline && <span className="block text-sm mt-1 text-gray-500 dark:text-slate-400">인터넷 연결을 확인해 주세요.</span>}
      </p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="px-4 py-2 rounded-lg text-sm font-medium bg-gray-100 dark:bg-slate-700 hover:bg-gray-200 dark:hover:bg-slate-600 text-gray-700 dark:text-slate-300 transition-colors"
        >
          다시 시도
        </button>
      )}
    </div>
  );
}
