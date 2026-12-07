// 플래너 화면 공통 — 저장소 선택 · 데이터 불러오기 · 부족분 계산.
// 육성 플래너 · 학생 상세 · 인벤토리 세 화면이 같은 로딩 effect 를 각자 복사하고 있었다.

import { useEffect, useMemo, useRef, useState } from 'react';
import type { InventoryMap, PlannerStudent } from '@/types/planner';
import { useAuthStore } from '@/stores/authStore';
import { aggregateAllWithBond, computeDeficit } from '../utils/cultivationCalculator';
import { enrichInventoryWithSyntheticTotals } from '../utils/expConversion';
import { getPlannerRepo } from '../utils/plannerRepoFactory';
import { usePlannerReloadKey } from '../utils/plannerEvents';
import { EMPTY_GAME_DATA, loadCommonFavorTags, loadPlannerGameData, type PlannerGameData } from '../utils/plannerGameData';

export interface PlannerLoaded {
  gameData: PlannerGameData;
  commonFavorTags: readonly string[];
  plannerStudents: PlannerStudent[];
  inventory: InventoryMap;
}

interface Options {
  /** 인연 선물 매칭용 공통 태그(config) 도 불러올지 — 인벤토리 화면은 필요 없다 (기본 true) */
  withFavorTags?: boolean;
  /** 학생 목록을 못 불러와도 실패로 보지 않고 빈 목록 — 인벤토리 화면은 엘레프 칸에만 쓴다 (기본 false) */
  studentsOptional?: boolean;
  /**
   * 불러온 직후 한 번 — 상태 설정과 같은 렌더에 반영된다.
   * 불러온 값을 기준으로 고정할 것(저장 기준 ref, 보여 줄 칸 목록)을 여기서 정한다.
   */
  onLoaded?: (data: PlannerLoaded) => void;
}

/**
 * 로그인 여부에 맞는 저장소(클라우드 / 로컬)로 게임 데이터 · 학생 · 인벤토리를 불러온다.
 * 동기화로 이 저장소가 교체되면(notifyPlannerReplaced) 다시 불러온다 — 화면의 저장 안 한 입력은 버려진다.
 * `failed` 이면 각 화면이 자기 문구로 안내한다.
 */
export function usePlannerData(options: Options = {}) {
  const { withFavorTags = true, studentsOptional = false } = options;
  const user = useAuthStore((s) => s.user);
  const repo = useMemo(() => getPlannerRepo(user?.id ?? null), [user?.id]);
  const isGuest = !user;
  const reloadKey = usePlannerReloadKey(isGuest ? 'local' : 'cloud');

  const [gameData, setGameData] = useState<PlannerGameData>(EMPTY_GAME_DATA);
  const [commonFavorTags, setCommonFavorTags] = useState<readonly string[]>([]);
  const [plannerStudents, setPlannerStudents] = useState<PlannerStudent[]>([]);
  const [inventory, setInventory] = useState<InventoryMap>({});
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  // 화면이 매번 새 콜백을 넘겨도 다시 불러오지 않게
  const onLoadedRef = useRef(options.onLoaded);
  useEffect(() => {
    onLoadedRef.current = options.onLoaded;
  });

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [gd, favorTags, students, inv] = await Promise.all([
          loadPlannerGameData(),
          withFavorTags ? loadCommonFavorTags() : Promise.resolve([] as readonly string[]),
          studentsOptional ? repo.getStudents().catch(() => [] as PlannerStudent[]) : repo.getStudents(),
          repo.getInventory(),
        ]);
        if (!mounted) return;
        setGameData(gd);
        setCommonFavorTags(favorTags);
        setPlannerStudents(students);
        setInventory(inv);
        setFailed(false);
        onLoadedRef.current?.({ gameData: gd, commonFavorTags: favorTags, plannerStudents: students, inventory: inv });
      } catch (e) {
        console.error(e);
        if (mounted) setFailed(true);
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [repo, reloadKey, withFavorTags, studentsOptional]);

  return {
    repo,
    isGuest,
    /** 동기화로 다시 불러올 때마다 바뀐다 — 내부 상태를 가진 자식(StudentCard)을 새로 마운트하는 key 로 */
    reloadKey,
    loading,
    failed,
    gameData,
    commonFavorTags,
    plannerStudents,
    setPlannerStudents,
    inventory,
    setInventory,
  };
}

/**
 * 학생들의 필요 재료(인연 권장 포함) → 보유 인벤토리(EXP 아이템은 합계로 환산)와 비교한 부족분.
 * `students` 는 메모된 배열을 넘길 것 (매 렌더 새 배열이면 매번 다시 계산한다).
 */
export function usePlannerDeficit(
  students: readonly PlannerStudent[],
  gameData: PlannerGameData,
  inventory: InventoryMap,
  commonFavorTags: readonly string[],
) {
  const aggregate = useMemo(
    () => aggregateAllWithBond([...students], gameData.students, gameData.equipment, gameData.items, inventory, commonFavorTags),
    [students, gameData, inventory, commonFavorTags],
  );
  const deficitReport = useMemo(
    () => computeDeficit(aggregate.required, enrichInventoryWithSyntheticTotals(inventory)),
    [aggregate.required, inventory],
  );
  return { aggregate, deficitReport };
}
