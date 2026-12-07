// 자주 반복되는 Tailwind 클래스 묶음 — 기존 화면에 이미 쓰이던 문자열을 그대로 옮긴 것이라 바꿔 써도 모양이 같다.
// 한 번에 전부 바꾸지 않고 손대는 파일부터 쓴다 (PLAN_refactoring_2026-12 R5).
// 색 테마가 다른 화면(모임 회계 = teal, 비밀 노트 = indigo 등)은 각자 쓰던 클래스를 유지한다.

/** 페이지 헤더 오른쪽의 주 버튼 (글 작성 · 공지 작성 등) */
export const headerButtonPrimary =
  'bg-blue-600 hover:bg-blue-700 text-white font-bold py-1.5 px-3 md:py-2 md:px-4 rounded-lg transition-colors text-xs md:text-sm';

/** 페이지 헤더 오른쪽의 보조 버튼 (삭제된 글 · 카테고리 관리 등) */
export const headerButtonSecondary =
  'bg-gray-100 dark:bg-slate-700 hover:bg-gray-200 dark:hover:bg-slate-600 text-gray-700 dark:text-slate-300 font-medium py-1.5 px-3 md:py-2 md:px-4 rounded-lg transition-colors text-xs md:text-sm';

/** 목록 행 안의 작은 버튼 — 공통 모양 + 색 하나 */
const rowButtonBase = 'px-1.5 md:px-2 py-0.5 md:py-1 text-xs font-medium rounded transition-colors';
export const rowButtonNeutral = `${rowButtonBase} bg-gray-100 dark:bg-slate-700 hover:bg-gray-200 dark:hover:bg-slate-600 text-gray-600 dark:text-slate-400`;
export const rowButtonDanger = `${rowButtonBase} bg-red-50 dark:bg-red-900/40 hover:bg-red-100 dark:hover:bg-red-900/50 text-red-600 dark:text-red-400 disabled:opacity-50`;
export const rowButtonLog = `${rowButtonBase} bg-purple-50 dark:bg-purple-900/40 hover:bg-purple-100 dark:hover:bg-purple-900/50 text-purple-600 dark:text-purple-400`;

/** 폼 입력칸 위 이름표 */
export const fieldLabel = 'block text-sm font-bold text-gray-700 dark:text-slate-300 mb-2';

/** 한 줄 입력칸 (파란 포커스) */
export const textInput =
  'w-full p-2.5 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none bg-white dark:bg-slate-700 dark:text-slate-100';
