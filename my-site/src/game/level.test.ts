import { describe, expect, it } from 'vitest';
import { calculateLevelCost } from './level';

// 학생 레벨 expDelta = [0, 0, 10, 25, …], creditDelta = [0, 0, 70, 175, …], 1→90 누적 EXP 1,249,185
// (data/planner/student_level.json)

describe('calculateLevelCost', () => {
  it('구간 비용 = 누적표 차이', () => {
    expect(calculateLevelCost(1, 2)).toEqual({ exp: 10, credits: 70 });
    expect(calculateLevelCost(2, 3)).toEqual({ exp: 25, credits: 175 });
    expect(calculateLevelCost(1, 90).exp).toBe(1_249_185);
  });

  it('목표가 현재 이하면 0, 범위 밖은 1~90 으로 자른다', () => {
    expect(calculateLevelCost(50, 40)).toEqual({ exp: 0, credits: 0 });
    expect(calculateLevelCost(0, 200)).toEqual(calculateLevelCost(1, 90));
  });
});
