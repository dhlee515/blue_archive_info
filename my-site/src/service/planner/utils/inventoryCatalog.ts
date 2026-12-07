// 재화 인벤토리 페이지의 그룹 구조 빌더.
//
// 그룹 (이 순서로 나옴):
//  - synthetic        : 크레딧 (단일)
//  - student-reports  : 활동 보고서 4종 (학생 EXP 환산용 — exp_conversion.json)
//  - weapon-parts     : 무기 부품 단일 그룹 (4시리즈 × 4등급 = 16종, 시리즈→등급 순 정렬)
//  - equipment-stones : 장비 강화석 4등급 (일반 장비 레벨업용 — 현재 보유량 입력만, 환산 미적용)
//  - eleph            : 학생 고유 엘레프 (전무 성급업 재화). 키 = 학생 id (= SchaleDB items 의 SecretStone id).
//                       모든 학생이 아니라 호출부가 넘긴 학생만 (플래너 학생 + 이미 보유량이 있는 엘레프)
//  - wb               : 교양 WB (잠재력)
//  - skill-books / skill-cds : 기술 노트 + 비의서 / 전술 교육 BD
//  - pieces           : 장비 설계도면 단일 그룹 (카테고리 → 티어 순)
//  - gear-favor       : 선물 (Favor 전체) + 선물 선택 상자
//  - artifacts        : 오파츠 조각 (Material/Artifact) — 애장품 + 스킬업 공용
//  - gear-other       : 애장품 재료 중 위에 안 들어간 것 (방어적, 보통 비어 있음)
//
// 장비 설계도면 판별: `!eq.Recipe && eq.MaxLevel === 1`
//
// 애장품 재료 수집: 모든 학생의 Gear.TierUpMaterial id 를 itemsData 로 lookup,
//   Category 로 애착 선물 / 오파츠 분리. Artifact 는 스킬업과 공용이므로 별도 섹션.

import type { SchaleDBEquipment, SchaleDBItem, SchaleDBStudent } from '@/types/schaledb';
import { STUDENT_REPORTS, WEAPON_PART_SERIES, EQUIPMENT_STONES } from './expConversion';
import { getFavorChoiceBoxes } from './cultivationCalculator/bondGifts';

const CATEGORY_LABEL: Record<string, string> = {
  Hat: '모자',
  Hairpin: '머리핀',
  Shoes: '신발',
  Bag: '가방',
  Charm: '부적',
  Watch: '시계',
  Gloves: '장갑',
  Badge: '배지',
  Necklace: '목걸이',
};

const CATEGORY_ORDER = Object.keys(CATEGORY_LABEL);

export interface CatalogGroup {
  id: string;
  name: string;
  keys: string[];
  /** 페이지 초기 진입 시 기본 펼침 여부 */
  defaultOpen?: boolean;
  /** 선택적 도움말 텍스트 */
  hint?: string;
}

const byIdAsc = (a: string, b: string) => Number(a) - Number(b);

/** 엘레프 아이템 판별 — SchaleDB items 에서 학생 id 와 같은 id 의 SecretStone */
const isEleph = (item: SchaleDBItem | undefined) => item?.Category === 'SecretStone';

/** 인벤토리에 보유량(> 0)이 입력된 엘레프의 학생 id. 플래너에서 학생을 빼도 입력 칸이 남게 할 때 쓴다 */
export function elephIdsWithHoldings(
  inventory: Record<string, number>,
  itemsData: Record<string, SchaleDBItem>,
): number[] {
  return Object.entries(inventory)
    .filter(([k, v]) => v > 0 && isEleph(itemsData[k]))
    .map(([k]) => Number(k));
}

