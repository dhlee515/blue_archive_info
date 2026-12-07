// 포인트 누적형 이벤트 — 순수 계산 함수

import { addDays, daysBetween, todayKst } from '@/utils/date';

export interface PointAccumulationInput {
  /** 현재 보유 포인트 */
  currentPoints: number;
  /** 일일 평균 획득 포인트 */
  dailyAverage: number;
  /** 목표 포인트 */
  targetPoints: number;
  /** 종료일 'YYYY-MM-DD' (한국 시간 기준 그날까지) */
  endDate: string;
  /** 오늘 'YYYY-MM-DD' — 생략하면 한국 시간 기준 오늘 (테스트용 주입) */
  today?: string;
}

export interface PointAccumulationResult {
  /** 부족한 포인트 (음수면 초과) */
  remainingPoints: number;
  /** 남은 일수 (오늘 포함) */
  daysLeft: number;
  /** 일일 필요 포인트 */
  dailyRequired: number;
  /** 일일 평균 기준 달성 가능 여부 */
  canAchieve: boolean;
  /** 일일 평균 기준 예상 도달일 */
  expectedDate: string | null;
}

export function calcPointAccumulation(input: PointAccumulationInput): PointAccumulationResult {
  const { currentPoints, dailyAverage, targetPoints, endDate } = input;
  const today = input.today ?? todayKst();

  const remainingPoints = Math.max(0, targetPoints - currentPoints);

  // 남은 일수 (오늘 포함, 종료일까지)
  const daysLeft = Math.max(0, daysBetween(today, endDate) + 1);

  const dailyRequired = daysLeft > 0 ? Math.ceil(remainingPoints / daysLeft) : remainingPoints;

  // 이미 달성했으면 평균과 무관하게 가능
  const canAchieve =
    remainingPoints === 0 || (dailyAverage > 0 && dailyAverage * daysLeft >= remainingPoints);

  // 예상 도달일 — 오늘도 하루로 세므로(daysLeft 와 같은 기준) 하루치면 오늘, 이틀치면 내일
  let expectedDate: string | null = null;
  if (remainingPoints === 0) {
    expectedDate = today;
  } else if (dailyAverage > 0) {
    const daysNeeded = Math.ceil(remainingPoints / dailyAverage);
    expectedDate = addDays(today, daysNeeded - 1);
  }

  return {
    remainingPoints,
    daysLeft,
    dailyRequired,
    canAchieve,
    expectedDate,
  };
}
