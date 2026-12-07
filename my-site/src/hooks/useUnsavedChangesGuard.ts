import { useEffect } from 'react';
import { useBlocker } from 'react-router';

/** 이동할 때 이 state 를 넘기면 경고 없이 나간다 — 이미 확인받고 일부러 버리는 이동 (예: 학생 제거 후 목록으로) */
export const DISCARD_UNSAVED_STATE = { discardUnsaved: true } as const;

const DEFAULT_MESSAGE = '저장하지 않은 변경이 있습니다. 페이지를 나가시겠습니까?';

/**
 * 저장하지 않은 변경이 있을 때 페이지를 떠나지 못하게 확인한다.
 * - 새로고침 · 탭 닫기: 브라우저 기본 경고 (beforeunload)
 * - 앱 안 이동(링크 · 사이드바 · 뒤로 가기): confirm — 주소의 경로가 바뀔 때만 (같은 페이지의 ?query 변경은 통과)
 *
 * ⚠ React Router 는 한 번에 blocker 하나만 지원한다 ("A router only supports one blocker at a time").
 *   한 화면에서 이 훅은 한 번만 쓸 것 — 여러 컴포넌트가 각자 쓰면 하나만 동작한다.
 * 동기화로 저장소가 교체되어 다시 불러오는 경우(notifyPlannerReplaced)는 이동이 아니라서 막지 않는다.
 */
export function useUnsavedChangesGuard(isDirty: boolean, message: string = DEFAULT_MESSAGE): void {
  useEffect(() => {
    if (!isDirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty]);

  const blocker = useBlocker(({ currentLocation, nextLocation }) => {
    if (!isDirty || currentLocation.pathname === nextLocation.pathname) return false;
    const state = nextLocation.state as { discardUnsaved?: boolean } | null;
    return !state?.discardUnsaved;
  });

  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    if (confirm(message)) blocker.proceed();
    else blocker.reset();
  }, [blocker, message]);
}
