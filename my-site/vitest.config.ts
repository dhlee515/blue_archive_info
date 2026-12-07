// 테스트 설정 — vite.config.ts (별칭 `@/` 등) 를 그대로 쓰고 테스트 항목만 더한다.
// 대상은 UI 없는 순수 함수 (`src/**/*.test.ts`, Node 환경). `lib/supabase.ts` 는 import 하는 순간
// 환경 변수를 요구하므로 repository · 페이지는 테스트하지 않는다.
import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config';

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      include: ['src/**/*.test.ts'],
      environment: 'node',
    },
  }),
);
