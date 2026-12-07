import { describe, expect, it } from 'vitest';
import {
  aggregateStudentExp,
  aggregateWeaponExp,
  breakdownStudentExp,
  enrichInventoryWithSyntheticTotals,
  getBonusSeriesIdsFor,
  WEAPON_PART_SERIES,
} from './expConversion';

// 활동 보고서 EXP: 초급 50 · 일반 500 · 상급 2,000 · 최상급 10,000 (report:10~13)

describe('EXP 합계', () => {
  it('보고서 보유량 × EXP', () => {
    expect(aggregateStudentExp({ 'report:10': 2, 'report:13': 1, credit: 999 })).toBe(100 + 10_000);
  });

  it('무기 EXP 는 무기 부품만 (장비 강화석 제외, 1.0배)', () => {
    const part = WEAPON_PART_SERIES.A.items[0];
    expect(aggregateWeaponExp({ [part.key]: 3, 'estone:1': 100 })).toBe(part.exp * 3);
  });

  it('합계 키를 채운 새 인벤토리 — 원본은 그대로, 예전 합계 값은 더해서 보존', () => {
    const inv = { 'report:11': 2, student_exp: 7 };
    const out = enrichInventoryWithSyntheticTotals(inv);
    expect(out).toEqual({ 'report:11': 2, student_exp: 7 + 1_000, weapon_exp: 0 });
    expect(inv).toEqual({ 'report:11': 2, student_exp: 7 });
  });
});

describe('breakdownStudentExp', () => {
  it('큰 등급부터 내림, 마지막 등급은 올림 (합계가 조금 넘을 수 있음)', () => {
    const rows = (n: number) => breakdownStudentExp(n).map((r) => [r.source.key, r.count]);
    expect(rows(10_050)).toEqual([['report:13', 1], ['report:10', 1]]);
    expect(rows(12_345)).toEqual([['report:13', 1], ['report:12', 1], ['report:10', 7]]);
    expect(rows(0)).toEqual([]);
  });
});

describe('getBonusSeriesIdsFor', () => {
  it('공이(Z) 는 모든 무기, 나머지는 해당 무기 타입만', () => {
    expect(getBonusSeriesIdsFor('SG')).toEqual(expect.arrayContaining(['A', 'Z']));
    expect(getBonusSeriesIdsFor('없는타입')).toEqual(['Z']);
  });
});
