// 플래너 데이터가 통째로 교체됐음을 열린 화면들에 알리는 이벤트.
// 동기화(SyncDialog) 는 헤더 · 배너에서 열리므로 플래너 페이지가 결과를 직접 받지 못한다.
// 교체 후에도 옛 화면이 남아 있으면 옛 값으로 저장해 방금 덮어쓴 데이터를 다시 덮어쓰게 된다.

import { useEffect, useState } from 'react';

/** 어느 저장소가 바뀌었는지 — 로그인 상태면 화면은 'cloud', 아니면 'local' 을 쓴다 */
export type PlannerStoreKind = 'local' | 'cloud';

const EVENT = 'planner:replaced';

export function notifyPlannerReplaced(kind: PlannerStoreKind): void {
  window.dispatchEvent(new CustomEvent<PlannerStoreKind>(EVENT, { detail: kind }));
}

/**
 * kind 저장소가 교체될 때마다 1씩 오르는 값. 불러오기 effect 의 의존성에 넣어 다시 불러온다.
 * 다시 불러오면 그 화면의 저장하지 않은 입력은 버려진다.
 */
export function usePlannerReloadKey(kind: PlannerStoreKind): number {
  const [key, setKey] = useState(0);
  useEffect(() => {
    const handler = (e: Event) => {
      if ((e as CustomEvent<PlannerStoreKind>).detail === kind) setKey((k) => k + 1);
    };
    window.addEventListener(EVENT, handler);
    return () => window.removeEventListener(EVENT, handler);
  }, [kind]);
  return key;
}
