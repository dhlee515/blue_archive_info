import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { DependencyList, Dispatch, SetStateAction } from 'react';

export interface AsyncData<T> {
  /** 마지막으로 불러온 값. 처음 · 의존값이 바뀐 직후 · 실패하면 undefined */
  data: T | undefined;
  /** 보여 줄 값 없이 불러오는 중 (reload 중에는 이전 값을 계속 보여 주므로 false) */
  loading: boolean;
  /** 불러오기 실패의 원본 오류 — 화면 문구는 ErrorState / errorMessage 가 만든다. 없으면 null */
  error: unknown;
  /**
   * 같은 조건으로 다시 불러온다 (다시 시도 · 저장 뒤 목록 갱신). 끝날 때까지 이전 값을 그대로 보여 준다.
   * 실패해도 reject 하지 않고 error 에 남긴다 — "추가 성공 → 목록 갱신 실패" 가 "추가 실패" 로 보이지 않게
   */
  reload: () => Promise<void>;
  /** 불러온 값을 화면에서 직접 고친다 (삭제한 행 빼기 · 순서 바꾸기 등) */
  setData: Dispatch<SetStateAction<T | undefined>>;
}

/**
 * 화면의 데이터 불러오기 규격 — 로딩 · 오류 · 다시 시도 · 늦게 온 응답 무시.
 *
 * - `deps` 가 바뀌면 이전 값을 버리고 새로 부른다 (다른 대상). 그 전 요청의 응답은 버린다.
 * - `load` 가 null 이면 아직 부르지 않고 loading 으로 기다린다 (예: 로그인 확인 전).
 * - `load` 는 매번 최신 함수를 쓴다 — `deps` 에는 "바뀌면 다시 불러야 하는 값" 만 넣는다.
 * - 실패는 console 에 남기고 error 로 돌려준다. 화면은 <ErrorState error={error} onRetry={reload} /> 로 보여 줄 것
 *   (예전에는 14개 화면이 실패를 콘솔에만 남겨, 네트워크 오류가 "없음" · "찾을 수 없음" 으로 보였다).
 *
 * 규칙: 불러오기 실패는 화면 안에 (ErrorState), 버튼 동작 실패는 alert (errorMessage).
 * 편집 상태를 채우는 화면(글 작성 폼 · 모임 장부)과 플래너(usePlannerData)는 쓰지 않는다.
 */
export function useAsyncData<T>(load: (() => Promise<T>) | null, deps: DependencyList): AsyncData<T> {
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<unknown>(null);
  const [pending, setPending] = useState(true);

  const loadRef = useRef(load);
  useLayoutEffect(() => {
    loadRef.current = load;
  });
  /** 요청 번호 — 마지막 요청의 응답만 반영한다 */
  const requestRef = useRef(0);

  const run = useCallback(async (reset: boolean) => {
    const fn = loadRef.current;
    if (!fn) return;
    const request = ++requestRef.current;
    if (reset) setData(undefined);
    setError(null);
    setPending(true);
    try {
      const value = await fn();
      if (request === requestRef.current) setData(value);
    } catch (e) {
      if (request !== requestRef.current) return;
      console.error(e);
      setData(undefined);
      setError(e);
    } finally {
      if (request === requestRef.current) setPending(false);
    }
  }, []);

  const enabled = load !== null;
  useEffect(() => {
    if (!enabled) return;
    void run(true);
    return () => {
      requestRef.current++; // 이 조건에서 보낸 요청의 응답은 버린다 (의존값 변경 · 화면 떠남)
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, run, ...deps]);

  const reload = useCallback(() => run(false), [run]);

  return { data, loading: pending && data === undefined, error, reload, setData };
}
