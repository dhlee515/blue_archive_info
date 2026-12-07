import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

interface Props {
  title: ReactNode;
  onClose: () => void;
  /** 패널 폭 · 높이 (예: 'max-w-3xl max-h-[80vh]') */
  panelClassName?: string;
  children: ReactNode;
}

/**
 * 공통 모달 틀 — 어두운 배경 + 패널 + 제목 · 닫기(X) 머리글.
 * - 배경 클릭 · Esc · X 로 닫는다 (한글 입력 조합 중의 Esc 는 조합 취소라 닫지 않음)
 * - 열려 있는 동안 뒤 화면 스크롤을 막는다
 * - role="dialog" + aria-modal, 제목을 aria-labelledby 로 연결
 */
export default function Modal({ title, onClose, panelClassName = 'max-w-md', children }: Props) {
  const titleId = useId();
  // 부모가 매번 새 onClose 를 넘겨도 키 리스너를 다시 달지 않게
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.isComposing) onCloseRef.current();
    };
    document.addEventListener('keydown', onKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`bg-white dark:bg-slate-800 rounded-xl shadow-xl w-full flex flex-col overflow-hidden ${panelClassName}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between p-4 border-b border-gray-200 dark:border-slate-700">
          <h2 id={titleId} className="text-lg font-bold text-gray-800 dark:text-slate-100">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-gray-400 hover:text-gray-600 dark:hover:text-slate-200 hover:bg-gray-100 dark:hover:bg-slate-700"
            aria-label="닫기"
          >
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
