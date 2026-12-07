// 비로그인 사용자용 플래너 저장소.
//
// 단일 키 'planner.local.v1' 에 학생 + 인벤토리를 함께 보관합니다.
// 백엔드는 KVStore 추상화를 통해 환경에 맞게 자동 선택됨:
//   - 웹: localStorage
//   - Tauri (데스크탑): @tauri-apps/plugin-store (파일시스템 JSON)

import type { InventoryMap, PlannerStudent, PlannerTargets } from '@/types/planner';
import { AppError } from '@/utils/AppError';
import { newId } from '@/utils/id';
import { kvstore, KVCorruptError } from '@/lib/kvstore';
import { normalizeTargets } from '@/service/planner/utils/plannerTargets';

const STORAGE_KEY = 'planner.local.v1';
/** 손상된 원본을 옮겨 두는 키 접두사 — 뒤에 보관 시각이 붙는다 */
const CORRUPT_KEY_PREFIX = `${STORAGE_KEY}.corrupt.`;
const LOCAL_USER_ID = '__local__';

interface LocalState {
  students: PlannerStudent[];
  inventory: InventoryMap;
}

const empty = (): LocalState => ({ students: [], inventory: {} });

// 손상 데이터 안내 — 저장소가 화면에 직접 알리지 않고, 화면(LocalDataNoticeBanner)이 구독한다
let corruptBackupKey: string | null = null;
/** 이미 보관 처리한(또는 처리 중인) 손상 원본 */
let quarantinedRaw: string | null = null;
const corruptListeners = new Set<(key: string | null) => void>();
const setCorruptBackupKey = (key: string | null) => {
  corruptBackupKey = key;
  corruptListeners.forEach((fn) => fn(key));
};

/** 저장된 학생 항목 정규화 — 쓸 수 없는 항목(id · studentId 없음)은 빼고, targets 는 모양을 맞춘다 */
function normalizeStudents(raw: unknown): PlannerStudent[] {
  if (!Array.isArray(raw)) return [];
  const out: PlannerStudent[] = [];
  raw.forEach((item, idx) => {
    if (typeof item !== 'object' || item === null) return;
    const s = item as Record<string, unknown>;
    if (typeof s.id !== 'string' || typeof s.studentId !== 'number') return;
    out.push({
      id: s.id,
      userId: LOCAL_USER_ID,
      studentId: s.studentId,
      targets: normalizeTargets(s.targets),
      sortOrder: typeof s.sortOrder === 'number' ? s.sortOrder : idx,
      createdAt: typeof s.createdAt === 'string' ? s.createdAt : '',
      updatedAt: typeof s.updatedAt === 'string' ? s.updatedAt : '',
    });
  });
  return out;
}

/**
 * 로컬 상태 읽기.
 * - 값 없음 → 빈 상태
 * - 손상(JSON 아님) → 원본 문자열을 `planner.local.v1.corrupt.<시각>` 에 옮기고 원래 키를 비운 뒤 빈 상태 + 안내.
 *   예전에는 손상을 빈 데이터로 취급해, 다음 추가 · 저장이 원본을 그대로 덮어썼다.
 * - 그 밖의 읽기 오류(Tauri 저장소 · IPC 등) → 오류. 빈 데이터로 착각해 덮어쓰지 않게 쓰기도 함께 실패한다.
 */
async function readState(): Promise<LocalState> {
  let parsed: Partial<LocalState> | null;
  try {
    parsed = await kvstore.get<Partial<LocalState>>(STORAGE_KEY);
  } catch (e) {
    if (e instanceof KVCorruptError) {
      // 학생 · 인벤토리를 동시에 읽는 화면이 많아 같은 손상본을 두 번 보관하지 않게 한다
      if (quarantinedRaw === e.raw) return empty();
      quarantinedRaw = e.raw;
      const backupKey = CORRUPT_KEY_PREFIX + new Date().toISOString();
      try {
        await kvstore.set(backupKey, e.raw);
        await kvstore.remove(STORAGE_KEY);
      } catch (err) {
        // 보관이 실패하면(용량 등) 원본을 지우지 않고 오류로 끝낸다 — 다음 읽기에서 다시 시도
        quarantinedRaw = null;
        throw new AppError('손상된 플래너 데이터를 보관하지 못했습니다. 브라우저 저장 공간을 확인해 주세요.', 'API_ERROR', err);
      }
      console.error(`로컬 플래너 데이터가 손상되어 원본을 ${backupKey} 에 보관했습니다.`);
      setCorruptBackupKey(backupKey);
      return empty();
    }
    throw new AppError('브라우저에 저장된 플래너 데이터를 읽지 못했습니다.', 'API_ERROR', e);
  }
  if (!parsed || typeof parsed !== 'object') return empty();
  return {
    students: normalizeStudents(parsed.students),
    inventory:
      parsed.inventory && typeof parsed.inventory === 'object'
        ? (parsed.inventory as InventoryMap)
        : {},
  };
}

