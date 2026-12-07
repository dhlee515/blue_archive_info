import { useCallback, useEffect, useRef, useState } from 'react';
import { useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard';
import { errorMessage } from '@/utils/AppError';

export type SaveStatus = 'idle' | 'saving' | 'saved';

/**
 * 플래너의 수동 저장 — 화면은 초안(draft)을 고치고, 저장 버튼이 `handleSave` 로 `save` 를 부른다.
 * - 미저장 판정: 초안이 마지막으로 저장한(또는 불러온) 값과 **같은 객체**인지. 고칠 때마다 새 객체를 만드는 전제
 * - "저장됨" 표시는 2초 뒤 사라진다
 * - 저장 안 한 초안이 있으면 이탈 경고 (`useUnsavedChangesGuard` — blocker 는 화면당 하나이므로 이 훅도 화면당 한 번)
 * - 저장 실패는 alert (repository 의 AppError 문구, 그 밖은 failMessage)
 *
 * 처음 받은 초안이 저장된 값이다. 나중에 불러온 값(저장소 교체 포함)은 `markSaved` 로 알려 준다.
 */
export function useManualSave<T>(draft: T, save: (value: T) => Promise<void>, failMessage = '저장에 실패했습니다.') {
  const savedRef = useRef(draft);
  const [status, setStatus] = useState<SaveStatus>('idle');
  const isDirty = draft !== savedRef.current;

  /** 이 값을 바로 저장 (초안과 다를 수 있음 — 예: 가져온 결과를 곧장 저장) */
  const saveNow = async (value: T): Promise<void> => {
    setStatus('saving');
    try {
      await save(value);
      savedRef.current = value;
      setStatus('saved');
    } catch (e) {
      console.error(failMessage, e);
      setStatus('idle');
      alert(errorMessage(e, failMessage));
    }
  };

  /** 저장 버튼 — 바뀐 초안이 있고 저장 중이 아닐 때만 */
  const handleSave = async () => {
    if (!isDirty || status === 'saving') return;
    await saveNow(draft);
  };

  useEffect(() => {
    if (status !== 'saved') return;
    const timer = setTimeout(() => setStatus('idle'), 2000);
    return () => clearTimeout(timer);
  }, [status]);

  useUnsavedChangesGuard(isDirty);

  const markSaved = useCallback((value: T) => {
    savedRef.current = value;
  }, []);

  return { status, isDirty, handleSave, saveNow, markSaved };
}
