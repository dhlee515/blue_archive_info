import { describe, expect, it } from 'vitest';
import { enrichInventoryWithSyntheticTotals } from './syntheticExp';

describe('enrichInventoryWithSyntheticTotals', () => {
  it('합계 키를 채운 새 인벤토리 — 원본은 그대로, 예전 합계 값은 더해서 보존', () => {
    // 일반 활동 보고서(report:11) 500 EXP × 2
    const inv = { 'report:11': 2, student_exp: 7 };
    const out = enrichInventoryWithSyntheticTotals(inv);
    expect(out).toEqual({ 'report:11': 2, student_exp: 7 + 1_000, weapon_exp: 0 });
    expect(inv).toEqual({ 'report:11': 2, student_exp: 7 });
  });
});
