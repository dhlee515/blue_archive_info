import { createCategoryRepository, type CategoryRepository } from './categoryRepository';

/** 내부 공지 카테고리 — 정보글 카테고리와 같은 코드, 테이블만 `internal_categories` (읽기 부관리자 이상, 쓰기 최고 관리자) */
export const InternalCategoryRepository: CategoryRepository = createCategoryRepository('internal_categories');
