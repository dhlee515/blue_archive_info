import { describe, expect, it } from 'vitest';
import { TARGET_DEFAULTS, defaultTargets, normalizeTargets } from './plannerTargets';

describe('TARGET_DEFAULTS', () => {
  it('화면 기본값은 모두 현재 = 목표 (비용 0 — 계산기가 없는 항목을 건너뛰는 것과 결과가 같다)', () => {
    const { gear, weapon, weaponStar, skills, potentials, bond } = TARGET_DEFAULTS;
    expect(gear.currentTier).toBe(gear.targetTier);
    expect(weapon.currentLevel).toBe(weapon.targetLevel);
    for (const r of [weaponStar, bond, ...Object.values(skills), ...Object.values(potentials)]) {
      expect(r.current).toBe(r.target);
    }
  });

  it('normalizeTargets 가 채운 트랙은 기본값의 사본 (고쳐도 기본값이 바뀌지 않게)', () => {
    const out = normalizeTargets({ skills: {}, potentials: {} });
    expect(out.skills).toEqual(TARGET_DEFAULTS.skills);
    expect(out.skills?.ex).not.toBe(TARGET_DEFAULTS.skills.ex);
    expect(out.potentials?.hp).not.toBe(TARGET_DEFAULTS.potentials.hp);
  });
});

describe('defaultTargets', () => {
  it('레벨 1 → 1 만, 호출마다 새 객체 (한쪽을 고쳐도 다음 학생에 새지 않게)', () => {
    const a = defaultTargets();
    expect(a).toEqual({ level: { current: 1, target: 1 } });
    a.level.target = 90;
    expect(defaultTargets().level.target).toBe(1);
    expect(normalizeTargets(defaultTargets())).toEqual(defaultTargets());
  });
});

describe('normalizeTargets', () => {
  it('객체가 아니면 레벨 1 → 1 만 있는 목표', () => {
    expect(normalizeTargets(null)).toEqual({ level: { current: 1, target: 1 } });
    expect(normalizeTargets('x')).toEqual({ level: { current: 1, target: 1 } });
    expect(normalizeTargets([])).toEqual({ level: { current: 1, target: 1 } });
  });

  it('올바른 값은 그대로, 모르는 필드도 보존 (새 버전 호환)', () => {
    const valid = {
      level: { current: 70, target: 90 },
      gear: { currentTier: 1, targetTier: 2 },
      weapon: { currentLevel: 30, targetLevel: 50 },
      weaponStar: { current: 1, target: 3 },
      bond: { current: 20, target: 50 },
      skills: {
        ex: { current: 3, target: 5 },
        normal: { current: 4, target: 10 },
        passive: { current: 4, target: 10 },
        sub: { current: 4, target: 10 },
      },
      potentials: { hp: { current: 0, target: 10 }, attack: { current: 5, target: 25 }, crit: { current: 0, target: 0 } },
      equipment: { current: [7, 7, 6], target: [9, 9, 8] },
      futureField: { anything: true },
    };
    expect(normalizeTargets(valid)).toEqual(valid);
  });

  it('level 이 비거나 한쪽만 있으면 채운다 · 소수는 버림', () => {
    expect(normalizeTargets({ level: {} }).level).toEqual({ current: 1, target: 1 });
    expect(normalizeTargets({ level: { current: 5 } }).level).toEqual({ current: 5, target: 5 });
    expect(normalizeTargets({ level: { current: 3.7, target: 'x' } }).level).toEqual({ current: 3, target: 3 });
  });

  it('없는 선택 항목은 없는 채로, 쓸 수 없는 모양이면 뺀다 (화면 기본값)', () => {
    const out = normalizeTargets({ level: { current: 1, target: 2 }, gear: 'broken', bond: { current: 'a' } });
    expect(out).not.toHaveProperty('gear');
    expect(out).not.toHaveProperty('bond');
    expect(out).not.toHaveProperty('weapon');
  });

  it('스킬 · 잠재 트랙 일부가 빠지면 그 트랙만 기본값 (스킬 1, 잠재 0)', () => {
    const out = normalizeTargets({
      skills: { ex: { current: 2, target: 5 } },
      potentials: { attack: { current: 3, target: 10 } },
    });
    expect(out.skills).toEqual({
      ex: { current: 2, target: 5 },
      normal: { current: 1, target: 1 },
      passive: { current: 1, target: 1 },
      sub: { current: 1, target: 1 },
    });
    expect(out.potentials).toEqual({
      hp: { current: 0, target: 0 },
      attack: { current: 3, target: 10 },
      crit: { current: 0, target: 0 },
    });
  });

  it('장비는 숫자 배열 두 개가 모두 있어야 남는다', () => {
    expect(normalizeTargets({ equipment: { current: [1, 2, 3], target: [4, 5, 6] } }).equipment)
      .toEqual({ current: [1, 2, 3], target: [4, 5, 6] });
    expect(normalizeTargets({ equipment: { current: [1, 'x'], target: [4, 5] } })).not.toHaveProperty('equipment');
    expect(normalizeTargets({ equipment: { current: [1] } })).not.toHaveProperty('equipment');
  });
});
