import { useEffect, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { LocalPlannerRepository } from '@/repositories/localPlannerRepository';

/**
 * 브라우저(로컬)에 저장된 플래너 데이터가 손상돼 읽지 못했을 때의 안내.
 * 원본은 지우지 않고 다른 키로 옮겨 두었으므로(localPlannerRepository.readState) 그 위치를 알려 준다.
 */
export default function LocalDataNoticeBanner() {
  const [backupKey, setBackupKey] = useState<string | null>(() => LocalPlannerRepository.getCorruptBackupKey());

  useEffect(() => {
    // 마운트 전에 이미 감지됐을 수도 있으므로 현재 값도 한 번 반영
    setBackupKey(LocalPlannerRepository.getCorruptBackupKey());
    return LocalPlannerRepository.subscribeCorruption(setBackupKey);
  }, []);

  if (!backupKey) return null;

  return (
    <div className="bg-red-50 dark:bg-red-900/30 border-b border-red-200 dark:border-red-800 px-4 py-2.5">
      <div className="max-w-7xl mx-auto flex items-start gap-3 text-sm">
        <AlertTriangle size={16} className="text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
        <span className="flex-1 text-red-900 dark:text-red-100">
          이 브라우저에 저장된 플래너 데이터가 손상되어 읽지 못했습니다. 원본은 지우지 않고{' '}
          <code className="font-mono text-xs bg-red-100 dark:bg-red-900/50 px-1 rounded">{backupKey}</code> 에 보관했습니다.
          백업 파일이 있으면 플래너의 가져오기로 복구할 수 있습니다.
        </span>
        <button
          onClick={() => LocalPlannerRepository.dismissCorruptNotice()}
          className="p-1 rounded-md text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-800/50 shrink-0"
          aria-label="안내 닫기"
        >
          <X size={16} />
        </button>
      </div>
    </div>
  );
}
