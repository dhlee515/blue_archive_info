import { useParams, Link } from 'react-router';
import type { GuideLogAction } from '@/types/guide';
import { GuideRepository } from '@/repositories/guideRepository';
import { useAsyncData } from '@/hooks/useAsyncData';
import { ErrorState, LoadingState } from '@/components/ui/PageStatus';
import { nullIfNotFound } from '@/utils/AppError';

const ACTION_LABELS: Record<GuideLogAction, string> = {
  create: '생성',
  update: '수정',
  delete: '삭제',
  restore: '복원',
};

const ACTION_COLORS: Record<GuideLogAction, string> = {
  create: 'bg-green-50 text-green-700 dark:bg-green-900/40 dark:text-green-300',
  update: 'bg-blue-50 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
  delete: 'bg-red-50 text-red-700 dark:bg-red-900/40 dark:text-red-300',
  restore: 'bg-purple-50 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300',
};

export default function GuideLogPage() {
  const { id } = useParams<{ id: string }>();
  const { data, loading, error, reload } = useAsyncData(async () => {
    const [logs, guide] = await Promise.all([
      GuideRepository.getLogsByGuideId(id ?? ''),
      // 글을 읽지 못하면(권한 · 실제 삭제) null — 이력은 그대로 보여 준다. 네트워크 오류는 불러오기 실패
      nullIfNotFound(GuideRepository.getGuideById(id ?? '')),
    ]);
    return { logs, guide };
  }, [id]);

  const logs = data?.logs ?? [];
  const guide = data?.guide ?? null;
  const guideTitle = guide?.title ?? '';
  /** 글이 soft delete 됨 (제목은 그대로 보여 줌) — getGuideById 는 삭제된 글도 돌려준다 */
  const isDeleted = guide !== null && guide.deletedAt !== null;
  /** 글 자체를 읽지 못함 (권한 · 실제 삭제) */
  const notFound = guide === null;
  const isInternal = guide?.isInternal ?? false;

  if (loading) {
    return <LoadingState />;
  }

  if (error) {
    return <ErrorState error={error} fallback="수정 이력을 불러오지 못했습니다." onRetry={reload} />;
  }

  return (
    <div className="max-w-3xl mx-auto">
      <Link
        to={isInternal ? '/admin/notices' : '/guide'}
        className="text-sm text-blue-600 dark:text-blue-400 hover:underline mb-4 inline-block"
      >
        {isInternal ? '← 내부 공지 목록으로' : '← 정보글 목록으로'}
      </Link>

      <h1 className="text-3xl font-extrabold text-blue-900 dark:text-blue-300 mb-2 tracking-tight">수정 이력</h1>
      <p className="text-gray-500 dark:text-slate-300 mb-6 flex items-center gap-2">
        {notFound ? (
          <span className="text-red-500 dark:text-red-400">글을 찾을 수 없습니다</span>
        ) : (
          <>
            <span>{guideTitle}</span>
            {isDeleted && (
              <span className="text-xs px-1.5 py-0.5 rounded bg-red-50 dark:bg-red-900/40 text-red-600 dark:text-red-400 font-medium">
                삭제된 글
              </span>
            )}
          </>
        )}
      </p>

      {logs.length > 0 ? (
        <div className="bg-white dark:bg-slate-800 rounded-xl shadow-sm border border-gray-200 dark:border-slate-700 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 dark:bg-slate-700 border-b border-gray-200 dark:border-slate-700">
                <tr>
                  <th className="text-left px-4 py-3 font-bold text-gray-600 dark:text-slate-400">작업</th>
                  <th className="text-left px-4 py-3 font-bold text-gray-600 dark:text-slate-400">작업자</th>
                  <th className="text-left px-4 py-3 font-bold text-gray-600 dark:text-slate-400">일시</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log, idx) => (
                  <tr key={log.id} className={idx % 2 === 0 ? 'bg-white dark:bg-slate-800' : 'bg-gray-50 dark:bg-slate-800/70'}>
                    <td className="px-4 py-2.5">
                      <span className={`text-xs px-2 py-0.5 rounded font-medium ${ACTION_COLORS[log.action] ?? 'bg-gray-100 text-gray-600 dark:bg-slate-700 dark:text-slate-300'}`}>
                        {ACTION_LABELS[log.action] ?? log.action}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 font-medium text-gray-800 dark:text-slate-200">{log.editorNickname}</td>
                    <td className="px-4 py-2.5 text-gray-500 dark:text-slate-300">
                      {new Date(log.createdAt).toLocaleString('ko-KR', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="text-center py-12 text-gray-400 dark:text-slate-400 border border-dashed border-gray-300 dark:border-slate-600 rounded-lg">
          기록된 로그가 없습니다.
        </div>
      )}
    </div>
  );
}
