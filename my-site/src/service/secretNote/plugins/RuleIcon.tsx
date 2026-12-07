import type { RuleIcon as RuleIconValue } from '@/types/secretNote';
import { lucideIconByName } from './rules/icons';

interface Props {
  value: RuleIconValue;
  className?: string;
}

/**
 * emoji 또는 lucide-react 아이콘을 렌더합니다.
 * - `"📋"` → emoji (부모 font-size 상속)
 * - `"lucide:Shield"` → lucide 컴포넌트 (className 으로 크기 지정). 편집기 선택 목록(`rules/icons.ts`)에 없는 이름은 "?"
 */
export function RuleIcon({ value, className = '' }: Props) {
  if (value.startsWith('lucide:')) {
    const Icon = lucideIconByName(value.slice('lucide:'.length));
    if (Icon) return <Icon className={className || 'w-4 h-4'} />;
    return <span className="text-xs text-red-500">?</span>;
  }
  return <span className={`leading-none ${className}`}>{value}</span>;
}
