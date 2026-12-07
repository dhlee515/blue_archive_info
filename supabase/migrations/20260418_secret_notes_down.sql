-- =========================================================================
-- ROLLBACK : secret_notes 관련 오브젝트 전부 제거
-- =========================================================================
-- 이 스크립트 실행 시 secret_notes 테이블의 모든 데이터가 영구 삭제됩니다.
-- 기존 guides / profiles 등 다른 테이블은 영향 없음.
--
-- ⚠ generate_short_slug() 는 지우지 않습니다. 모임 회계(meetup_ledgers, 20261006_*) 의 slug 트리거도
--   이 함수를 호출하는데, plpgsql 의존성은 추적되지 않아 지워도 롤백은 성공하고 이후 장부 생성 ·
--   링크 재발급만 실패합니다. (touch_updated_at() 를 플래너 롤백이 남겨 두는 것과 같은 방식)
--   모임 회계까지 모두 롤백했고 함수도 없애고 싶다면 그때 직접 실행:
--     drop function if exists generate_short_slug();
-- =========================================================================

drop function if exists get_secret_note_by_slug(text);
drop policy if exists "secret_notes_admin_all" on secret_notes;
drop trigger if exists secret_notes_biu on secret_notes;
drop table if exists secret_notes;
drop function if exists secret_notes_autoslug();
