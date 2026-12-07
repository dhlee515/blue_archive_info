import type { ReactNode } from 'react';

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
