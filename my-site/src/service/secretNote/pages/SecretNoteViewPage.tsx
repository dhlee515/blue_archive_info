import { useEffect, useMemo } from 'react';
import { useParams, Link } from 'react-router';
import { SecretNoteRepository } from '@/repositories/secretNoteRepository';
import { useAsyncData } from '@/hooks/useAsyncData';
import { ErrorState, LoadingState } from '@/components/ui/PageStatus';
import { getPlugin } from '../plugins/registry';

export default function SecretNoteViewPage() {
  const { slug } = useParams<{ slug: string }>();
  // 없는 · 삭제된 노트는 null (찾을 수 없음), 불러오기 실패는 error — 예전에는 네트워크 오류도 "존재하지 않는 페이지" 로 보였다
  const { data: note, loading, error, reload } = useAsyncData(
    () => SecretNoteRepository.getNoteBySlug(slug ?? ''),
    [slug],
  );

  // 불러온 노트당 한 번 — rules codec 은 예전 노트의 빠진 id 를 새로 만들어 채우므로 렌더마다 부르면 key 가 바뀐다
  const content = useMemo(() => {
    if (!note) return null;
    const plugin = getPlugin(note.noteType);
    return { Viewer: plugin.Viewer, data: plugin.deserialize({ content: note.content, structuredData: note.structuredData }) };
  }, [note]);

  // 검색엔진 인덱싱 방지
  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    return () => {
      document.head.removeChild(meta);
    };
  }, []);

  if (loading) {
    return <LoadingState />;
  }

  if (error) {
    return <ErrorState error={error} fallback="노트를 불러오지 못했습니다." onRetry={reload} />;
  }

  if (!note || !content) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-400 dark:text-slate-400 mb-4">존재하지 않거나 삭제된 페이지입니다.</p>
        <Link to="/" className="text-blue-600 dark:text-blue-400 hover:underline">홈으로 돌아가기</Link>
      </div>
    );
  }

  const { Viewer, data } = content;
  return <Viewer data={data} title={note.title} createdAt={note.createdAt} updatedAt={note.updatedAt} />;
}
