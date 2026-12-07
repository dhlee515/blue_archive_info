// SchaleDB 게임 데이터 로드 (localStorage TTL 캐시 경유) — 플래너 화면 · 인연 계산기 공통.
// 원본 SchaleDB 모양 그대로 쓴다 (학생 정보 화면은 schaledbStudentRepository 가 표시용 타입으로 변환한다).

import { fetchSchaleDB } from '@/lib/schaledbCache';
import type {
  SchaleDBConfig,
  SchaleDBEquipmentMap,
  SchaleDBItemMap,
  SchaleDBStudentMap,
} from '@/types/schaledb';

export interface GameData {
  students: SchaleDBStudentMap;
  items: SchaleDBItemMap;
  equipment: SchaleDBEquipmentMap;
}

/** 로드 완료 전 초기 state */
export const EMPTY_GAME_DATA: GameData = { students: {}, items: {}, equipment: {} };

export async function loadGameData(): Promise<GameData> {
  const [students, items, equipment] = await Promise.all([
    fetchSchaleDB<SchaleDBStudentMap>('students'),
    fetchSchaleDB<SchaleDBItemMap>('items'),
    fetchSchaleDB<SchaleDBEquipmentMap>('equipment'),
  ]);
  return { students, items, equipment };
}

/** 학생 · 아이템만 (장비 불필요한 화면 — 인연 계산기) */
export async function loadStudentsAndItems(): Promise<Pick<GameData, 'students' | 'items'>> {
  const [students, items] = await Promise.all([
    fetchSchaleDB<SchaleDBStudentMap>('students'),
    fetchSchaleDB<SchaleDBItemMap>('items'),
  ]);
  return { students, items };
}

/** 모든 학생 공통 선호 태그 (인연 선물 매칭용) */
export async function loadCommonFavorTags(): Promise<readonly string[]> {
  const config = await fetchSchaleDB<SchaleDBConfig>('config');
  return config.CommonFavorItemTags ?? [];
}
