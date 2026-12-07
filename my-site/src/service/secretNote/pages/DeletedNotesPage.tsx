import { useState } from 'react';
import { Link } from 'react-router';
import { SecretNoteRepository } from '@/repositories/secretNoteRepository';
import { useAsyncData } from '@/hooks/useAsyncData';
import { ErrorState, LoadingState } from '@/components/ui/PageStatus';
import { TypeBadge } from '../plugins/TypeBadge';
import { AppError } from '@/utils/AppError';

export default function DeletedNotesPage() {
  const { data, loading, error, reload, setData } = useAsyncData(() => SecretNoteRepository.getDeletedNotes(), []);
  const notes = data ?? [];
  const [restoringId, setRestoringId] = useState<string | null>(null);

  const handleRestore = async (id: string) => {
    setRestoringId(id);
    try {
      await SecretNoteRepository.restoreNote(id);
      setData((prev) => prev?.filter((n) => n.id !== id));
    } catch (error) {
      console.error('Failed to restore note:', error);
      alert(error instanceof AppError && error.code === 'NOT_FOUND' ? error.message : '복원에 실패했습니다.');
    } finally {
      setRestoringId(null);
    }
  };

  if (loading) {
    return <LoadingState />;
  }

  if (error) {
    return <ErrorState error={error} fallback="삭제된 비밀 노트를 불러오지 못했습니다." onRetry={reload} />;
  }

  return (
    <div className="max-w-4xl mx-auto">
      <Link to="/admin/notes" className="text-sm text-blue-600 dark:text-blue-400 hover:underline mb-4 inline-block">
        ← 비밀 노트 관리로
      </Link>

      <h1 className="text-3xl font-extrabold text-blue-900 dark:text-blue-300 mb-6 tracking-tight">삭제된 비밀 노트</h1>

      {notes.length > 0 ? (
        <div className="flex flex-col">
          {notes.map((note) => (
            <div
              key={note.id}
              className="flex items-center gap-3 px-4 py-3 bg-gray-50 dark:bg-slate-900 border-b border-gray-200 dark:border-slate-700 last:border-b-0"
            >
              <TypeBadge noteType={note.noteType} />
              <span className="font-medium text-gray-400 dark:text-slate-400 flex-1 truncate line-through">
                {note.title}
              </span>
              <span className="text-xs text-gray-400 dark:text-slate-400 font-mono truncate hidden md:inline">
                /n/{note.slug}
              </span>
              <span className="text-xs text-gray-400 dark:text-slate-400 whitespace-nowrap">
                {new Date(note.updatedAt).toLocaleString('ko-KR', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}
              </span>
              <button
                onClick={() => handleRestore(note.id)}
                disabled={restoringId === note.id}
                className="px-3 py-1 bg-green-50 dark:bg-green-900/40 hover:bg-green-100 dark:hover:bg-green-900/50 text-green-600 dark:text-green-400 text-xs font-medium rounded transition-colors disabled:opacity-50 ml-2"
              >
                {restoringId === note.id ? '복원 중' : '복원'}
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="text-center py-12 text-gray-400 dark:text-slate-400 border border-dashed border-gray-300 dark:border-slate-600 rounded-lg">
          삭제된 비밀 노트가 없습니다.
        </div>
      )}
    </div>
  );
}
