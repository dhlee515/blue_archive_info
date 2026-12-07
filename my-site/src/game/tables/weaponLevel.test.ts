import { describe, expect, it } from 'vitest';
import { clampWeaponToStar, getWeaponMaxLevelForStar, getWeaponMinLevelForStar } from './weaponLevel';

// 기대값 출처: data/planner/weapon_level.json starMaxLevels = [0, 30, 40, 50, 60] (전무 1~4성 최대)

describe('성급별 무기 레벨 범위', () => {
  it('학생 1~4성은 무기 미해금 (0), 전무 1성(5) 1~30 · 2성 30~40 · 3성 40~50 · 4성 50~60', () => {
    const range = (s: number) => [getWeaponMinLevelForStar(s), getWeaponMaxLevelForStar(s)];
    expect([1, 4].map(range)).toEqual([[0, 0], [0, 0]]);
    expect([5, 6, 7, 8].map(range)).toEqual([[1, 30], [30, 40], [40, 50], [50, 60]]);
  });
});

describe('clampWeaponToStar', () => {
  it('성급을 올리면 새 최소로 끌어올린다 (현재 · 목표 각각)', () => {
    expect(clampWeaponToStar({ currentLevel: 0, targetLevel: 0 }, { current: 5, target: 8 }))
      .toEqual({ currentLevel: 1, targetLevel: 50 });
  });

  it('성급을 내리면 새 최대로 내린다', () => {
    expect(clampWeaponToStar({ currentLevel: 35, targetLevel: 60 }, { current: 6, target: 6 }))
      .toEqual({ currentLevel: 35, targetLevel: 40 });
  });

  it('범위 안이면 그대로, 무기 미해금 성급이면 0', () => {
    expect(clampWeaponToStar({ currentLevel: 20, targetLevel: 45 }, { current: 5, target: 7 }))
      .toEqual({ currentLevel: 20, targetLevel: 45 });
    expect(clampWeaponToStar({ currentLevel: 20, targetLevel: 45 }, { current: 3, target: 4 }))
      .toEqual({ currentLevel: 0, targetLevel: 0 });
  });
});