async function writeState(state: LocalState): Promise<void> {
  await kvstore.set(STORAGE_KEY, state);
}

const now = () => new Date().toISOString();

export class LocalPlannerRepository {
  /** 손상된 로컬 데이터를 옮겨 둔 키 (안내용). 없으면 null */
  static getCorruptBackupKey(): string | null {
    return corruptBackupKey;
  }

  /** 손상 안내 변화 구독 — 해제 함수를 돌려준다 */
  static subscribeCorruption(fn: (key: string | null) => void): () => void {
    corruptListeners.add(fn);
    return () => {
      corruptListeners.delete(fn);
    };
  }

  static dismissCorruptNotice(): void {
    setCorruptBackupKey(null);
  }

  static async getStudents(): Promise<PlannerStudent[]> {
    const state = await readState();
    return [...state.students].sort((a, b) => a.sortOrder - b.sortOrder);
  }

  static async addStudent(
    studentId: number,
    targets: PlannerTargets,
  ): Promise<PlannerStudent> {
    const state = await readState();
    if (state.students.some((s) => s.studentId === studentId)) {
      throw new AppError('이미 플래너에 추가된 학생입니다.', 'API_ERROR');
    }
    const maxOrder =
      state.students.length > 0 ? Math.max(...state.students.map((s) => s.sortOrder)) : -1;
    const t = now();
    const newStudent: PlannerStudent = {
      id: newId(),
      userId: LOCAL_USER_ID,
      studentId,
      targets,
      sortOrder: maxOrder + 1,
      createdAt: t,
      updatedAt: t,
    };
    state.students.push(newStudent);
    await writeState(state);
    return newStudent;
  }

  static async updateStudent(
    id: string,
    patch: { targets?: PlannerTargets; sortOrder?: number },
  ): Promise<void> {
    const state = await readState();
    const idx = state.students.findIndex((s) => s.id === id);
    if (idx === -1) {
      throw new AppError(
        '이 학생이 다른 곳에서 삭제되었거나 바뀌었습니다. 새로고침한 뒤 다시 시도해 주세요.',
        'NOT_FOUND',
      );
    }
    const s = state.students[idx];
    state.students[idx] = {
      ...s,
      ...(patch.targets !== undefined && { targets: patch.targets }),
      ...(patch.sortOrder !== undefined && { sortOrder: patch.sortOrder }),
      updatedAt: now(),
    };
    await writeState(state);
  }

  static async removeStudent(id: string): Promise<void> {
    const state = await readState();
    state.students = state.students.filter((s) => s.id !== id);
    await writeState(state);
  }

  /**
   * 학생 목록을 주어진 목록으로 교체합니다 (백업 가져오기 · 클라우드 → 로컬 다운로드).
   * 클라우드 구현과 맞춰, 이미 있는 학생은 id 를 유지하고 목표 · 순서만 덮어씁니다.
   */
  static async replaceStudents(
    students: Array<{ studentId: number; targets: PlannerTargets; sortOrder: number }>,
  ): Promise<void> {
    const state = await readState();
    const t = now();
    const prevByStudent = new Map(state.students.map((s) => [s.studentId, s]));
    const seen = new Set<number>();
    state.students = students
      .filter((s) => {
        if (seen.has(s.studentId)) return false;
        seen.add(s.studentId);
        return true;
      })
      .map((s) => {
        const prev = prevByStudent.get(s.studentId);
        return {
          id: prev?.id ?? newId(),
          userId: LOCAL_USER_ID,
          studentId: s.studentId,
          targets: s.targets,
          sortOrder: s.sortOrder,
          createdAt: prev?.createdAt ?? t,
          updatedAt: t,
        };
      });
    await writeState(state);
  }

  static async reorderStudents(orderedIds: string[]): Promise<void> {
    const state = await readState();
    const orderMap = new Map(orderedIds.map((id, i) => [id, i]));
    state.students = state.students.map((s) => ({
      ...s,
      sortOrder: orderMap.get(s.id) ?? s.sortOrder,
    }));
    await writeState(state);
  }

  static async getInventory(): Promise<InventoryMap> {
    return (await readState()).inventory;
  }

  static async updateInventory(items: InventoryMap): Promise<void> {
    const state = await readState();
    state.inventory = items;
    await writeState(state);
  }
}
