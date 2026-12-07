// 날짜 유틸 — 이벤트 일정처럼 "한국 시간 기준 그날" 을 다룰 때 쓴다.
//
// `new Date().toISOString().slice(0, 10)` 은 UTC 날짜라 한국 시간 00:00~08:59 에는 어제가 되고,
// `new Date('YYYY-MM-DD')` 는 UTC 자정이라 시간대에 따라 하루가 어긋난다.
// 여기서는 날짜를 'YYYY-MM-DD' 문자열로만 주고받고, 계산은 정수 일수로 해서 브라우저 시간대의 영향을 받지 않게 한다.
// 게임 일정이 한국 시간 기준이므로 "오늘" 도 브라우저 시간대가 아니라 KST 로 정한다.

const DAY_MS = 24 * 60 * 60 * 1000;
/** 한국은 서머타임이 없어 +9 시간 고정 */
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

/** 한국 시간 기준 오늘 'YYYY-MM-DD' */
export function todayKst(now: Date = new Date()): string {
  return new Date(now.getTime() + KST_OFFSET_MS).toISOString().slice(0, 10);
}

/** 'YYYY-MM-DD' → 1970-01-01 부터 센 일수 */
function dayNumber(ymd: string): number {
  const [y, m, d] = ymd.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / DAY_MS);
}

/** to − from (일). 같은 날이면 0 */
export function daysBetween(from: string, to: string): number {
  return dayNumber(to) - dayNumber(from);
}

/** ymd 에서 n 일 뒤 'YYYY-MM-DD' */
export function addDays(ymd: string, n: number): string {
  return new Date((dayNumber(ymd) + n) * DAY_MS).toISOString().slice(0, 10);
}

/** 한국 시간으로 그날이 끝나는 순간(다음 날 00:00 KST)의 epoch ms — 카운트다운용 */
export function endOfDayKstMs(ymd: string): number {
  return (dayNumber(ymd) + 1) * DAY_MS - KST_OFFSET_MS;
}
