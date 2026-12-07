import { describe, expect, it } from 'vitest';
import type { SchaleDBItem, SchaleDBStudent } from '@/types/schaledb';
import { computeDeficit } from './aggregate';
import { calculateBondExp, calculateBondGifts, favorMultiplier } from './bondGifts';
import { calculateLevelCost } from './levelCost';
import { calculateExSkillCost, calculateNormalSkillCost, calculateSkillsCost } from './skills';

// 기대값은 data/planner/*.json 과 문서화된 누적값에서 직접 계산했다:
//   학생 레벨 expDelta = [0, 0, 10, 25, …], creditDelta = [0, 0, 70, 175, …], 1→90 누적 EXP 1,249,185
//   인연 expDelta = [0, 0, 15, 30, 30, …], 1→100 누적 240,225
//   일반 스킬 크레딧 [5k, 8k, 60k, 90k, 300k, 450k, 1.5M, 2.4M], 9→10 = 비의서(9999) 1 + 4M
//   EX 스킬 크레딧 [80k, 500k, 3M, 10M]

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

/** SkillMaterial 행 i = 재료 [100 + i] 를 (i + 1) 개 — 행 구분이 되도록 */
const skillStudent = {
  SkillMaterial: Array.from({ length: 8 }, (_, i) => [100 + i]),
  SkillMaterialAmount: Array.from({ length: 8 }, (_, i) => [i + 1]),
  SkillExMaterial: Array.from({ length: 4 }, (_, i) => [200 + i]),
  SkillExMaterialAmount: Array.from({ length: 4 }, (_, i) => [10 * (i + 1)]),
} as unknown as SchaleDBStudent;

describe('스킬 비용', () => {
  it('일반 스킬 1→3 = 행 0 · 1 + 크레딧 두 단계', () => {
    expect(calculateNormalSkillCost(skillStudent, { current: 1, target: 3 })).toEqual({
      '100': 1,
      '101': 2,
      credit: 5_000 + 8_000,
    });
  });

  it('일반 스킬 9→10 은 비의서 1개 + 400만 크레딧 (SchaleDB 밖 단계)', () => {
    expect(calculateNormalSkillCost(skillStudent, { current: 9, target: 10 })).toEqual({ '9999': 1, credit: 4_000_000 });
    expect(calculateNormalSkillCost(skillStudent, { current: 8, target: 10 })).toEqual({
      '107': 8,
      '9999': 1,
      credit: 2_400_000 + 4_000_000,
    });
  });

  it('EX 1→5 는 EX 재료 4행 + 크레딧 1,358만', () => {
    expect(calculateExSkillCost(skillStudent, { current: 1, target: 5 })).toEqual({
      '200': 10,
      '201': 20,
      '202': 30,
      '203': 40,
      credit: 80_000 + 500_000 + 3_000_000 + 10_000_000,
    });
  });

  it('목표가 현재 이하면 비용 없음', () => {
    expect(calculateNormalSkillCost(skillStudent, { current: 5, target: 3 })).toEqual({});
  });

  it('기본 · 강화 · 서브는 같은 재료를 쓰므로 세 트랙을 합친다', () => {
    const one = calculateNormalSkillCost(skillStudent, { current: 1, target: 2 });
    const all = calculateSkillsCost(skillStudent, {
      ex: { current: 1, target: 1 },
      normal: { current: 1, target: 2 },
      passive: { current: 1, target: 2 },
      sub: { current: 1, target: 2 },
    });
    expect(all).toEqual({ '100': one['100'] * 3, credit: one.credit * 3 });
  });
});

describe('computeDeficit', () => {
  it('보유량을 뺀 양수만 부족분', () => {
    const report = computeDeficit({ credit: 1000, '100': 5, '101': 2 }, { credit: 400, '100': 9 });
    expect(report.deficit).toEqual({ credit: 600, '101': 2 });
  });
});

describe('인연', () => {
  it('누적 인연 EXP', () => {
    expect(calculateBondExp(1, 2)).toBe(15);
    expect(calculateBondExp(2, 3)).toBe(30);
    expect(calculateBondExp(1, 100)).toBe(240_225);
    expect(calculateBondExp(20, 10)).toBe(0);
  });

  const student = { FavorItemTags: ['a', 'b'], FavorItemUniqueTags: ['u'] } as unknown as SchaleDBStudent;
  const item = (Id: number, ExpValue: number, Tags: string[]) =>
    ({ Id, ExpValue, Tags, Category: 'Favor' }) as unknown as SchaleDBItem;

  it('선물 배수 = 겹치는 태그 수(최대 3) + 1, 공통 태그 포함', () => {
    expect(favorMultiplier(student, item(1, 20, []), [])).toBe(1);
    expect(favorMultiplier(student, item(1, 20, ['a']), [])).toBe(2);
    expect(favorMultiplier(student, item(1, 20, ['a', 'u', 'c']), ['c'])).toBe(4);
    expect(favorMultiplier(student, item(1, 20, ['a', 'b', 'u', 'c']), ['c'])).toBe(4);
  });

  // 1→3 에 45 EXP 필요. A: 20 × 2배 = 40/개, B: 60 × 1배 = 60/개 → 배수 우선이라 A 가 먼저
  const giftA = item(1, 20, ['a']);
  const giftB = item(2, 60, []);
  const zero = item(3, 0, ['a', 'b', 'u']);

  it('보유분을 배수 높은 순으로 먼저 쓰고 (Phase A)', () => {
    const { recommended, shortfallExp } = calculateBondGifts(
      student, { current: 1, target: 3 }, { '1': 1, '2': 5 }, [], [giftA, giftB, zero],
    );
    expect(recommended).toEqual({ '1': 1, '2': 1 });
    expect(shortfallExp).toBe(0);
  });

  it('보유분이 없으면 가장 효율 좋은 선물로 채운다 (Phase B, 보유량 무관)', () => {
    const { recommended } = calculateBondGifts(student, { current: 1, target: 3 }, {}, [], [giftA, giftB]);
    expect(recommended).toEqual({ '1': 2 });
  });

  it('줄 수 있는 선물이 없으면 부족 EXP 로 남는다', () => {
    expect(calculateBondGifts(student, { current: 1, target: 3 }, {}, [], [zero])).toEqual({
      recommended: {},
      shortfallExp: 45,
    });
  });
});
