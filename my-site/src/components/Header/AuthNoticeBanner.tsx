import { AlertTriangle, X } from 'lucide-react';
import { useAuthStore } from '@/stores/authStore';

/** 로그인 상태 안내 (프로필을 못 읽음 · 비활성 계정이라 로그아웃됨) — authStore.authNotice 가 있을 때만 */
export default function AuthNoticeBanner() {
  const notice = useAuthStore((s) => s.authNotice);
  const dismiss = useAuthStore((s) => s.dismissAuthNotice);
  if (!notice) return null;

  return (
    <div className="bg-amber-50 dark:bg-amber-900/30 border-b border-amber-200 dark:border-amber-800 px-4 py-2.5">
      <div className="max-w-7xl mx-auto flex items-center gap-3 text-sm">
        <AlertTriangle size={16} className="text-amber-600 dark:text-amber-400 shrink-0" />
        <span className="flex-1 text-amber-900 dark:text-amber-100">{notice}</span>
        <button
          onClick={dismiss}
          className="p-1 rounded-md text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-800/50 shrink-0"
          aria-label="안내 닫기"
        >
          <X size={16} />
        </button>
      </div>
    </div>
  );
}
