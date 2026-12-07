// 고유무기(Weapon) 레벨업 누적 EXP / 크레딧 + 성급별 레벨 상한
//
// 데이터 원본: src/data/planner/weapon_level.json
//   - expDelta, creditDelta : 인덱스 i 는 레벨 (i-1) → i 구간 비용
//   - 인덱스 0, 1 은 placeholder (0)
//   - starMaxLevels[starCount] = 해당 성급에서 도달 가능한 최대 레벨
//
// 출처: 게임 에셋 추출 기반 커뮤니티 자료 (sensei.lol / 나무위키 등)
//
// 주의: 이 테이블은 무기의 **레벨업** 비용만 다룸.
// 성급업(1→2→3→4성) 에 필요한 학생 엘레프 조각은 별도 리소스.

import weaponLevelData from '@/data/planner/weapon_level.json';
import type { WeaponRange, WeaponStarRange } from '@/types/planner';

/**
 * 성급별 레벨 상한.
 * 인덱스 = 성급(1~4), 0은 placeholder.
 *   WEAPON_STAR_MAX_LEVELS[1] = 30  (1성 최대)
 *   WEAPON_STAR_MAX_LEVELS[4] = 60  (4성 최대)
 */
export const WEAPON_STAR_MAX_LEVELS: readonly number[] = weaponLevelData.starMaxLevels;

function cumSum(arr: readonly number[]): number[] {
  const out: number[] = [];
  let sum = 0;
  for (const x of arr) {
    sum += x;
    out.push(sum);
  }
  return out;
}

/**
 * 누적 EXP — CUMULATIVE_WEAPON_EXP[level] = 레벨 1 에서 `level` 까지 총 EXP.
 * CUMULATIVE_WEAPON_EXP[1] = 0, CUMULATIVE_WEAPON_EXP[60] = 49_605.
 */
export const CUMULATIVE_WEAPON_EXP: readonly number[] = cumSum(weaponLevelData.expDelta);

/** 누적 크레딧 — 같은 인덱싱 규칙. CUMULATIVE_WEAPON_CREDIT[60] = 8_928_900 */
export const CUMULATIVE_WEAPON_CREDIT: readonly number[] = cumSum(weaponLevelData.creditDelta);

/**
 * 전무 성급 (1~8 통합 모델) → 도달 가능한 무기 레벨 max.
 *   1~4 (학생 본체 성급) : 무기 미해금 → 0
 *   5 (5성 / 전무 1성)   : 30
 *   6 (전무 2성)         : 40
 *   7 (전무 3성)         : 50
 *   8 (전무 4성)         : 60
 */
export function getWeaponMaxLevelForStar(weaponStar: number): number {
  if (weaponStar < 5) return 0;
  return WEAPON_STAR_MAX_LEVELS[weaponStar - 4] ?? 0;
}

/**
 * 전무 성급 → 그 단계가 시작되는 최소 무기 레벨.
 *   1~4 : 미해금 → 0
 *   5 (전무 1성) : 1 (해금 시점)
 *   6 (전무 2성) : 30 (전무 1성 max 도달 후 진입)
 *   7 (전무 3성) : 40
 *   8 (전무 4성) : 50
 */
export function getWeaponMinLevelForStar(weaponStar: number): number {
  if (weaponStar < 5) return 0;
  if (weaponStar === 5) return 1;
  return WEAPON_STAR_MAX_LEVELS[weaponStar - 5] ?? 0;
}

/**
 * 전무 성급을 바꿀 때 무기 레벨을 그 성급의 [최소, 최대] 안으로 맞춘다 (현재 · 목표 각각).
 * 예: 목표를 전무 2성(6)으로 올리면 목표 레벨이 30 미만이면 30 으로, 성급을 내리면 새 최대로 내린다.
 * 계산기는 이 제한을 검사하지 않는다 — 플래너 화면이 성급을 바꿀 때 이 함수로 맞춘다.
 */
export function clampWeaponToStar(weapon: WeaponRange, star: WeaponStarRange): WeaponRange {
  const clamp = (level: number, s: number) =>
    Math.max(getWeaponMinLevelForStar(s), Math.min(level, getWeaponMaxLevelForStar(s)));
  return {
    currentLevel: clamp(weapon.currentLevel, star.current),
    targetLevel: clamp(weapon.targetLevel, star.target),
  };
}
