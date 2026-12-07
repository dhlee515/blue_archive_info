// 도메인 타입 정의 - 정보글

/** 카테고리 */
export interface Category {
  id: string;
  name: string;
  sortOrder: number;
  createdAt: string;
}

/** 정보글 */
export interface Guide {
  id: string;
  title: string;
  categoryId: string;
  content: string;
  imageUrl: string | null;
  authorId: string;
  authorNickname: string;
  authorRole: string;
  isInternal: boolean;
  createdAt: string;
  updatedAt: string;
  /** soft delete 시각. null = 삭제 안 됨 */
  deletedAt: string | null;
}

/** 정보글 로그 작업 — restore 는 DeletedGuidesPage 의 복원 */
export type GuideLogAction = 'create' | 'update' | 'delete' | 'restore';

/** 정보글 로그 */
export interface GuideLog {
  id: string;
  guideId: string;
  editorId: string;
  editorNickname: string;
  action: GuideLogAction;
  createdAt: string;
}

/** 정보글 작성/수정 폼 데이터 */
export interface GuideFormData {
  title: string;
  categoryId: string;
  content: string;
  imageFile: File | null;
  /** 수정 시 기존 썸네일 제거 (imageFile 이 있으면 무시 — 교체가 우선) */
  removeImage?: boolean;
  isInternal: boolean;
}
