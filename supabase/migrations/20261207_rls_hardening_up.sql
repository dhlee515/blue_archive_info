-- =========================================================================
-- RLS 강화 : 역할 확인을 profiles 기준 헬퍼 함수로 통일 + 역할 자가 변경 차단
-- =========================================================================
-- 배경 (2026-12-07 점검, AUDIT_2026-12-03.md §6):
--   기존 정책 상당수가 이름("editor" / "admin")과 달리 "로그인만 했으면" 허용(auth.uid() IS NOT NULL)이었다.
--   회원가입이 열려 있으므로 사실상 누구나 해당.
--   - profiles  : 아무 로그인 사용자나 모든 행 수정 · 가입 시 role 자유 입력 → 스스로 admin 이 될 수 있었음
--                 (secret_notes · meetup_ledgers · guide-images 정책이 profiles.role 을 믿으므로 함께 뚫림)
--   - guides / categories / internal_categories / guide_logs : 아무 로그인 사용자나 쓰기 · 완전 삭제 가능
--   - guides SELECT true : 내부 공지 · 삭제된 글을 비로그인으로도 API 로 읽을 수 있었음
--
-- 이 스크립트는 위 테이블과 secret_notes, meetup_ledgers, guide-images 버킷의 정책을 이름으로 모두 지우고 다시 만든다.
-- 앱이 쓰는 접근은 그대로 유지:
--   - profiles    : 누구나 읽기(글쓴이 닉네임 · 회원 선택 창) / 본인은 닉네임만 / 역할 · 비활성은 관리자
--   - guides      : 공개 글(내부 아님 · 삭제 안 됨)은 누구나, 내부 공지 · 삭제된 글 · 쓰기는 부관리자 이상
--                   (삭제는 앱이 soft delete(update) 만 쓰므로 DELETE 정책 없음 = API 로 완전 삭제 불가)
--   - categories  : 누구나 읽기 / 쓰기 관리자          internal_categories : 읽기 부관리자 이상 / 쓰기 관리자
--   - guide_logs  : 읽기 부관리자 이상 / 기록은 부관리자 이상이 본인 이름으로만
--   - secret_notes · meetup_ledgers · guide-images : 의미는 그대로, 비활성(deleted_at) 계정만 추가로 제외
-- 비활성화된 계정은 어떤 역할로도 취급하지 않는다 (헬퍼 함수에서 deleted_at is null 확인).
--
-- 실행: Supabase SQL Editor 에 전체를 붙여 한 번에 실행 (begin/commit — 중간에 실패하면 아무것도 바뀌지 않음)
-- 롤백: 20261207_rls_hardening_down.sql (이전 정책 그대로 복원 — 위 구멍도 되살아남)
-- =========================================================================

begin;

-- -------------------------------------------------------------------------
-- 1) 역할 헬퍼. SECURITY DEFINER — profiles 정책 안에서 profiles 를 읽어도 재귀하지 않게
-- -------------------------------------------------------------------------
create or replace function public.app_is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from profiles where id = auth.uid() and role = 'admin' and deleted_at is null
  )
$$;

create or replace function public.app_is_editor() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from profiles where id = auth.uid() and role in ('admin', 'editor') and deleted_at is null
  )
$$;

-- 승인된 회원 (pending 제외) — 모임 총무 권한에 사용
create or replace function public.app_is_member() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from profiles where id = auth.uid() and role in ('admin', 'editor', 'user') and deleted_at is null
  )
$$;

-- -------------------------------------------------------------------------
-- 2) RLS 켜기 (이미 켜져 있으면 변화 없음)
-- -------------------------------------------------------------------------
alter table profiles            enable row level security;
alter table guides              enable row level security;
alter table categories          enable row level security;
alter table internal_categories enable row level security;
alter table guide_logs          enable row level security;
alter table secret_notes        enable row level security;
alter table meetup_ledgers      enable row level security;

