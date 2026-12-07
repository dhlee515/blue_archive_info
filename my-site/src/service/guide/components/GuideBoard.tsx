// 정보글 목록(/guide) · 내부 공지 목록(/admin/notices) 공통 화면.
// 두 페이지는 데이터 · 카테고리 테이블 · 권한이 따로이고 화면만 같다 — 차이는 아래 BOARDS 설정 한 곳에.
// (예전에는 두 파일이 거의 같은 코드를 복사해 두어 작성자 색상 등이 조금씩 어긋나 있었다)

import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import type { Category, Guide } from '@/types/guide';
import type { UserRole } from '@/types/auth';
import { GuideRepository } from '@/repositories/guideRepository';
import { CategoryRepository } from '@/repositories/categoryRepository';
import { InternalCategoryRepository } from '@/repositories/internalCategoryRepository';
import { useAuthStore, useCanEdit, useIsAdmin } from '@/stores/authStore';
import { EmptyState, LoadingState } from '@/components/ui/PageStatus';
import {
  headerButtonPrimary,
  headerButtonSecondary,
  rowButtonDanger,
  rowButtonLog,
  rowButtonNeutral,
} from '@/components/ui/styles';

export type GuideBoardKind = 'public' | 'internal';

interface BoardConfig {
  title: string;
  description: string;
  emptyMessage: string;
  /** `guides.is_internal` 값 — 목록 조회 · 작성 / 수정 링크의 `?internal=true` */
  isInternal: boolean;
  categories: CategoryRepository;
  manageCategoriesPath: string;
  writeLabel: string;
  /** 상세의 "목록으로" 가 돌아올 곳 (state.from). 정보글은 상세 페이지 기본값(/guide)이라 넘기지 않는다 */
  backTo?: string;
}

const BOARDS: Record<GuideBoardKind, BoardConfig> = {
  public: {
    title: '정보글',
    description: '블루아카이브 공략과 정보를 확인하세요.',
    emptyMessage: '표시할 정보글이 없습니다.',
    isInternal: false,
    categories: CategoryRepository,
    manageCategoriesPath: '/admin/categories',
    writeLabel: '글 작성',
  },
  internal: {
    title: '내부 공지',
    description: '관리자/부관리자 전용 공지사항입니다.',
    emptyMessage: '내부 공지가 없습니다.',
    isInternal: true,
    categories: InternalCategoryRepository,
    manageCategoriesPath: '/admin/internal-categories',
    writeLabel: '공지 작성',
    backTo: '/admin/notices',
  },
};

/** 'all' = "전체" 탭 */
type CategoryFilter = string | 'all';

function newPostPath(isInternal: boolean, categoryId: CategoryFilter): string {
  const params = new URLSearchParams();
  if (isInternal) params.set('internal', 'true');
  if (categoryId !== 'all') params.set('category', categoryId);
  const query = params.toString();
  return `/guide/new${query ? `?${query}` : ''}`;
}

/** 작성자 닉네임 색 — 관리자 파랑 · 부관리자 분홍 · 그 외 회색 (Guide.authorRole 은 profiles.role 문자열) */
function authorColor(role: UserRole | string | undefined): string {
  if (role === 'admin') return 'text-blue-600 dark:text-blue-400';
  if (role === 'editor') return 'text-pink-500 dark:text-pink-400';
  return 'text-gray-400 dark:text-slate-400';
}

