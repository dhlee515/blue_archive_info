import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Check, Loader2, Search, X, ScanLine, Save } from 'lucide-react';
import { useAuthStore } from '@/stores/authStore';
import { isTauri } from '@/lib/runtime';
import type { InventoryMap } from '@/types/planner';
import { buildInventoryCatalog, elephIdsWithHoldings } from '../utils/inventoryCatalog';
import { getMaterialInfo } from '../utils/materialInfo';
import { getPlannerRepo } from '../utils/plannerRepoFactory';
import { usePlannerReloadKey } from '../utils/plannerEvents';
import { EMPTY_GAME_DATA, loadPlannerGameData } from '../utils/plannerGameData';
import BackupButtons from '../components/BackupButtons';
import InventoryItemRow from '../components/InventoryItemRow';
import OcrImportDialog from '../components/OcrImportDialog';

type SaveStatus = 'idle' | 'saving' | 'saved';

export default function InventoryPage() {
  const user = useAuthStore((s) => s.user);
  const repo = useMemo(() => getPlannerRepo(user?.id ?? null), [user?.id]);
  const isGuest = !user;
  // 동기화로 이 화면의 저장소가 교체되면 다시 불러온다 (저장 안 한 입력은 버림 — 옛 사본으로 덮어쓰지 않게)
  const reloadKey = usePlannerReloadKey(isGuest ? 'local' : 'cloud');

  const [gameData, setGameData] = useState(EMPTY_GAME_DATA);
  const { students: studentsData, items: itemsData, equipment: equipmentData } = gameData;
  const [inventory, setInventory] = useState<InventoryMap>({});
  /**
   * 엘레프 칸을 보여 줄 학생 id — 플래너 학생 + 불러올 때 보유량이 있던 엘레프.
   * 입력 중인 값(inventory)으로 계산하면 0 을 치는 순간 칸이 사라지므로 불러올 때만 정한다.
   */
  const [elephIds, setElephIds] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [selectedGroupIds, setSelectedGroupIds] = useState<Set<string>>(new Set());
  const [status, setStatus] = useState<SaveStatus>('idle');
  const [ocrOpen, setOcrOpen] = useState(false);

  const savedRef = useRef<InventoryMap>({});

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [gd, inv, planner] = await Promise.all([
          loadPlannerGameData(),
          repo.getInventory(),
          // 엘레프 칸 목록에만 쓰므로 실패해도 인벤토리는 보여 준다 (보유량 있는 엘레프만 표시)
          repo.getStudents().catch(() => []),
        ]);
        if (!mounted) return;
        setGameData(gd);
        setInventory(inv);
        savedRef.current = inv;
        setElephIds([...planner.map((p) => p.studentId), ...elephIdsWithHoldings(inv, gd.items)]);
      } catch (e) {
        console.error(e);
        if (mounted) setError('인벤토리 데이터를 불러오지 못했습니다.');
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [repo, reloadKey]);

  const isDirty = inventory !== savedRef.current;

  const handleSave = async () => {
    if (!isDirty || status === 'saving') return;
    const snapshot = inventory;
    setStatus('saving');
    try {
      await repo.updateInventory(snapshot);
      savedRef.current = snapshot;
      setStatus('saved');
    } catch (e) {
      console.error('인벤토리 저장 실패:', e);
      setStatus('idle');
    }
  };

  // "저장됨" 자동 소멸
  useEffect(() => {
    if (status !== 'saved') return;
    const timer = setTimeout(() => setStatus('idle'), 2000);
    return () => clearTimeout(timer);
  }, [status]);

  // 저장 안 된 변경이 있는 채로 페이지 떠나기 시도 시 브라우저 경고
  useEffect(() => {
    if (!isDirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty]);

  const catalog = useMemo(
    () => buildInventoryCatalog(equipmentData, studentsData, itemsData, elephIds),
    [equipmentData, studentsData, itemsData, elephIds],
  );

  // OCR 매칭용 — 모든 인벤토리 키 → MaterialInfo 맵
  const inventoryInfoMap = useMemo(() => {
    const m = new Map<string, ReturnType<typeof getMaterialInfo>>();
    for (const g of catalog) {
      for (const k of g.keys) {
        if (!m.has(k)) m.set(k, getMaterialInfo(k, itemsData, equipmentData));
      }
    }
    return m;
  }, [catalog, itemsData, equipmentData]);

  const toggleCategory = (id: string) => {
    setSelectedGroupIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleChange = useCallback((key: string, value: number) => {
    setInventory((prev) => ({ ...prev, [key]: value }));
  }, []);

  const searchLower = search.trim().toLowerCase();
  const matches = (key: string): boolean => {
    if (!searchLower) return true;
    const info = getMaterialInfo(key, itemsData, equipmentData);
    return info.name.toLowerCase().includes(searchLower);
  };

  // 카테고리 필터 — 비어있으면 전체, 아니면 선택된 그룹만 합집합. 검색 매칭까지 적용해 최종 표시 키 평탄화.
  const visibleKeys = useMemo(() => {
    const groups = selectedGroupIds.size === 0
      ? catalog
      : catalog.filter((g) => selectedGroupIds.has(g.id));
    const seen = new Set<string>();
    const out: string[] = [];
    for (const g of groups) {
      for (const k of g.keys) {
        if (seen.has(k)) continue;
        if (!matches(k)) continue;
        seen.add(k);
        out.push(k);
      }
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalog, selectedGroupIds, search, itemsData, equipmentData]);

  return (
    <div className="max-w-5xl mx-auto">
      <div className="flex items-start justify-between gap-2 mb-4">
        <div>
          <h1 className="text-3xl font-extrabold text-blue-900 dark:text-blue-300 tracking-tight">
            재화 인벤토리
          </h1>
          <p className="text-gray-500 dark:text-slate-400 mt-1 text-sm">
            현재 보유한 재화를 입력하세요. 플래너의 부족분 계산에 공유됩니다.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <SaveStatusLabel status={status} isDirty={isDirty} />
          <button
            type="button"
            onClick={handleSave}
            disabled={!isDirty || status === 'saving'}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-bold transition-colors ${
              isDirty && status !== 'saving'
                ? 'bg-blue-600 hover:bg-blue-700 text-white'
                : 'bg-gray-200 text-gray-400 dark:bg-slate-700 dark:text-slate-500 cursor-not-allowed'
            }`}
          >
            {status === 'saving' ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
            저장
          </button>
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <BackupButtons
          repo={repo}
          disabled={loading}
          onAfterImport={(backup) => {
            setInventory(backup.inventory);
            savedRef.current = backup.inventory;
            setElephIds([
              ...backup.students.map((s) => s.studentId),
              ...elephIdsWithHoldings(backup.inventory, itemsData),
            ]);
          }}
        />
        {isTauri() && (
          <button
            type="button"
            onClick={() => setOcrOpen(true)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-purple-300 bg-purple-50 hover:bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:hover:bg-purple-900/50 dark:text-purple-200 dark:border-purple-800 disabled:opacity-50 text-sm font-medium"
            title="인게임 캡처 이미지에서 항목/수량 자동 추출 (데스크탑 전용)"
          >
            <ScanLine size={16} /> 이미지에서 가져오기
          </button>
        )}
      </div>

      {isGuest && (
        <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 px-4 py-2 rounded-lg mb-4 text-sm flex items-center justify-between gap-2">
          <span>
            로그인하지 않은 상태입니다. 입력값은 이 브라우저에만 저장됩니다.
          </span>
          <Link
            to="/login"
            className="shrink-0 font-bold text-amber-900 dark:text-amber-200 underline hover:no-underline"
          >
            로그인 →
          </Link>
        </div>
      )}

      {/* 검색 + 카테고리 필터 */}
      <div className="sticky top-16 z-10 bg-gray-50 dark:bg-slate-900 -mx-2 px-2 py-2 mb-4 space-y-2">
        <div className="relative">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="아이템 이름으로 검색"
            className="w-full pl-10 pr-4 py-2.5 border border-gray-300 dark:border-slate-600 rounded-lg focus:ring-2 focus:ring-blue-500 focus:outline-none bg-white dark:bg-slate-700 dark:text-slate-100 shadow-sm"
          />
        </div>

        {!loading && catalog.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-gray-500 dark:text-slate-400 mr-1">카테고리:</span>
            {catalog.map((g) => {
              const active = selectedGroupIds.has(g.id);
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => toggleCategory(g.id)}
                  className={`px-2.5 py-1 text-xs rounded-full border transition-colors ${
                    active
                      ? 'bg-blue-600 text-white border-blue-600 hover:bg-blue-700'
                      : 'bg-white dark:bg-slate-800 text-gray-600 dark:text-slate-300 border-gray-300 dark:border-slate-600 hover:border-blue-400 dark:hover:border-blue-500'
                  }`}
                >
                  {g.name}
                  <span className={`ml-1 ${active ? 'opacity-80' : 'opacity-50'}`}>{g.keys.length}</span>
                </button>
              );
            })}
            {selectedGroupIds.size > 0 && (
              <button
                type="button"
                onClick={() => setSelectedGroupIds(new Set())}
                className="flex items-center gap-1 px-2 py-1 text-xs rounded-full text-gray-500 hover:text-gray-800 dark:text-slate-400 dark:hover:text-slate-200"
              >
                <X size={12} /> 필터 해제
              </button>
            )}
          </div>
        )}
      </div>

      {error && (
        <div className="bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 p-4 rounded-lg mb-4">
          {error}
        </div>
      )}

      {loading ? (
        <div className="text-center py-12 text-gray-400 dark:text-slate-500">불러오는 중...</div>
      ) : visibleKeys.length === 0 ? (
        <div className="text-center py-8 text-sm text-gray-500 dark:text-slate-400">
          {searchLower
            ? `"${search}" 에 매칭되는 아이템이 없습니다.`
            : '선택된 카테고리에 표시할 아이템이 없습니다.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
          {visibleKeys.map((key) => {
            const info = getMaterialInfo(key, itemsData, equipmentData);
            return (
              <InventoryItemRow
                key={key}
                info={info}
                value={inventory[key] ?? 0}
                onChange={(v) => handleChange(key, v)}
              />
            );
          })}
        </div>
      )}

      {ocrOpen && (
        <OcrImportDialog
          catalog={inventoryInfoMap}
          currentInventory={inventory}
          onClose={() => setOcrOpen(false)}
          onApply={async (next) => {
            // 백업 import 와 동일하게 즉시 저장 — 사용자가 다이얼로그에서 confirm 후 적용한 결과.
            setStatus('saving');
            try {
              await repo.updateInventory(next);
              savedRef.current = next;
              setInventory(next);
              setStatus('saved');
            } catch (e) {
              console.error('OCR 인벤토리 저장 실패:', e);
              setInventory(next);
              setStatus('idle');
            }
            setOcrOpen(false);
          }}
        />
      )}
    </div>
  );
}

function SaveStatusLabel({ status, isDirty }: { status: SaveStatus; isDirty: boolean }) {
  if (status === 'saving') {
    return (
      <span className="flex items-center gap-1 text-xs text-gray-500 dark:text-slate-400">
        <Loader2 size={14} className="animate-spin" />
        저장 중
      </span>
    );
  }
  if (status === 'saved') {
    return (
      <span className="flex items-center gap-1 text-xs text-green-600 dark:text-green-400">
        <Check size={14} />
        저장됨
      </span>
    );
  }
  if (isDirty) {
    return (
      <span className="text-xs font-medium text-amber-600 dark:text-amber-400">
        저장 안 됨
      </span>
    );
  }
  return null;
}
