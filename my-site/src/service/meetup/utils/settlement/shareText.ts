// 카톡 / 디스코드 붙여넣기용 정산 문구

import type { MeetupLedgerData } from '@/types/meetup';
import type { SettlementResult } from './compute';
import { nodeName } from './display';

/** 정산 문구 머리용 짧은 표기: "10/12" / "10/12~10/13" */
function shortPeriod(start: string | null, end: string | null): string {
  if (!start) return '';
  const md = (d: string) => d.slice(5).replace('-', '/');
  return !end || end === start ? md(start) : `${md(start)}~${md(end)}`;
}

/** 카톡 / 디스코드 붙여넣기용 정산 문구. account 는 저장하지 않는 입력값 */
export function buildShareText(
  title: string,
  meetupDate: string | null,
  meetupEndDate: string | null,
  data: MeetupLedgerData,
  result: SettlementResult,
  account: string,
): string {
  const lines: string[] = [];
  const period = shortPeriod(meetupDate, meetupEndDate);
  const date = period ? `${period} ` : '';
  lines.push(`[${date}${title.trim()} 정산]`);
  const s = result.summary;
  const parts: string[] = [];
  if (s.totalPrepaid > 0) parts.push(`선입금 ${s.totalPrepaid.toLocaleString('ko-KR')}`);
  parts.push(`총지출 ${s.totalExpense.toLocaleString('ko-KR')}`);
  lines.push(parts.join(' / '));
  lines.push('');

  if (result.transfers.length === 0) {
    lines.push('송금할 내역이 없습니다.');
  } else {
    const treasurer = data.participants.find((p) => p.id === data.treasurerId);
    const head = treasurer && result.transferMode === 'hub'
      ? `송금 (→ 총무 ${treasurer.name.trim()}${account.trim() ? `, ${account.trim()}` : ''})`
      : `송금${account.trim() ? ` (${account.trim()})` : ''}`;
    lines.push(head);
    for (const t of result.transfers) {
      lines.push(`· ${nodeName(data, t.from)} → ${nodeName(data, t.to)} ${t.amount.toLocaleString('ko-KR')}`);
    }
  }
  return lines.join('\n');
}
