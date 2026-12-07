-- =========================================================================
-- ROLLBACK : 20261207_rls_hardening_up.sql 이전 정책으로 복원
-- =========================================================================
-- ⚠ 이전 정책에는 보안 구멍이 있다 (아무 로그인 사용자나 스스로 admin 이 되거나 가이드 · 카테고리를 수정 ·
--   삭제할 수 있고, 내부 공지가 공개 API 로 읽힌다). 앱이 동작하지 않는 문제를 급히 되돌릴 때만 쓰고,
--   원인을 고친 뒤 up 을 다시 적용할 것.
-- 아래 정책 정의는 2026-12-07 pg_policies 조회 결과를 그대로 옮긴 것.
-- RLS 활성 상태(enable row level security)는 되돌리지 않는다 (이전 상태를 확인하지 못함).
-- =========================================================================

begin;

-- 1) 새 트리거 · 정책 제거 (헬퍼 함수를 쓰는 정책을 먼저 지워야 함수를 지울 수 있다)
drop trigger if exists profiles_guard_biu on profiles;
drop function if exists public.profiles_guard();

drop policy if exists "profiles_select_all"              on profiles;
drop policy if exists "profiles_insert_own"              on profiles;
drop policy if exists "profiles_update_own_or_admin"     on profiles;
drop policy if exists "guides_select"                    on guides;
drop policy if exists "guides_insert_editor"             on guides;
drop policy if exists "guides_update_editor"             on guides;
drop policy if exists "categories_select_all"            on categories;
drop policy if exists "categories_insert_admin"          on categories;
drop policy if exists "categories_update_admin"          on categories;
drop policy if exists "internal_categories_select_editor" on internal_categories;
drop policy if exists "internal_categories_insert_admin" on internal_categories;
drop policy if exists "internal_categories_update_admin" on internal_categories;
drop policy if exists "guide_logs_select_editor"         on guide_logs;
drop policy if exists "guide_logs_insert_editor"         on guide_logs;
drop policy if exists "secret_notes_admin_all"           on secret_notes;
drop policy if exists "meetup_ledgers_admin_all"         on meetup_ledgers;
drop policy if exists "meetup_ledgers_editor_select"     on meetup_ledgers;
drop policy if exists "meetup_ledgers_treasurer_select"  on meetup_ledgers;
drop policy if exists "meetup_ledgers_treasurer_update"  on meetup_ledgers;
drop policy if exists "guide_images_select_all"          on storage.objects;
drop policy if exists "guide_images_insert_editor"       on storage.objects;
drop policy if exists "guide_images_delete_editor"       on storage.objects;

-- 2) 이전 정책 복원
create policy "profiles_select_all"   on profiles for select using (true);
create policy "profiles_update_admin" on profiles for update using (auth.uid() is not null) with check (true);
create policy "profiles_insert_own"   on profiles for insert with check (auth.uid() = id);

create policy "guides_select_all"    on guides for select using (true);
create policy "guides_insert_editor" on guides for insert with check (auth.uid() is not null);
create policy "guides_update_editor" on guides for update using (auth.uid() is not null) with check (true);
create policy "guides_delete_editor" on guides for delete using (auth.uid() is not null);
create policy "guides_insert_admin"  on guides for insert
  with check ((auth.uid() is not null) and (((auth.jwt() -> 'app_metadata') ->> 'role') = 'admin'));
create policy "guides_update_admin"  on guides for update
  using ((auth.uid() is not null) and (((auth.jwt() -> 'app_metadata') ->> 'role') = 'admin'));
create policy "guides_delete_admin"  on guides for delete
  using ((auth.uid() is not null) and (((auth.jwt() -> 'app_metadata') ->> 'role') = 'admin'));

create policy "categories_select_all"   on categories for select using (true);
create policy "categories_update_admin" on categories for update using (auth.uid() is not null) with check (true);
create policy "categories_insert_admin" on categories for insert with check (auth.uid() is not null);

create policy "internal_categories_select_all"  on internal_categories for select using (true);
create policy "internal_categories_update_auth" on internal_categories for update using (auth.uid() is not null) with check (true);
create policy "internal_categories_insert_auth" on internal_categories for insert with check (auth.uid() is not null);

create policy "guide_logs_insert_auth" on guide_logs for insert with check (auth.uid() is not null);
create policy "guide_logs_select_all"  on guide_logs for select using (true);

create policy "secret_notes_admin_all" on secret_notes for all
  using      (exists (select 1 from profiles where profiles.id = auth.uid() and profiles.role = 'admin'))
  with check (exists (select 1 from profiles where profiles.id = auth.uid() and profiles.role = 'admin'));

create policy "meetup_ledgers_admin_all" on meetup_ledgers for all
  using      (exists (select 1 from profiles where profiles.id = auth.uid() and profiles.role = 'admin'))
  with check (exists (select 1 from profiles where profiles.id = auth.uid() and profiles.role = 'admin'));
create policy "meetup_ledgers_editor_select" on meetup_ledgers for select
  using (exists (select 1 from profiles where profiles.id = auth.uid() and profiles.role = 'editor'));
create policy "meetup_ledgers_treasurer_select" on meetup_ledgers for select
  using ((auth.uid() = any (treasurer_user_ids)) and exists (
    select 1 from profiles where profiles.id = auth.uid() and profiles.role = any (array['admin', 'editor', 'user'])));
create policy "meetup_ledgers_treasurer_update" on meetup_ledgers for update
  using ((auth.uid() = any (treasurer_user_ids)) and (deleted_at is null) and exists (
    select 1 from profiles where profiles.id = auth.uid() and profiles.role = any (array['admin', 'editor', 'user'])))
  with check (auth.uid() = any (treasurer_user_ids));

create policy "guide_images_select_all" on storage.objects for select using (bucket_id = 'guide-images');
create policy "guide_images_delete_editor" on storage.objects for delete
  using ((bucket_id = 'guide-images') and exists (
    select 1 from profiles where profiles.id = auth.uid() and profiles.role = any (array['admin', 'editor'])));
create policy "guide_images_insert_editor" on storage.objects for insert
  with check ((bucket_id = 'guide-images') and exists (
    select 1 from profiles where profiles.id = auth.uid() and profiles.role = any (array['admin', 'editor'])));
create policy "guide_images_delete_admin" on storage.objects for delete
  using ((bucket_id = 'guide-images') and (((auth.jwt() -> 'app_metadata') ->> 'role') = 'admin'));
create policy "guide_images_insert_admin" on storage.objects for insert
  with check ((bucket_id = 'guide-images') and (((auth.jwt() -> 'app_metadata') ->> 'role') = 'admin'));

-- 3) 헬퍼 함수 제거
drop function if exists public.app_is_admin();
drop function if exists public.app_is_editor();
drop function if exists public.app_is_member();

commit;
