// 모임 기간 — 입력값(YYYY-MM-DD, 빈 문자열) ↔ 저장값(meetup_date · meetup_end_date) · 표시

/** 입력값 → 저장값. 끝일이 비었거나 시작일과 같으면 null (하루짜리) */
export function normalizePeriod(start: string, end: string): { meetupDate: string | null; meetupEndDate: string | null } {
  const s = start || null;
  const e = end && end !== start ? end : null;
  return { meetupDate: s, meetupEndDate: e };
}

/** 기간 입력 오류 (없으면 null) — DB check 제약과 같은 규칙 */
export function periodError(start: string, end: string): string | null {
  if (end && !start) return '시작일을 먼저 입력하세요.';
  if (start && end && end < start) return '끝일이 시작일보다 빠릅니다.';
  return null;
}

/** "2026-10-12" / "2026-10-12 ~ 10-13" / "2026-12-31 ~ 2027-01-01" */
export function formatPeriod(start: string | null, end: string | null): string {
  if (!start) return '날짜 미정';
  if (!end || end === start) return start;
  return `${start} ~ ${end.slice(0, 4) === start.slice(0, 4) ? end.slice(5) : end}`;
}
