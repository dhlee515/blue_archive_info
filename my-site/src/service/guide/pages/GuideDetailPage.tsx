import { useState, useEffect } from 'react';
import { useParams, useNavigate, useLocation, Link } from 'react-router';
import type { Guide, Category } from '@/types/guide';
import { GuideRepository } from '@/repositories/guideRepository';
import { CategoryRepository } from '@/repositories/categoryRepository';
import { InternalCategoryRepository } from '@/repositories/internalCategoryRepository';
import { useAuthStore, useCanEdit } from '@/stores/authStore';
import { canEditRole } from '@/utils/roles';
import { sanitizeHtml } from '@/utils/sanitizeHtml';
import '@/styles/editor.css';

export default function GuideDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const user = useAuthStore((s) => s.user);
  const isAuthLoading = useAuthStore((s) => s.isLoading);
  const canEdit = useCanEdit();

  const [guide, setGuide] = useState<Guide | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);

  // "목록으로" 의 돌아갈 경로. navigate state.from 으로 referrer 전달 (예: /admin/notices).
  // 직접 URL 진입이나 새로고침이면 state 가 없어서 /guide fallback.
  const fromState = (location.state as { from?: string } | null)?.from;
  const backTo = fromState ?? '/guide';

  useEffect(() => {
    if (isAuthLoading) return;
    async function fetchData() {
      try {
        if (!id) return;
        const guideData = await GuideRepository.getGuideById(id);
        // 내부 공지는 editor/admin만 접근 가능
        if (guideData.isInternal) {
          if (!canEditRole(user?.role)) {
            if (!user) {
              const redirect = encodeURIComponent(location.pathname + location.search);
              navigate(`/login?redirect=${redirect}`, { replace: true });
            } else {
              navigate('/guide', { replace: true });
            }
            return;
          }
        }
        // 내부 공지는 카테고리가 internal_categories 에 있다 (예전에는 공개 카테고리만 불러와 이름이 비었다)
        const cats = guideData.isInternal
          ? await InternalCategoryRepository.getCategories()
          : await CategoryRepository.getCategories();
        setGuide(guideData);
        setCategories(cats);
      } catch (error) {
        console.error('Failed to fetch guide:', error);
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, [id, isAuthLoading, user, location.pathname, location.search, navigate]);

  const handleDelete = async () => {
    if (!guide || !user || !confirm('정말 삭제하시겠습니까?')) return;

    setDeleting(true);
    try {
      await GuideRepository.deleteGuide(guide.id, user.id);
      // 내부 공지는 내부 공지 목록으로
      navigate(guide.isInternal ? '/admin/notices' : '/guide');
    } catch (error) {
      console.error('Failed to delete guide:', error);
      alert('삭제에 실패했습니다.');
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return <div className="text-center py-12 text-gray-400 dark:text-slate-400">데이터를 불러오는 중...</div>;
  }

  if (!guide) {
    // 내부 공지 · 삭제된 글은 서버(RLS)가 부관리자 이상에게만 돌려주므로, 비로그인이면 "없음" 과 구분할 수 없다
    const loginTo = `/login?redirect=${encodeURIComponent(location.pathname + location.search)}`;
    return (
      <div className="text-center py-12">
        <p className="text-gray-400 dark:text-slate-400 mb-4">정보글을 찾을 수 없습니다.</p>
        {!user && (
          <p className="text-sm text-gray-500 dark:text-slate-400 mb-4">
            내부 공지라면{' '}
            <Link to={loginTo} className="text-blue-600 dark:text-blue-400 hover:underline">로그인</Link>
            {' '}후 볼 수 있습니다.
          </p>
        )}
        <Link to={backTo} className="text-blue-600 dark:text-blue-400 hover:underline">목록으로 돌아가기</Link>
      </div>
    );
  }

  const categoryName = categories.find((c) => c.id === guide.categoryId)?.name ?? '';

  return (
    <div className="max-w-3xl mx-auto">
      <Link to={backTo} className="text-sm text-blue-600 dark:text-blue-400 hover:underline mb-4 inline-block">
        ← 목록으로
      </Link>

      <article className="bg-white dark:bg-slate-800 rounded-xl shadow-sm dark:shadow-none border border-gray-200 dark:border-slate-700 overflow-hidden">
        {guide.imageUrl && (
          <img src={guide.imageUrl} alt={guide.title} className="w-full max-h-80 object-cover" />
        )}

        <div className="p-4 md:p-6">
          <div className="flex flex-wrap items-center gap-2 mb-3">
            {categoryName && (
              <span className="text-xs px-2 py-0.5 bg-blue-50 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400 rounded-full font-medium">
                {categoryName}
              </span>
            )}
            {guide.authorNickname && (
              <span className={`text-xs font-medium ${
                guide.authorRole === 'admin'
                  ? 'text-blue-600 dark:text-blue-400'
                  : guide.authorRole === 'editor'
                    ? 'text-pink-500 dark:text-pink-400'
                    : 'text-gray-500 dark:text-slate-300'
              }`}>
                {guide.authorNickname}
              </span>
            )}
            <span className="text-xs text-gray-400 dark:text-slate-400">
              {new Date(guide.createdAt).toLocaleDateString('ko-KR')}
            </span>
            {guide.updatedAt !== guide.createdAt && (
              <span className="text-xs text-gray-400 dark:text-slate-400">
                (수정: {new Date(guide.updatedAt).toLocaleDateString('ko-KR')})
              </span>
            )}
          </div>

          <h1 className="text-xl md:text-2xl font-extrabold text-gray-900 dark:text-slate-100 mb-4 md:mb-6">{guide.title}</h1>

          <div
            className="tiptap-editor prose max-w-none text-gray-700 dark:text-slate-300"
            dangerouslySetInnerHTML={{ __html: sanitizeHtml(guide.content) }}
          />
        </div>

        {canEdit && (
          <div className="p-4 md:p-6 border-t border-gray-200 dark:border-slate-700 flex flex-col md:flex-row gap-2 md:gap-3">
            <Link
              to={`/guide/${guide.id}/edit${guide.isInternal ? '?internal=true' : ''}`}
              className="px-4 py-2 bg-gray-100 dark:bg-slate-700 hover:bg-gray-200 dark:hover:bg-slate-600 text-gray-700 dark:text-slate-300 font-medium rounded-lg transition-colors text-sm text-center"
            >
              수정
            </Link>
            <button
              onClick={handleDelete}
              disabled={deleting}
              className="px-4 py-2 bg-red-50 dark:bg-red-900/40 hover:bg-red-100 dark:hover:bg-red-900/50 disabled:bg-red-50 text-red-600 dark:text-red-400 font-medium rounded-lg transition-colors text-sm"
            >
              {deleting ? '삭제 중...' : '삭제'}
            </button>
          </div>
        )}
      </article>
    </div>
  );
}
