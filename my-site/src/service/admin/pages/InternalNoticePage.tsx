import GuideBoard from '@/service/guide/components/GuideBoard';

/** 내부 공지 목록 (`guides.is_internal`) — 화면은 정보글 목록과 공통 (GuideBoard), 부관리자 이상 (EditorRoute) */
export default function InternalNoticePage() {
  return <GuideBoard kind="internal" />;
}