-- -------------------------------------------------------------------------
-- 3) profiles
-- -------------------------------------------------------------------------
drop policy if exists "profiles_select_all"    on profiles;
drop policy if exists "profiles_update_admin"  on profiles;
drop policy if exists "profiles_insert_own"    on profiles;

create policy "profiles_select_all" on profiles
  for select using (true);

create policy "profiles_insert_own" on profiles
  for insert with check (id = (select auth.uid()));

create policy "profiles_update_own_or_admin" on profiles
  for update
  using      (id = (select auth.uid()) or (select public.app_is_admin()))
  with check (id = (select auth.uid()) or (select public.app_is_admin()));

-- 역할 · 비활성 상태는 관리자만 바꾼다 (RLS 는 컬럼을 구분하지 못하므로 트리거로).
-- 가입 시 넣는 프로필은 role = 'pending' 으로 고정.
-- API 사용자(anon / authenticated) 가 아닌 경우(SQL Editor · 대시보드 · service_role)는 제한하지 않는다 —
-- 그래서 SECURITY INVOKER 로 두고 current_user 를 본다.
create or replace function public.profiles_guard() returns trigger
language plpgsql as $$
begin
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if not public.app_is_admin() then
      new.role := 'pending';
      new.deleted_at := null;
    end if;
    return new;
  end if;

  if not public.app_is_admin() and (
       new.id         is distinct from old.id
    or new.role       is distinct from old.role
    or new.deleted_at is distinct from old.deleted_at
  ) then
    raise exception '역할 · 비활성 상태는 최고 관리자만 바꿀 수 있습니다.';
  end if;
  return new;
end $$;

drop trigger if exists profiles_guard_biu on profiles;
create trigger profiles_guard_biu
  before insert or update on profiles
  for each row execute function public.profiles_guard();

-- -------------------------------------------------------------------------
-- 4) guides
-- -------------------------------------------------------------------------
drop policy if exists "guides_select_all"     on guides;
drop policy if exists "guides_insert_editor"  on guides;
drop policy if exists "guides_insert_admin"   on guides;
drop policy if exists "guides_update_editor"  on guides;
drop policy if exists "guides_update_admin"   on guides;
drop policy if exists "guides_delete_editor"  on guides;
drop policy if exists "guides_delete_admin"   on guides;

-- 공개 글은 누구나, 내부 공지 · 삭제된 글은 부관리자 이상 (is_internal 이 null 인 옛 행은 공개로 취급)
create policy "guides_select" on guides
  for select using (
    (coalesce(is_internal, false) = false and deleted_at is null)
    or (select public.app_is_editor())
  );

-- 작성자는 본인으로만
create policy "guides_insert_editor" on guides
  for insert with check ((select public.app_is_editor()) and author_id = (select auth.uid()));

-- 수정 · soft delete · 복원
create policy "guides_update_editor" on guides
  for update
  using      ((select public.app_is_editor()))
  with check ((select public.app_is_editor()));

-- -------------------------------------------------------------------------
-- 5) categories — 읽기 공개, 쓰기(추가 · 이름 · 순서 · soft delete) 관리자
-- -------------------------------------------------------------------------
drop policy if exists "categories_select_all"   on categories;
drop policy if exists "categories_insert_admin" on categories;
drop policy if exists "categories_update_admin" on categories;

create policy "categories_select_all" on categories
  for select using (true);

create policy "categories_insert_admin" on categories
  for insert with check ((select public.app_is_admin()));

create policy "categories_update_admin" on categories
  for update
  using      ((select public.app_is_admin()))
  with check ((select public.app_is_admin()));

-- -------------------------------------------------------------------------
-- 6) internal_categories — 읽기 부관리자 이상, 쓰기 관리자
-- -------------------------------------------------------------------------
drop policy if exists "internal_categories_select_all"  on internal_categories;
drop policy if exists "internal_categories_insert_auth" on internal_categories;
drop policy if exists "internal_categories_update_auth" on internal_categories;

