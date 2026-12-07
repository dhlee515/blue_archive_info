-- =========================================================================
-- ROLLBACK : 20261207_secret_notes_editor_up.sql
-- =========================================================================
-- 부관리자용 정책 3개만 제거한다 → 비밀 노트는 다시 "secret_notes_admin_all" (최고 관리자) 전용.
-- 앱이 부관리자에게 비밀 노트 화면을 여는 버전이면, 부관리자에게는 빈 목록 · 저장 실패로 보인다
-- (앱 쪽 라우트 가드 · 사이드바도 함께 되돌릴 것).
-- =========================================================================

begin;

drop policy if exists "secret_notes_select_editor" on secret_notes;
drop policy if exists "secret_notes_insert_editor" on secret_notes;
drop policy if exists "secret_notes_update_editor" on secret_notes;

commit;
