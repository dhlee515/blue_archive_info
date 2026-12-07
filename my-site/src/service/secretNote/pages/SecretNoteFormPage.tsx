import { Suspense, useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router';
import type { NoteType, SecretNoteFormData } from '@/types/secretNote';
import { SecretNoteRepository } from '@/repositories/secretNoteRepository';
import { useAuthStore } from '@/stores/authStore';
import { getPlugin, ALL_PLUGINS } from '../plugins/registry';
import { AppError } from '@/utils/AppError';
import { DISCARD_UNSAVED_STATE, useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard';

/** 미저장 판정용 — 폼 값 전체를 문자열 하나로 */
const formSnapshot = (title: string, slug: string, noteType: NoteType, pluginData: unknown): string =>
  JSON.stringify([title, slug, noteType, pluginData]);

export default function SecretNoteFormPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const isEdit = Boolean(id);
  const user = useAuthStore((s) => s.user);

  const [title, setTitle] = useState('');
  const [customSlug, setCustomSlug] = useState('');
  /** 수정 시 불러온 슬러그 — 바뀌었을 때만 저장에 보낸다 */
  const [originalSlug, setOriginalSlug] = useState('');
  /** 수정 시 불러온 updated_at — 저장할 때 잠금 토큰 (그 사이 다른 사람이 고쳤으면 저장 거부) */
  const [loadedUpdatedAt, setLoadedUpdatedAt] = useState('');
  const [noteType, setNoteType] = useState<NoteType>('free');
  const [pluginData, setPluginData] = useState<unknown>(() => getPlugin('free').createEmpty());
  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(isEdit);

  // 미저장 판정 — 불러온 직후(새 노트는 빈 값)의 제목 · 슬러그 · 타입 · 내용과 비교. 불러오기 전에는 null
  const current = useMemo(() => formSnapshot(title, customSlug, noteType, pluginData), [title, customSlug, noteType, pluginData]);
  const [baseline, setBaseline] = useState<string | null>(() => (isEdit ? null : current));
  const isDirty = baseline !== null && current !== baseline;
  // 작성 중인 노트가 있으면 새로고침 · 탭 닫기 · 앱 안 이동(사이드바 · 취소 버튼 포함)을 확인
  useUnsavedChangesGuard(isDirty);

  useEffect(() => {
    async function fetchData() {
      if (!id) return;
      try {
        const note = await SecretNoteRepository.getNoteById(id);
        setTitle(note.title);
        setCustomSlug(note.slug);
        setOriginalSlug(note.slug);
        setLoadedUpdatedAt(note.updatedAt);
        setNoteType(note.noteType);
        const loaded = getPlugin(note.noteType).deserialize({
          content: note.content,
          structuredData: note.structuredData,
        });
        setPluginData(loaded);
        setBaseline(formSnapshot(note.title, note.slug, note.noteType, loaded));
      } catch (error) {
        console.error('Failed to fetch secret note:', error);
        navigate('/admin/notes');
      } finally {
        setInitialLoading(false);
      }
    }
    fetchData();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // 슬러그: 새 노트는 입력했을 때, 수정은 불러온 값에서 바꿨을 때만 보낸다 (비우면 새 노트는 자동 생성 · 수정은 기존 유지)
  const trimmedSlug = customSlug.trim();
  const slugToSend = trimmedSlug && trimmedSlug !== originalSlug ? trimmedSlug : undefined;
  const slugError = slugToSend ? SecretNoteRepository.validateCustomSlug(slugToSend) : null;

  const handleSubmit = async () => {
    if (!title.trim() || slugError) return;
    setLoading(true);

    try {
      if (!user) throw new Error('로그인이 필요합니다.');
      const formData: SecretNoteFormData = {
        title,
        noteType,
        pluginData,
        customSlug: slugToSend,
      };

      if (isEdit && id) {
        await SecretNoteRepository.updateNote(id, formData, loadedUpdatedAt);
      } else {
        await SecretNoteRepository.createNote(formData, user.id);
      }
      // 저장한 뒤의 이동은 이탈 경고를 거치지 않는다 (이 시점의 isDirty 는 아직 true)
      navigate('/admin/notes', { state: DISCARD_UNSAVED_STATE });
    } catch (error) {
      console.error('Failed to save secret note:', error);
      // 슬러그 형식 · 중복, 다른 사람이 먼저 수정(CONFLICT), 삭제됨(NOT_FOUND) 은 원인을 알려 준다.
      // 화면은 그대로 두므로 작성 중인 내용은 남아 있다.
      const explain = error instanceof AppError
        && (error.code === 'VALIDATION' || error.code === 'CONFLICT' || error.code === 'NOT_FOUND');
      alert(explain ? error.message : '저장에 실패했습니다.');
    } finally {
      setLoading(false);
    }
  };

  const handleTypeChange = (newType: NoteType) => {
    if (newType === noteType) return;
    const currentJson = JSON.stringify(pluginData);
    const emptyJson = JSON.stringify(getPlugin(noteType).createEmpty());
    if (currentJson !== emptyJson) {
      if (!confirm('작성 중인 내용이 초기화됩니다. 전환하시겠습니까?')) return;
    }
    setNoteType(newType);
    setPluginData(getPlugin(newType).createEmpty());
  };

  if (initialLoading) {
    return <div className="text-center py-12 text-gray-400 dark:text-slate-400">데이터를 불러오는 중...</div>;
  }

  const plugin = getPlugin(noteType);
  const Editor = plugin.Editor;

  return (
    <div className="max-w-3xl mx-auto">
      <div className="flex flex-col md:flex-row md:justify-between md:items-end gap-3 mb-6">
        <h1 className="text-3xl font-extrabold text-blue-900 dark:text-blue-300 tracking-tight">
          비밀 노트 {isEdit ? '수정' : '작성'}
        </h1>
        <div className="flex gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleSubmit}
            disabled={loading || !title.trim() || slugError !== null}
            className="bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 dark:disabled:bg-indigo-800 text-white font-bold py-1.5 px-3 md:py-2 md:px-4 rounded-lg transition-colors text-xs md:text-sm"
          >
            {loading ? '저장 중...' : isEdit ? '수정하기' : '작성하기'}
          </button>
          <button
            type="button"
            onClick={() => navigate('/admin/notes')}
            className="bg-gray-100 dark:bg-slate-700 hover:bg-gray-200 dark:hover:bg-slate-600 text-gray-700 dark:text-slate-300 font-medium py-1.5 px-3 md:py-2 md:px-4 rounded-lg transition-colors text-xs md:text-sm"
          >
            취소
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-800 rounded-xl shadow-sm dark:shadow-none border border-gray-200 dark:border-slate-700 p-4 md:p-6 flex flex-col gap-4 md:gap-5">
        {ALL_PLUGINS.length > 1 && (
          <div>
            <label className="block text-sm font-bold text-gray-700 dark:text-slate-300 mb-2">타입</label>
            <div className="inline-flex gap-1 p-1 bg-gray-100 dark:bg-slate-700 rounded-lg">
              {ALL_PLUGINS.map((p) => {
                const selected = p.type === noteType;
                return (
                  <button
                    key={p.type}
                    type="button"
                    onClick={() => handleTypeChange(p.type)}
                    className={`px-3 py-1.5 text-xs md:text-sm font-medium rounded-md transition-colors ${
                      selected
                        ? 'bg-indigo-600 text-white'
                        : 'text-gray-600 dark:text-slate-400 hover:bg-gray-200 dark:hover:bg-slate-600'
                    }`}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div>
          <label className="block text-sm font-bold text-gray-700 dark:text-slate-300 mb-2">제목</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="w-full p-2.5 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none bg-white dark:bg-slate-700 dark:text-slate-100"
            placeholder="비밀 노트 제목을 입력하세요"
          />
        </div>

        <div>
          <label className="block text-sm font-bold text-gray-700 dark:text-slate-300 mb-2">
            커스텀 슬러그 <span className="text-gray-400 dark:text-slate-400 font-normal text-xs">(선택)</span>
          </label>
          <input
            type="text"
            value={customSlug}
            onChange={(e) => setCustomSlug(e.target.value)}
            className={`w-full p-2.5 border rounded-lg focus:ring-2 focus:ring-indigo-500 focus:outline-none bg-white dark:bg-slate-700 dark:text-slate-100 font-mono text-sm ${
              slugError ? 'border-red-400 dark:border-red-600' : 'border-gray-300 dark:border-slate-600'
            }`}
            placeholder={isEdit ? '비우면 기존 주소를 유지합니다' : '비우면 자동 생성됩니다'}
          />
          {slugError ? (
            <p className="text-xs text-red-600 dark:text-red-400 mt-1">{slugError}</p>
          ) : (
            <p className="text-xs text-gray-400 dark:text-slate-400 mt-1 font-mono">
              공개 URL: /n/{trimmedSlug || (isEdit ? originalSlug : '<자동 생성>')}
            </p>
          )}
          {isEdit && slugToSend && !slugError && (
            <p className="text-xs text-amber-600 dark:text-amber-400 mt-1">저장하면 기존 주소(/n/{originalSlug})는 더 이상 열리지 않습니다.</p>
          )}
        </div>

        <div>
          <label className="block text-sm font-bold text-gray-700 dark:text-slate-300 mb-2">본문</label>
          {/* 편집기는 지연 로딩 — 도착 전에는 이 자리만 안내 (바깥 라우트 Suspense 로 화면 전체가 바뀌지 않게) */}
          <Suspense fallback={<div className="py-12 text-center text-sm text-gray-400 dark:text-slate-400">편집기를 불러오는 중...</div>}>
            <Editor value={pluginData} onChange={setPluginData} />
          </Suspense>
        </div>
      </div>
    </div>
  );
}
