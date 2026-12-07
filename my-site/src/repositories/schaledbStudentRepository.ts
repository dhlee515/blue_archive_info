// SchaleDB 학생 데이터 fetch + 프로젝트 타입 매핑

import { fetchSchaleDB } from '@/lib/schaledbCache';
import { studentPortraitUrl } from '@/lib/schaledbImage';
import type { SchaleDBStudent, SchaleDBStudentMap, SchaleDBSkill } from '@/types/schaledb';
import type {
  Student,
  StudentDetail,
  StudentSkill,
  AttackType,
  StudentRole,
  StudentRoleType,
  StudentPosition,
  StudentWeaponType,
} from '@/types/student';

/** localization.min.json 중 쓰는 부분 — BuffName 키는 `Buff_ATK`, `Debuff_HIT`, `CC_Stunned`, `Special_Fury` 형식 */
interface SchaleDBLocalization {
  BuffName?: Record<string, string>;
}

// --- 매핑 테이블 ---

const BULLET_TYPE_MAP: Record<string, AttackType> = {
  Explosion: 'Explosive',
  Pierce: 'Piercing',
  Mystic: 'Mystic',
  Sonic: 'Sonic',
};

const SQUAD_TYPE_MAP: Record<string, StudentRole> = {
  Main: 'Striker',
  Support: 'Special',
};

const TACTIC_ROLE_MAP: Record<string, StudentRoleType> = {
  DamageDealer: 'Dealer',
  Tanker: 'Tank',
  Healer: 'Healer',
  Supporter: 'Supporter',
  Vehicle: 'Vehicle',
};

export class SchaleDBStudentRepository {
  /** 전체 학생 목록 (기본 정보) */
  static async getStudents(): Promise<Student[]> {
    const raw = await fetchSchaleDB<SchaleDBStudentMap>('students');
    return Object.values(raw).map(mapToStudent);
  }

  /** 학생 상세 정보 (schaleId로 조회) */
  static async getStudentById(schaleId: number): Promise<StudentDetail | null> {
    const [raw, localization] = await Promise.all([
      fetchSchaleDB<SchaleDBStudentMap>('students'),
      // 스킬 설명 태그의 한국어 이름용 — 못 받아도 상세 페이지는 보여 준다 (아래 손 매핑으로 대체)
      fetchSchaleDB<SchaleDBLocalization>('localization').catch(() => null),
    ]);
    const found = raw[String(schaleId)];
    if (!found) return null;
    return mapToStudentDetail(found, localization?.BuffName ?? {});
  }

  /** 전체 학생 수 */
  static async getStudentCount(): Promise<number> {
    const raw = await fetchSchaleDB<SchaleDBStudentMap>('students');
    return Object.keys(raw).length;
  }
}

// --- 매핑 함수 ---

function mapToStudent(s: SchaleDBStudent): Student {
  return {
    id: String(s.Id),
    schaleId: s.Id,
    name: s.Name,
    school: s.School,
    role: SQUAD_TYPE_MAP[s.SquadType] ?? 'Striker',
    attackType: BULLET_TYPE_MAP[s.BulletType] ?? 'Explosive',
    armorType: s.ArmorType,
    rarity: Math.min(3, Math.max(1, s.StarGrade)) as 1 | 2 | 3,
    imageUrl: studentPortraitUrl(s.Id),
    position: s.Position as StudentPosition,
    weaponType: s.WeaponType as StudentWeaponType,
    tacticRole: TACTIC_ROLE_MAP[s.TacticRole] ?? 'Dealer',
    isLimited: s.IsLimited > 0,
  };
}

function mapToStudentDetail(s: SchaleDBStudent, buffName: Record<string, string>): StudentDetail {
  const base = mapToStudent(s);

  return {
    ...base,
    familyName: s.FamilyName,
    personalName: s.PersonalName,
    club: s.Club,
    schoolYear: s.SchoolYear,
    characterAge: s.CharacterAge,
    birthday: s.Birthday,
    height: s.CharHeightMetric,
    illustrator: s.Illustrator,
    designer: s.Designer,
    profile: s.ProfileIntroduction,
    hobby: s.Hobby,
    stats: {
      hp: s.MaxHP100,
      attack: s.AttackPower100,
      defense: s.DefensePower100,
      healPower: s.HealPower100,
      accuracy: s.AccuracyPoint,
      evasion: s.DodgePoint,
      critical: s.CriticalPoint,
      criticalDamage: s.CriticalDamageRate,
      stability: s.StabilityPoint,
      range: s.Range,
      ammoCount: s.AmmoCount,
      ammoCost: s.AmmoCost,
      regenCost: s.RegenCost,
    },
    skills: mapSkills(s.Skills, buffName),
    weapon: {
      name: s.Weapon?.Name ?? '',
      description: s.Weapon?.Desc ?? '',
      weaponType: s.WeaponType as StudentWeaponType,
      imageId: s.WeaponImg,
    },
    terrain: {
      street: s.StreetBattleAdaptation,
      outdoor: s.OutdoorBattleAdaptation,
      indoor: s.IndoorBattleAdaptation,
    },
  };
}

/**
 * SchaleDB Skills 객체 키 → 게임 스킬 분류 (표시 순서).
 * SchaleDB 의 `Normal` 은 평타(이름 · 설명 없음)라 표시하지 않고, 게임의 "기본 스킬" 은 `Public` 이다.
 * `GearPublic` = 애장품으로 강화된 기본 스킬, `WeaponPassive` = 고유무기 2성으로 강화된 강화 스킬.
 */
