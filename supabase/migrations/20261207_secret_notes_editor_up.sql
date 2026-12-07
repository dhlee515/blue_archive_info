-- =========================================================================
-- secret_notes : 부관리자(editor) 에게도 열람 · 작성 · 수정 허용
-- =========================================================================
-- 배경 (2026-12-07 사용자 결정): 비밀 노트를 최고 관리자 전용 → 부관리자 이상으로.
--   부관리자는 관리자와 같은 일을 한다 — 목록 · 작성 · 수정 · 삭제(soft delete = update) · 복원 · 슬러그 변경 / 재발급.
--   DB 행 완전 삭제(DELETE)는 기존 "secret_notes_admin_all" 로 관리자만 (앱은 쓰지 않음).
--
-- 기존 정책 "secret_notes_admin_all" 은 그대로 두고, 부관리자용 정책 3개를 추가한다 (permissive 정책은 OR 로 합쳐짐).
-- 역할 판정은 20261207_rls_hardening_up.sql 의 public.app_is_editor() (admin · editor, 비활성 계정 제외) —
-- 그 마이그레이션이 먼저 적용되어 있어야 한다 (없으면 create policy 가 실패하고 전체가 취소된다).
-- 비회원 열람 RPC get_secret_note_by_slug 와 slug 트리거는 바뀌지 않는다.
--
-- 실행: Supabase SQL Editor 에 전체를 붙여 한 번에 실행 (begin/commit)
-- 롤백: 20261207_secret_notes_editor_down.sql (추가한 3개만 제거 → 다시 관리자 전용)
-- =========================================================================

begin;

drop policy if exists "secret_notes_select_editor" on secret_notes;
drop policy if exists "secret_notes_insert_editor" on secret_notes;
drop policy if exists "secret_notes_update_editor" on secret_notes;

-- 목록 · 편집 화면 · 삭제된 노트 목록
create policy "secret_notes_select_editor" on secret_notes
  for select using ((select public.app_is_editor()));

-- 작성자는 본인으로만 (guides 와 같음)
create policy "secret_notes_insert_editor" on secret_notes
  for insert with check ((select public.app_is_editor()) and author_id = (select auth.uid()));

-- 수정 · soft delete · 복원 · 슬러그 변경 / 재발급 (모든 노트 — 다른 사람이 쓴 노트 포함)
create policy "secret_notes_update_editor" on secret_notes
  for update
  using      ((select public.app_is_editor()))
  with check ((select public.app_is_editor()));

commit;