export function buildInventoryCatalog(
  equipmentData: Record<string, SchaleDBEquipment>,
  studentsData: Record<string, SchaleDBStudent>,
  itemsData: Record<string, SchaleDBItem>,
  /** 엘레프 칸을 보여 줄 학생 id (순서 유지, 중복 · 아이템 없는 id 는 제외) */
  elephStudentIds: number[] = [],
): CatalogGroup[] {
  const groups: CatalogGroup[] = [];

  // 1) 크레딧 (단일)
  groups.push({
    id: 'synthetic',
    name: '크레딧',
    keys: ['credit'],
    defaultOpen: true,
  });

  // 2) 학생 활동 보고서
  groups.push({
    id: 'student-reports',
    name: '활동 보고서 (학생 EXP)',
    keys: STUDENT_REPORTS.map((it) => it.key),
    defaultOpen: true,
    hint: '학생 레벨업에 사용. 등급별로 입력하면 합계 EXP 로 환산해 부족분을 계산합니다.',
  });

  // 3) 무기 부품 — 단일 그룹 (4시리즈 × 4등급 = 16개). 시리즈→등급 순.
  const allWeaponPartKeys: string[] = [];
  const bonusHints: string[] = [];
  for (const series of Object.values(WEAPON_PART_SERIES)) {
    for (const item of series.items) allWeaponPartKeys.push(item.key);
    const bonusLabel = series.bonusWeaponTypes.includes('*')
      ? '모든 무기'
      : series.bonusWeaponTypes.join('/');
    bonusHints.push(`${series.label}(${bonusLabel})`);
  }
  groups.push({
    id: 'weapon-parts',
    name: '무기 부품',
    keys: allWeaponPartKeys,
    hint: `${bonusHints.join(' · ')} — 무기 타입 매칭 시 1.5× 보너스 (학생 카드에 표시)`,
  });

  // 4) 장비 강화석 (equipment.min.json 의 Exp 카테고리) — 일반 장비 레벨업용
  groups.push({
    id: 'equipment-stones',
    name: '장비 강화석',
    keys: EQUIPMENT_STONES.map((it) => it.key),
    hint: '일반 장비 레벨업에 사용. 현재 플래너는 보유량 입력만 받으며 부족 계산에는 미반영 (장비 레벨업은 향후 확장).',
  });

  // 4-b) 엘레프 — 전무 성급 계산이 키 String(student.Id) 로 요구량을 잡으므로 같은 키로 입력받는다
  const elephKeys = [...new Set(elephStudentIds.map(String))].filter((k) => isEleph(itemsData[k]));
  if (elephKeys.length > 0) {
    groups.push({
      id: 'eleph',
      name: '엘레프',
      keys: elephKeys,
      hint: '전무 성급 강화에 사용. 플래너에 담긴 학생과 보유량을 입력해 둔 학생만 표시합니다.',
    });
  }

  // 5) 스킬 노트 (BookItem) + 비의서 — 일반 스킬 1~10
  // 5-b) WB (잠재력 강화) — id 2000/2001/2002 (체육/사격/위생)
  const WB_IDS = [2000, 2001, 2002];
  const wbKeys = WB_IDS.map((id) => String(id)).filter((k) => itemsData[k] !== undefined);
  if (wbKeys.length > 0) {
    groups.push({
      id: 'wb',
      name: '교양 WB (잠재력)',
      keys: wbKeys,
      hint: '잠재력 강화에 사용. 체육 = 체력, 사격 = 공격, 위생 = 치명.',
    });
  }

  // 5-c) 전술 교육 BD (CDItem) — EX 스킬 1~5
  // 학교별 12계열 × 4등급 = 48개. 학교명은 Name 에 "(학교명)" 으로 들어있어 검색으로 식별.
  const bookKeys: string[] = [];
  const cdKeys: string[] = [];
  for (const it of Object.values(itemsData)) {
    if (it.Category !== 'Material') continue;
    if (it.SubCategory === 'BookItem') bookKeys.push(String(it.Id));
    else if (it.SubCategory === 'CDItem') cdKeys.push(String(it.Id));
  }
  bookKeys.sort(byIdAsc);
  cdKeys.sort(byIdAsc);

  if (bookKeys.length > 0) {
    groups.push({
      id: 'skill-books',
      name: '기술 노트 (일반 스킬)',
      keys: bookKeys,
      hint: '기본/강화/서브 스킬 1~9 강화에 사용. 9→10 (M단계) 은 비의서 1개 + 크레딧 4M.',
    });
  }
  if (cdKeys.length > 0) {
    groups.push({
      id: 'skill-cds',
      name: '전술 교육 BD (EX 스킬)',
      keys: cdKeys,
      hint: 'EX 스킬 1~5 강화에 사용. 학교별 12계열 × 4등급.',
    });
  }

  // 6) 장비 설계도면 — 단일 그룹. 카테고리(모자/머리핀/...) 순 → 티어 오름차순.
  const pieces: SchaleDBEquipment[] = [];
  for (const eq of Object.values(equipmentData)) {
    const isPiece = !eq.Recipe && eq.MaxLevel === 1;
    if (isPiece) pieces.push(eq);
  }
  const categoryRank = (cat: string) => {
    const idx = CATEGORY_ORDER.indexOf(cat);
    return idx === -1 ? CATEGORY_ORDER.length : idx;
  };
  pieces.sort((a, b) => {
    const ra = categoryRank(a.Category);
    const rb = categoryRank(b.Category);
    if (ra !== rb) return ra - rb;
    return a.Tier - b.Tier;
  });
  if (pieces.length > 0) {
    groups.push({
      id: 'pieces',
      name: '장비 설계도면',
      keys: pieces.map((p) => String(p.Id)),
      hint: '일반 장비 제작 시 사용. 카테고리 → 티어 순.',
    });
  }

  // 7) 선물 (Favor 카테고리 전체) — 애장품 강화 + 인연랭크 까페 양쪽에 공용.
  //    itemsData 의 모든 Favor 아이템을 포함 (gear 미사용 인연 전용도 모두).
  //    + 선물 택1 상자 (선물 선택 상자) 는 그룹 끝에 덧붙임.
  const favorKeys: string[] = [];
  for (const [id, item] of Object.entries(itemsData)) {
    if (item.Category === 'Favor') favorKeys.push(id);
  }
  const favorBoxKeys = getFavorChoiceBoxes(itemsData).map((it) => String(it.Id)).sort(byIdAsc);

  // 8) 오파츠 (Material/Artifact) — 애장품 + 스킬 공용. itemsData 전체 스캔.
  const artifactKeys: string[] = Object.values(itemsData)
    .filter((it) => it.Category === 'Material' && it.SubCategory === 'Artifact')
    .map((it) => String(it.Id));

  // 9) 기타 — gear 재료 중 Favor / Artifact 가 아닌 항목 (방어적 분기, 보통 비어있음).
  const gearMaterialIds = new Set<string>();
  for (const s of Object.values(studentsData)) {
    const mats = s.Gear?.TierUpMaterial;
    if (!mats) continue;
    for (const row of mats) {
      for (const id of row) gearMaterialIds.add(String(id));
    }
  }
  const unclassifiedKeys: string[] = [];
  for (const id of gearMaterialIds) {
    const item = itemsData[id];
    if (!item) {
      unclassifiedKeys.push(id);
      continue;
    }
    if (item.Category === 'Favor') continue;
    if (item.Category === 'Material' && item.SubCategory === 'Artifact') continue;
    unclassifiedKeys.push(id);
  }

  if (favorKeys.length > 0) {
    groups.push({
      id: 'gear-favor',
      name: '선물 (애장품 + 인연)',
      keys: [...favorKeys.sort(byIdAsc), ...favorBoxKeys],
      hint: '애장품 강화 + 인연랭크 까페 선물 양쪽에 공용으로 소모됩니다. SchaleDB Favor 카테고리 전체 + 선물 선택 상자 (SR 선물 중 택1).',
    });
  }
  if (artifactKeys.length > 0) {
    groups.push({
      id: 'artifacts',
      name: '오파츠 (스킬·애장품 공용)',
      keys: artifactKeys.sort(byIdAsc),
      hint: '애장품 강화와 스킬 강화에 공용으로 사용되는 아티팩트 조각.',
    });
  }
  if (unclassifiedKeys.length > 0) {
    groups.push({
      id: 'gear-other',
      name: '애장품 — 기타 재료',
      keys: unclassifiedKeys.sort(byIdAsc),
    });
  }

  return groups;
}
