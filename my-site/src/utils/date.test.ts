import { describe, expect, it } from 'vitest';
import { addDays, daysBetween, endOfDayKstMs, todayKst } from './date';

describe('todayKst', () => {
  it('한국 시간 자정을 기준으로 날짜가 바뀐다 (UTC 15:00 = KST 다음 날 00:00)', () => {
    expect(todayKst(new Date('2026-12-06T14:59:59Z'))).toBe('2026-12-06');
    expect(todayKst(new Date('2026-12-06T15:00:00Z'))).toBe('2026-12-07');
  });

  it('UTC 로는 아직 어제인 오전 시간도 KST 오늘로 본다', () => {
    // KST 2026-12-07 08:30 = UTC 2026-12-06 23:30
    expect(todayKst(new Date('2026-12-06T23:30:00Z'))).toBe('2026-12-07');
  });
});

describe('daysBetween', () => {
  it('같은 날은 0, 순서가 반대면 음수', () => {
    expect(daysBetween('2026-12-07', '2026-12-07')).toBe(0);
    expect(daysBetween('2026-12-10', '2026-12-07')).toBe(-3);
  });

  it('연말 · 윤년을 넘어도 달력 일수 그대로', () => {
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1);
    expect(daysBetween('2028-02-28', '2028-03-01')).toBe(2);
    expect(daysBetween('2027-02-28', '2027-03-01')).toBe(1);
  });
});

describe('addDays', () => {
  it('월 · 연 · 윤일 경계를 넘는다', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2026-12-07', 0)).toBe('2026-12-07');
  });

  it('daysBetween 과 역연산', () => {
    expect(daysBetween('2026-12-07', addDays('2026-12-07', 45))).toBe(45);
  });
});

describe('endOfDayKstMs', () => {
  it('그날이 끝나는 순간 = 다음 날 00:00 KST = 당일 15:00 UTC', () => {
    expect(endOfDayKstMs('2026-12-07')).toBe(Date.parse('2026-12-07T15:00:00Z'));
  });
});
