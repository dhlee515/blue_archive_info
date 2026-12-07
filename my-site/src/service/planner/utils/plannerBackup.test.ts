import { describe, expect, it } from 'vitest';
import { BACKUP_VERSION, parseBackup } from './plannerBackup';

const backup = (over: Record<string, unknown> = {}) =>
  JSON.stringify({ version: BACKUP_VERSION, exportedAt: '2026-12-01T00:00:00.000Z', students: [], inventory: {}, ...over });

describe('parseBackup — 거부', () => {
  it('JSON 이 아니면', () => {
    expect(() => parseBackup('{not json')).toThrow('파일을 JSON 으로 읽을 수 없습니다.');
  });

  it('버전이 다르면', () => {
    expect(() => parseBackup(backup({ version: 2 }))).toThrow('지원하지 않는 백업 버전');
  });

  it('students 가 배열이 아니거나 inventory 가 객체가 아니면', () => {
    expect(() => parseBackup(backup({ students: {} }))).toThrow('students 필드가 배열이 아닙니다.');
    expect(() => parseBackup(backup({ inventory: null }))).toThrow('inventory 필드가 객체가 아닙니다.');
  });

  it('학생 id 가 숫자가 아니거나 중복이거나, targets 가 객체가 아니면', () => {
    expect(() => parseBackup(backup({ students: [{ studentId: '10000', targets: {} }] }))).toThrow('studentId 가 숫자가 아닙니다');
    expect(() =>
      parseBackup(backup({ students: [{ studentId: 1, targets: {} }, { studentId: 1, targets: {} }] })),
    ).toThrow('중복된 학생 id 가 있습니다: 1');
    expect(() => parseBackup(backup({ students: [{ studentId: 1, targets: [] }] }))).toThrow('targets 가 올바르지 않습니다');
  });
});

describe('parseBackup — 정규화', () => {
  it('targets 는 normalizeTargets 로 고치고, sortOrder 가 없으면 순서대로', () => {
    const parsed = parseBackup(
      backup({
        students: [
          { studentId: 10, targets: { level: {} }, sortOrder: 5 },
          { studentId: 11, targets: { level: { current: 30, target: 60 } } },
        ],
      }),
    );
    expect(parsed.students).toEqual([
      { studentId: 10, targets: { level: { current: 1, target: 1 } }, sortOrder: 5 },
      { studentId: 11, targets: { level: { current: 30, target: 60 } }, sortOrder: 1 },
    ]);
  });

  it('인벤토리는 0 이상의 유한한 숫자만 (소수는 버림)', () => {
    const parsed = parseBackup(
      backup({ inventory: { credit: 1000.9, 'report:13': 5, bad: 'x', neg: -1, inf: null, zero: 0 } }),
    );
    expect(parsed.inventory).toEqual({ credit: 1000, 'report:13': 5, zero: 0 });
  });

  it('exportedAt 이 문자열이면 그대로', () => {
    expect(parseBackup(backup()).exportedAt).toBe('2026-12-01T00:00:00.000Z');
  });
});