create policy "internal_categories_select_editor" on internal_categories
  for select using ((select public.app_is_editor()));

create policy "internal_categories_insert_admin" on internal_categories
  for insert with check ((select public.app_is_admin()));

create policy "internal_categories_update_admin" on internal_categories
  for update
  using      ((select public.app_is_admin()))
  with check ((select public.app_is_admin()));

-- -------------------------------------------------------------------------
-- 7) guide_logs — 읽기 부관리자 이상, 기록은 본인 이름으로만
-- -------------------------------------------------------------------------
drop policy if exists "guide_logs_select_all"   on guide_logs;
drop policy if exists "guide_logs_insert_auth"  on guide_logs;

create policy "guide_logs_select_editor" on guide_logs
  for select using ((select public.app_is_editor()));

create policy "guide_logs_insert_editor" on guide_logs
  for insert with check ((select public.app_is_editor()) and editor_id = (select auth.uid()));

-- -------------------------------------------------------------------------
-- 8) secret_notes — 관리자 (비회원 열람은 SECURITY DEFINER RPC get_secret_note_by_slug 그대로)
-- -------------------------------------------------------------------------
drop policy if exists "secret_notes_admin_all" on secret_notes;

create policy "secret_notes_admin_all" on secret_notes
  for all
  using      ((select public.app_is_admin()))
  with check ((select public.app_is_admin()));

-- -------------------------------------------------------------------------
-- 9) meetup_ledgers — 20261006_* 와 같은 의미 + 비활성 계정 제외
-- -------------------------------------------------------------------------
drop policy if exists "meetup_ledgers_admin_all"         on meetup_ledgers;
drop policy if exists "meetup_ledgers_editor_select"     on meetup_ledgers;
drop policy if exists "meetup_ledgers_treasurer_select"  on meetup_ledgers;
drop policy if exists "meetup_ledgers_treasurer_update"  on meetup_ledgers;

create policy "meetup_ledgers_admin_all" on meetup_ledgers
  for all
  using      ((select public.app_is_admin()))
  with check ((select public.app_is_admin()));

create policy "meetup_ledgers_editor_select" on meetup_ledgers
  for select using ((select public.app_is_editor()));

create policy "meetup_ledgers_treasurer_select" on meetup_ledgers
  for select using ((select auth.uid()) = any (treasurer_user_ids) and (select public.app_is_member()));

create policy "meetup_ledgers_treasurer_update" on meetup_ledgers
  for update
  using      ((select auth.uid()) = any (treasurer_user_ids) and deleted_at is null and (select public.app_is_member()))
  with check ((select auth.uid()) = any (treasurer_user_ids));

-- -------------------------------------------------------------------------
-- 10) Storage guide-images — 읽기 공개, 올리기 · 지우기 부관리자 이상
--     (이 부분에서 "must be owner of table objects" 오류가 나면 전체가 취소된다.
--      그때는 10) 을 빼고 실행한 뒤, 대시보드 Storage → Policies 에서 같은 정책을 만들면 된다)
-- -------------------------------------------------------------------------
drop policy if exists "guide_images_select_all"     on storage.objects;
drop policy if exists "guide_images_insert_editor"  on storage.objects;
drop policy if exists "guide_images_insert_admin"   on storage.objects;
drop policy if exists "guide_images_delete_editor"  on storage.objects;
drop policy if exists "guide_images_delete_admin"   on storage.objects;

create policy "guide_images_select_all" on storage.objects
  for select using (bucket_id = 'guide-images');

create policy "guide_images_insert_editor" on storage.objects
  for insert with check (bucket_id = 'guide-images' and (select public.app_is_editor()));

create policy "guide_images_delete_editor" on storage.objects
  for delete using (bucket_id = 'guide-images' and (select public.app_is_editor()));

commit;
