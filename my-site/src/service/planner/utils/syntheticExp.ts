// 플래너 부족분 계산용 — EXP 아이템 보유량을 합계 키로.
//
// 필요 재료(RequiredMaterials)는 학생 / 무기 EXP 를 synthetic 키 `student_exp` · `weapon_exp` 로 센다
// (SchaleDB 아이템 id 가 없는 자원). 보유 쪽도 같은 키로 맞춰야 computeDeficit 이 비교할 수 있다.

import { aggregateStudentExp, aggregateWeaponExp } from '@/game/expItems';

/**
 * 인벤토리에 student_exp / weapon_exp 합계 키를 채워서 반환.
 * 기존 student_exp / weapon_exp 값(있을 경우, 레거시) 도 합산해 보존.
 * 원본 인벤토리는 변경하지 않음 (immutable).
 */
export function enrichInventoryWithSyntheticTotals(
  inventory: Record<string, number>,
): Record<string, number> {
  return {
    ...inventory,
    student_exp: (inventory.student_exp ?? 0) + aggregateStudentExp(inventory),
    weapon_exp: (inventory.weapon_exp ?? 0) + aggregateWeaponExp(inventory),
  };
}
