import type { Category } from '@/types/guide';
import { supabase } from '@/lib/supabase';
import { AppError } from '@/utils/AppError';
import { requireChanged } from './writeChecks';

/** 카테고리 테이블 — 정보글(`categories`)과 내부 공지(`internal_categories`)는 모양이 같고 RLS 만 다르다 */
export type CategoryTable = 'categories' | 'internal_categories';

function toCategory(row: Record<string, unknown>): Category {
  return {
    id: row.id as string,
    name: row.name as string,
    sortOrder: (row.sort_order as number) ?? 0,
    createdAt: row.created_at as string,
  };
}

/**
 * 카테고리 repository 를 테이블별로 만든다. 두 테이블의 코드가 이름만 다른 복사본이었다.
 * 쓰기(추가 · 이름 · 순서 · soft delete)는 RLS 상 최고 관리자만.
 */
export function createCategoryRepository(table: CategoryTable) {
  async function getCategories(): Promise<Category[]> {
    const { data, error } = await supabase
      .from(table)
      .select('*')
      .is('deleted_at', null)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true });

    if (error) throw new AppError('카테고리 목록을 불러오지 못했습니다.', 'API_ERROR', error);

    return (data ?? []).map(toCategory);
  }

  return {
    /** 삭제되지 않은 카테고리 (정렬 순서 → 만든 순서) */
    getCategories,

    /** 카테고리 추가 — 마지막 순서 + 1 */
    async createCategory(name: string): Promise<Category> {
      const categories = await getCategories();
      const maxOrder = categories.length > 0 ? Math.max(...categories.map((c) => c.sortOrder)) : 0;

      const { data, error } = await supabase
        .from(table)
        .insert({ name, sort_order: maxOrder + 1 })
        .select()
        .single();

      if (error) throw new AppError('카테고리 추가에 실패했습니다.', 'API_ERROR', error);

      return toCategory(data);
    },

    /** 카테고리 이름 수정 */
    async updateName(id: string, name: string): Promise<void> {
      const { data, error } = await supabase.from(table).update({ name }).eq('id', id).select('id');

      if (error) throw new AppError('카테고리 이름 변경에 실패했습니다.', 'API_ERROR', error);
      requireChanged(data, '카테고리를 찾을 수 없습니다. 이미 없거나 권한이 없습니다.');
    },

    /** 순서 일괄 변경 — 목록 순서대로 sort_order = 0, 1, 2 … */
    async reorder(orderedIds: string[]): Promise<void> {
      for (let i = 0; i < orderedIds.length; i++) {
        const { data, error } = await supabase.from(table).update({ sort_order: i }).eq('id', orderedIds[i]).select('id');

        if (error) throw new AppError('카테고리 순서 변경에 실패했습니다.', 'API_ERROR', error);
        requireChanged(data, '카테고리를 찾을 수 없습니다. 이미 없거나 권한이 없습니다.');
      }
    },

    /** 카테고리 삭제 (soft delete — 그 카테고리의 글은 '전체' 에만 보인다) */
    async deleteCategory(id: string): Promise<void> {
      const { data, error } = await supabase
        .from(table)
        .update({ deleted_at: new Date().toISOString() })
        .eq('id', id)
        .select('id');

      if (error) throw new AppError('카테고리 삭제에 실패했습니다.', 'API_ERROR', error);
      requireChanged(data, '카테고리를 찾을 수 없습니다. 이미 없거나 권한이 없습니다.');
    },
  };
}

export type CategoryRepository = ReturnType<typeof createCategoryRepository>;

/** 정보글 카테고리 */
export const CategoryRepository: CategoryRepository = createCategoryRepository('categories');