export default function GuideBoard({ kind }: { kind: GuideBoardKind }) {
  const board = BOARDS[kind];
  const [guides, setGuides] = useState<Guide[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState<CategoryFilter>('all');
  const user = useAuthStore((s) => s.user);
  const canEdit = useCanEdit();
  const isAdmin = useIsAdmin();
  const navigate = useNavigate();

  useEffect(() => {
    // 탭을 빠르게 바꾸면 늦게 온 이전 응답이 새 목록을 덮어쓸 수 있어 버린다
    let cancelled = false;
    setLoading(true);
    (async () => {
      try {
        const [cats, guidesData] = await Promise.all([
          board.categories.getCategories(),
          GuideRepository.getGuides(selectedCategoryId === 'all' ? undefined : selectedCategoryId, board.isInternal),
        ]);
        if (cancelled) return;
        setCategories(cats);
        setGuides(guidesData);
      } catch (error) {
        console.error(`Failed to fetch ${kind} guides:`, error);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [board, kind, selectedCategoryId]);

  const handleDelete = async (guide: Guide) => {
    if (!user || !confirm('정말 삭제하시겠습니까?')) return;
    setDeletingId(guide.id);
    try {
      await GuideRepository.deleteGuide(guide.id, user.id);
      setGuides((prev) => prev.filter((g) => g.id !== guide.id));
    } catch (error) {
      console.error('Failed to delete guide:', error);
      alert('삭제에 실패했습니다.');
    } finally {
      setDeletingId(null);
    }
  };

  // "공지" 카테고리 글은 맨 위에 빨간색으로 고정
  const noticeCategoryId = categories.find((c) => c.name === '공지')?.id;
  const noticeGuides = noticeCategoryId ? guides.filter((g) => g.categoryId === noticeCategoryId) : [];
  const normalGuides = noticeCategoryId ? guides.filter((g) => g.categoryId !== noticeCategoryId) : guides;

  const renderRow = (guide: Guide, isNotice: boolean) => {
    const categoryName = categories.find((c) => c.id === guide.categoryId)?.name ?? '';
    return (
      <div
        key={guide.id}
        className={`px-3 md:px-4 py-2.5 md:py-3 transition-colors cursor-pointer border-b last:border-b-0 ${
          isNotice
            ? 'bg-red-50 dark:bg-red-900/40 border-red-100 dark:border-red-800 hover:bg-red-100 dark:hover:bg-red-900/50'
            : 'hover:bg-blue-50 dark:hover:bg-blue-900/50 border-gray-100 dark:border-slate-700'
        }`}
        onClick={() => navigate(`/guide/${guide.id}`, board.backTo ? { state: { from: board.backTo } } : undefined)}
      >
        {/* 1줄: (내부) + 카테고리 + 제목 */}
        <div className="flex items-center gap-2">
          {board.isInternal && (
            <span className="text-xs px-1.5 py-0.5 bg-yellow-50 dark:bg-yellow-900/40 text-yellow-700 dark:text-yellow-300 rounded font-bold whitespace-nowrap shrink-0">
              내부
            </span>
          )}
          {isNotice ? (
            <span className="text-xs px-1.5 py-0.5 bg-red-100 dark:bg-red-900/50 text-red-700 dark:text-red-300 rounded font-bold whitespace-nowrap shrink-0">
              공지
            </span>
          ) : categoryName ? (
            <span className="text-xs px-1.5 py-0.5 bg-blue-50 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400 rounded font-medium whitespace-nowrap shrink-0">
              {categoryName}
            </span>
          ) : null}
          <span className={`font-medium truncate text-sm md:text-base ${isNotice ? 'text-red-900 dark:text-red-300' : 'text-gray-800 dark:text-slate-200'}`}>
            {guide.title}
          </span>
        </div>
        {/* 2줄: 작성자 + 날짜 + 버튼 */}
        <div className="flex items-center gap-2 mt-1">
          <span className={`text-xs font-medium ${authorColor(guide.authorRole)}`}>{guide.authorNickname}</span>
          <span className={`text-xs ${isNotice ? 'text-red-400' : 'text-gray-400 dark:text-slate-400'}`}>
            {new Date(guide.createdAt).toLocaleDateString('ko-KR')}
          </span>
          <div className="flex-1" />
          {canEdit && (
            <div className="flex gap-1 md:gap-1.5" onClick={(e) => e.stopPropagation()}>
              {isAdmin && (
                <Link to={`/admin/guide-logs/${guide.id}`} className={rowButtonLog}>
                  로그
                </Link>
              )}
              <Link to={`/guide/${guide.id}/edit${board.isInternal ? '?internal=true' : ''}`} className={rowButtonNeutral}>
                수정
              </Link>
              <button onClick={() => handleDelete(guide)} disabled={deletingId === guide.id} className={rowButtonDanger}>
                {deletingId === guide.id ? '삭제 중' : '삭제'}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-4 md:gap-6">
      {/* 헤더 */}
      <div className="flex flex-col md:flex-row md:justify-between md:items-end gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-extrabold text-blue-900 dark:text-blue-300 tracking-tight">{board.title}</h1>
          <p className="text-gray-500 dark:text-slate-300 mt-1 text-sm md:text-base">{board.description}</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          {isAdmin && (
            <>
              <Link to="/admin/deleted-guides" className={headerButtonSecondary}>
                삭제된 글
              </Link>
              <Link to={board.manageCategoriesPath} className={headerButtonSecondary}>
                카테고리 관리
              </Link>
            </>
          )}
          {canEdit && (
            <Link to={newPostPath(board.isInternal, selectedCategoryId)} className={headerButtonPrimary}>
              {board.writeLabel}
            </Link>
          )}
        </div>
      </div>

      {/* 카테고리 탭 ("전체" = 'all') */}
      <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
        {categories.map((cat) => (
          <button
            key={cat.id}
            onClick={() => setSelectedCategoryId(cat.name === '전체' ? 'all' : cat.id)}
            className={`px-3 py-1.5 rounded-lg text-xs md:text-sm font-medium transition-colors whitespace-nowrap ${
              (cat.name === '전체' && selectedCategoryId === 'all') || selectedCategoryId === cat.id
                ? 'bg-blue-600 text-white'
                : 'bg-gray-100 dark:bg-slate-700 text-gray-600 dark:text-slate-400 hover:bg-gray-200 dark:hover:bg-slate-600'
            }`}
          >
            {cat.name}
          </button>
        ))}
      </div>

      {loading ? (
        <LoadingState />
      ) : guides.length > 0 ? (
        <div className="flex flex-col">
          {noticeGuides.map((g) => renderRow(g, true))}
          {normalGuides.map((g) => renderRow(g, false))}
        </div>
      ) : (
        <EmptyState>{board.emptyMessage}</EmptyState>
      )}
    </div>
  );
}
