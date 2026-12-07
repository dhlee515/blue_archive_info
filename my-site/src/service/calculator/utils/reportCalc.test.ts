import { describe, expect, it } from 'vitest';
import { maxLevelFromExp } from './reportCalc';

// 학생 누적 EXP: [1] = 0, [2] = 10, [3] = 35, … [90] = 1,249,185

describe('maxLevelFromExp', () => {
  it('보유 EXP 로 넘을 수 있는 레벨까지, 남는 EXP 는 leftover', () => {
    expect(maxLevelFromExp(1, 0)).toEqual({ level: 1, leftover: 0 });
    expect(maxLevelFromExp(1, 10)).toEqual({ level: 2, leftover: 0 });
    expect(maxLevelFromExp(1, 34)).toEqual({ level: 2, leftover: 24 });
    expect(maxLevelFromExp(2, 25)).toEqual({ level: 3, leftover: 0 });
  });

  it('최대 레벨을 넘는 EXP 는 leftover 로, 음수 EXP 는 0 취급', () => {
    expect(maxLevelFromExp(1, 1_249_185 + 500)).toEqual({ level: 90, leftover: 500 });
    expect(maxLevelFromExp(30, -100)).toEqual({ level: 30, leftover: 0 });
  });
});
