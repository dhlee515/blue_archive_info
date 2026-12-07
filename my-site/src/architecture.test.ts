// 폴더 간 의존 규칙 검사 (PLAN_refactoring_2026-12 4-4, CLAUDE.md "Dependency rules").
// 소스의 `@/...` import (정적 · 동적) 를 읽어 아래 규칙을 어기면 실패한다. 테스트 파일은 검사하지 않는다.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC = __dirname;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return /\.(ts|tsx)$/.test(name) && !/\.test\.ts$/.test(name) ? [full] : [];
  });
}

/** 파일 → `@/` 로 시작하는 import 경로 ('@/' 뺀 나머지) */
const FILES = sourceFiles(SRC).map((full) => {
  const text = readFileSync(full, 'utf8');
  // from '…' · import('…') · 부수효과만 쓰는 import '…'
  const imports = [...text.matchAll(/(?:from\s+|import\s*\(\s*|import\s+)'@\/([^']+)'/g)].map((m) => m[1]);
  return { path: relative(SRC, full).split(sep).join('/'), imports };
});

/** `dir/` 아래 파일 중 허용 목록 밖을 import 하는 것 — "파일 → 경로" 로 */
function violations(dir: string, allowed: (target: string) => boolean): string[] {
  return FILES.filter((f) => f.path.startsWith(`${dir}/`)).flatMap((f) =>
    f.imports.filter((t) => !allowed(t)).map((t) => `${f.path} → @/${t}`),
  );
}

const under = (...prefixes: string[]) => (t: string) => prefixes.some((p) => t === p || t.startsWith(`${p}/`));

describe('폴더 간 의존 규칙', () => {
  it('types 는 다른 폴더를 import 하지 않는다', () => {
    expect(violations('types', under('types'))).toEqual([]);
  });

  it('utils 는 types 만', () => {
    expect(violations('utils', under('types', 'utils'))).toEqual([]);
  });

  it('lib 은 lib · types · utils 만 (repositories · 기능 폴더 X)', () => {
    expect(violations('lib', under('lib', 'types', 'utils'))).toEqual([]);
  });

  it('game (게임 규칙 · 표) 은 types · lib · utils · data 만 — 기능 폴더 X', () => {
    expect(violations('game', under('game', 'types', 'lib', 'utils', 'data'))).toEqual([]);
  });

  it('repositories 는 기능 폴더의 화면(components · pages · 화면 레지스트리)을 import 하지 않는다', () => {
    const ui = (t: string) =>
      t.startsWith('service/') && (/\/(components|pages|hooks)\//.test(t) || t.endsWith('/plugins/registry'));
    expect(violations('repositories', (t) => !ui(t) && !t.startsWith('components/') && !t.startsWith('stores/'))).toEqual([]);
  });

  it('공용 components 가 기능 폴더를 쓰는 것은 헤더 → 플래너 동기화뿐', () => {
    const allowed = new Set([
      'service/planner/components/SyncDialog',
      'service/planner/utils/plannerSync',
      'service/planner/utils/plannerEvents',
    ]);
    expect(violations('components', (t) => !t.startsWith('service/') || allowed.has(t))).toEqual([]);
  });

  it('계산기 ↔ 플래너는 서로 import 하지 않는다 (공통 규칙은 @/game)', () => {
    expect(violations('service/calculator', (t) => !t.startsWith('service/planner/'))).toEqual([]);
    expect(violations('service/planner', (t) => !t.startsWith('service/calculator/'))).toEqual([]);
  });

  it('페이지는 라우터만 import 한다', () => {
    const pageImports = FILES.flatMap((f) =>
      f.path === 'router/index.tsx'
        ? []
        : f.imports.filter((t) => /^service\/[^/]+\/pages\//.test(t)).map((t) => `${f.path} → @/${t}`),
    );
    expect(pageImports).toEqual([]);
  });
});
