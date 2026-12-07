import { describe, expect, it } from 'vitest';
import type { NoteType } from '@/types/secretNote';
import { getCodec } from './codecs';
import { CURATED_LUCIDE_ICONS, lucideIconByName } from './rules/icons';
import { rulesCodec } from './rules/codec';

describe('노트 codec', () => {
  it('자유 본문: HTML 이 content 로 왕복', () => {
    const codec = getCodec('free');
    const saved = codec.serialize('<p>공지</p>');
    expect(saved).toEqual({ content: '<p>공지</p>', structuredData: null });
    expect(codec.deserialize(saved)).toBe('<p>공지</p>');
  });

  it('규칙 공지: structured_data 로 왕복, 없으면 빈 값', () => {
    const codec = getCodec('rules');
    const data = { heading: '규칙', sections: [] };
    const saved = codec.serialize(data);
    expect(saved).toEqual({ content: '', structuredData: data });
    expect(codec.deserialize(saved)).toEqual(data);
    expect(codec.deserialize({ content: '', structuredData: null })).toEqual({ heading: '', sections: [] });
  });

  it('규칙 공지: 예전 노트의 빠진 섹션 · 항목 id 를 불러올 때 채운다 (원본은 그대로, id 가 다 있으면 같은 객체)', () => {
    const item = { icon: '📌', color: 'blue', title: '규칙' } as const;
    const old = { heading: '', sections: [{ label: 'A', items: [item, { ...item, id: 'i2' }] }, { id: 's2', label: 'B', items: [] }] };
    const loaded = rulesCodec.deserialize({ content: '', structuredData: old });

    expect(loaded.sections[0].id).toBeTruthy();
    expect(loaded.sections[0].items[0].id).toBeTruthy();
    expect(loaded.sections[0].items[1]).toBe(old.sections[0].items[1]);
    expect(loaded.sections[1]).toBe(old.sections[1]);
    expect(old.sections[0]).not.toHaveProperty('id');
    expect(old.sections[0].items[0]).not.toHaveProperty('id');

    expect(rulesCodec.deserialize({ content: '', structuredData: loaded })).toBe(loaded);
  });

  it('createEmpty 는 매번 새 객체 (편집 중 수정이 다음 새 노트로 새지 않게)', () => {
    const codec = getCodec('rules');
    const a = codec.createEmpty();
    a.sections.push({});
    expect(codec.createEmpty().sections).toEqual([]);
  });

  it('모르는 타입이면 오류', () => {
    expect(() => getCodec('nope' as NoteType)).toThrow('Unknown note type');
  });
});

describe('규칙 노트 아이콘', () => {
  it('선택 목록 70개, 이름으로 찾는다', () => {
    expect(CURATED_LUCIDE_ICONS).toHaveLength(70);
    expect(lucideIconByName('Shield')).toBeDefined();
    expect(lucideIconByName('NotAnIcon')).toBeUndefined();
    expect(lucideIconByName('constructor')).toBeUndefined();
  });

  it('저장된 규칙 노트가 쓰는 아이콘 10종이 목록에 남아 있다 (2026-12-07 DB 조회 기준 — 빼면 "?" 로 보인다)', () => {
    const used = ['AlertTriangle', 'Ban', 'DollarSign', 'Image', 'Link', 'Megaphone', 'ShieldAlert', 'User', 'Users', 'UserX'];
    for (const name of used) expect(lucideIconByName(name), name).toBeDefined();
  });
});