const SKILL_KEY_ORDER: { key: string; type: StudentSkill['type']; enhanced?: boolean }[] = [
  { key: 'Ex', type: 'EX' },
  { key: 'Public', type: 'Normal' },
  { key: 'GearPublic', type: 'Normal', enhanced: true },
  { key: 'Passive', type: 'Passive' },
  { key: 'WeaponPassive', type: 'Passive', enhanced: true },
  { key: 'ExtraPassive', type: 'Sub' },
];

function mapSkills(
  skills: Record<string, SchaleDBSkill> | SchaleDBSkill[] | undefined,
  buffName: Record<string, string>,
): StudentSkill[] {
  if (!skills) return [];

  // 배열 형태 (구버전 호환)
  if (Array.isArray(skills)) {
    return skills.map((sk, idx) => ({
      name: sk.Name ?? `스킬 ${idx + 1}`,
      description: resolveSkillDesc(sk.Desc, sk.Parameters, buffName),
      type: 'Normal' as const,
      icon: sk.Icon ?? '',
      cost: sk.Cost,
    }));
  }

  // 객체 형태 (신버전)
  const result: StudentSkill[] = [];
  for (const { key, type, enhanced } of SKILL_KEY_ORDER) {
    const sk = skills[key];
    if (!sk) continue;
    result.push({
      name: sk.Name ?? key,
      description: resolveSkillDesc(sk.Desc, sk.Parameters, buffName),
      type,
      ...(enhanced ? { enhanced } : {}),
      icon: sk.Icon ?? '',
      cost: sk.Cost,
    });
  }
  return result;
}

/** 스킬 설명 태그를 한국어로 치환 */
const STAT_TAG_LABELS: Record<string, string> = {
  ATK: '공격력',
  DEF: '방어력',
  MAXHP: '최대 HP',
  HIT: '명중',
  Dodge: '회피',
  CriticalChance: '치명타 확률',
  CriticalChanceResistPoint: '치명타 저항',
  CriticalDamage: '치명타 데미지',
  CriticalDamageRateResist: '치명타 데미지 저항',
  HealPower: '치유력',
  HealEffectiveness: '치유 효과',
  DotHeal: '지속 치유',
  AttackSpeed: '공격 속도',
  MoveSpeed: '이동 속도',
  Range: '사거리',
  AmmoCount: '장탄수',
  Stability: '안정성',
  Penetration: '관통',
  DamageRatio: '피해량',
  DamagedRatio: '받는 피해량',
  Shield: '보호막',
  BlockRate: '차단율',
  CostChange: '코스트 변동',
  CostOverload: '코스트 과부하',
  CostRegen: '코스트 회복',
  OppressionPower: '제압력',
  OppressionResist: '제압 저항',
  EnhanceBasicsDamageRate: '기본 스킬 피해량',
  EnhanceExDamageRate: 'EX 스킬 피해량',
  EnhanceExplosionRate: '폭발 피해량',
  EnhancePierceRate: '관통 피해량',
  EnhanceMysticRate: '신비 피해량',
  EnhanceSonicRate: '진동 피해량',
  ExtendDebuffDuration: '디버프 지속시간',
  NinjaWalking: '은신',
  AidAttude: '지원 태도',
  AidAttitude: '지원 태도',
};

/** 설명 태그 종류 → localization BuffName 키 접두사 (b 버프 · d 디버프 · c 군중 제어 · s 특수 상태) */
const BUFF_NAME_PREFIX: Record<string, string> = { b: 'Buff_', d: 'Debuff_', c: 'CC_', s: 'Special_' };

/** 스킬 설명의 <?1>, <?2> 및 <b:…> <d:…> <c:…> <s:…> <kb:…> 태그를 치환 */
function resolveSkillDesc(desc: string | undefined, params: string[][] | undefined, buffName: Record<string, string>): string {
  if (!desc) return '';

  // 1. <b:Name> 또는 <b:Name='텍스트'> (d · c · s 도 같은 형식) → 인라인 텍스트 > SchaleDB 공식 이름 > 손 매핑 > 키 그대로
  let result = desc.replace(/<([bdcs]):(\w+)(?:='([^']*)')?>/g, (_match, kind: string, tag: string, inlineText?: string) => {
    if (inlineText) return inlineText;
    return buffName[BUFF_NAME_PREFIX[kind] + tag] ?? STAT_TAG_LABELS[tag] ?? tag;
  });
  // 넉백 거리 (예: "1타마다 적을 <kb:1>씩 넉백") — 거리 값은 스킬 효과 데이터에 있어 여기선 문구로 대신
  result = result.replace(/<kb:[^>]*>/g, '일정 거리');
  // 공격 속성 색 표시용 HTML (<b class='ba-col-mystic'>신비</b>) — 설명은 텍스트로 출력하므로 태그만 제거
  result = result.replace(/<b class='[^']*'>|<\/b>/g, '');

  // 2. <?1>, <?2> → Parameters 최대 레벨 값
  if (params && params.length > 0) {
    result = result.replace(/<\?(\d+)>/g, (_match, numStr) => {
      const idx = Number(numStr) - 1;
      const paramArr = params[idx];
      if (!paramArr || paramArr.length === 0) return '?';
      return paramArr[paramArr.length - 1];
    });
  }

  return result;
}
