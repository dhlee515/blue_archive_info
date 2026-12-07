import type { ComponentType } from 'react';
import type { NoteType } from '@/types/secretNote';

/** DB 저장 형태로 직렬화된 결과 */
export interface SerializedNote {
  content: string;                    // secret_notes.content (NOT NULL)
  structuredData: unknown | null;     // secret_notes.structured_data
}

/**
 * 노트 타입의 데이터 부분 (React 없음) — repository · 목록 배지가 쓴다.
 * 화면 코드(편집기 = Tiptap)를 끌고 오지 않도록 플러그인과 분리했다 (`codecs.ts`).
 */
export interface NoteTypeCodec<TData = unknown> {
  type: NoteType;
  label: string;

  /** 새 노트 생성 시 초기값 */
  createEmpty: () => TData;

  /** DB row → in-memory 상태 */
  deserialize: (row: { content: string; structuredData: unknown | null }) => TData;

  /** in-memory 상태 → DB 저장 형태 */
  serialize: (data: TData) => SerializedNote;

  /** 목록/복구 페이지의 타입 배지 (선택) */
  badge?: { label: string; className: string };
}

/** 각 노트 타입이 구현해야 하는 플러그인 = codec + 화면 (`registry.ts`) */
export interface NoteTypePlugin<TData = unknown> extends NoteTypeCodec<TData> {
  /** 편집 UI (controlled). 플러그인은 React.lazy 로 넣는다 — 쓰는 쪽은 Suspense 로 감쌀 것 */
  Editor: ComponentType<{ value: TData; onChange: (v: TData) => void }>;

  /** 공개 뷰 렌더 */
  Viewer: ComponentType<{ data: TData; title: string; createdAt: string; updatedAt: string }>;
}
