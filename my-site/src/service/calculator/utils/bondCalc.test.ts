import { describe, expect, it } from 'vitest';
import type { SchaleDBItem, SchaleDBItemMap, SchaleDBStudent } from '@/types/schaledb';
import {
  buildGiftTable,
  choiceBoxValue,
  clampProgress,
  clampRank,
  holdingsExp,
  isLimitedGift,
  maxBondFromExp,
  rankSpan,
  requiredBondExp,
  suggestShortfall,
} from './bondCalc';

// 인연 누적 EXP: [1] = 0, [2] = 15, [3] = 45, … [100] = 240,225 (data/planner/bond_exp.json)

describe('랭크 · 진행 EXP', () => {
  it('clampRank: 1 ~ 100, 소수 버림', () => {
    expect(clampRank(0)).toBe(1);
    expect(clampRank(150)).toBe(100);
    expect(clampRank(3.9)).toBe(3);
  });

  it('rankSpan: 다음 랭크까지 구간 EXP, 최대 랭크면 0', () => {
    expect(rankSpan(1)).toBe(15);
    expect(rankSpan(2)).toBe(30);
    expect(rankSpan(100)).toBe(0);
  });

  it('clampProgress: 0 ~ 구간 − 1', () => {
    expect(clampProgress(1, 20)).toBe(14);
    expect(clampProgress(1, -5)).toBe(0);
    expect(clampProgress(100, 50)).toBe(0);
  });

  it('requiredBondExp: 진행 EXP 만큼 덜 필요', () => {
    expect(requiredBondExp(1, 0, 3)).toBe(45);
    expect(requiredBondExp(1, 10, 3)).toBe(35);
    expect(requiredBondExp(1, 0, 100)).toBe(240_225);
    expect(requiredBondExp(3, 0, 2)).toBe(0);
  });

  it('maxBondFromExp: 도달 랭크와 남는 EXP', () => {
    expect(maxBondFromExp(1, 0, 45)).toEqual({ rank: 3, leftover: 0 });
    expect(maxBondFromExp(1, 0, 44)).toEqual({ rank: 2, leftover: 29 });
    expect(maxBondFromExp(1, 10, 35)).toEqual({ rank: 3, leftover: 0 });
    expect(maxBondFromExp(100, 0, 999)).toEqual({ rank: 100, leftover: 999 });
  });
});

const item = (Id: number, over: Partial<Record<string, unknown>> = {}) =>
  ({ Id, Category: 'Favor', Rarity: 'SR', ExpValue: 20, Tags: [], Craftable: [false, true, false], ...over }) as unknown as SchaleDBItem;
const student = { FavorItemTags: ['love'], FavorItemUniqueTags: [] } as unknown as SchaleDBStudent;

describe('선물', () => {
  it('isLimitedGift: Global 에서 제조 · 상점 · 드랍 어디에도 없으면 한정', () => {
    expect(isLimitedGift(item(1))).toBe(false);
    expect(isLimitedGift(item(1, { Craftable: [true, false, false] }))).toBe(true);
    expect(isLimitedGift(item(1, { Craftable: undefined, Shop: [false, true, false] }))).toBe(false);
    expect(isLimitedGift(item(1, { Craftable: undefined }))).toBe(true);
  });

  it('buildGiftTable: 배수 → 개당 EXP → id 순, EXP 0 선물은 뺀다', () => {
    const table = buildGiftTable(
      student,
      [item(3, { ExpValue: 60 }), item(2, { Tags: ['love'] }), item(1, { Tags: ['love'] }), item(9, { ExpValue: 0 })],
      [],
    );
    expect(table.map((g) => [g.item.Id, g.mult, g.expPerItem])).toEqual([[1, 2, 40], [2, 2, 40], [3, 1, 60]]);
  });

  it('choiceBoxValue: 상자 내용물 중 이 학생 최고 효율', () => {
    const items: SchaleDBItemMap = {
      '1': item(1),
      '2': item(2, { Tags: ['love'] }),
    } as unknown as SchaleDBItemMap;
    const box = item(100, { Category: 'Consumable', Items: [{ Type: 'Item', Id: 1 }, { Type: 'Item', Id: 2 }] });
    expect(choiceBoxValue(student, box, items, []).best?.item.Id).toBe(2);
    expect(choiceBoxValue(student, item(101, { Items: [] }), items, []).best).toBeNull();
  });

  it('holdingsExp: 선물 + 상자 환산', () => {
    const gifts = buildGiftTable(student, [item(1, { Tags: ['love'] })], []);
    const boxes = [{ box: item(100), best: gifts[0] }];
    expect(holdingsExp(gifts, boxes, { '1': 3, '100': 2 })).toBe(3 * 40 + 2 * 40);
  });

  it('suggestShortfall: 제조 가능 SSR 최고 효율 1종 (동점 수) · 상자 개수', () => {
    const gifts = buildGiftTable(
      student,
      [
        item(10, { Rarity: 'SSR', ExpValue: 60 }),
        item(11, { Rarity: 'SSR', ExpValue: 60 }),
        item(12, { Rarity: 'SSR', ExpValue: 120, Craftable: [false, false, false] }), // 한정 → 제외
        item(13, { Rarity: 'SR', Tags: ['love'] }),
      ],
      [],
    );
    const boxes = [{ box: item(100), best: gifts.find((g) => g.item.Id === 13) ?? null }];
    const s = suggestShortfall(130, gifts, boxes);
    expect(s.ssr).toMatchObject({ count: 3, tiedCount: 1 });
    expect(s.ssr?.gift.item.Id).toBe(10);
    expect(s.box).toMatchObject({ count: 4 });
    expect(suggestShortfall(0, gifts, boxes)).toEqual({ ssr: null, box: null });
  });
});
