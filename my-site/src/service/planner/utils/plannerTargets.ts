// 플래너 목표치(PlannerTargets) 정규화 — 바깥에서 들어온 값(백업 파일 · DB jsonb · 로컬 저장소)을
// 계산기와 화면이 기대하는 모양으로 맞춘다.
//
// 예전에는 `targets.level` 이 있는지만 보거나(백업) 아예 보지 않아서(DB 행 `targets = '{}'` 기본값),
// `level: {}` 이면 학생 EXP 가 NaN, `skills` 트랙 하나가 빠지면 플래너 화면이 깨졌다.
//
// 원칙: 고칠 수 있는 건 고치고, 쓸 수 없는 선택 항목만 뺀다. 모르는 필드는 그대로 둔다(새 버전 호환).
// 선택 항목이 없으면 화면은 TARGET_DEFAULTS 를 보여 준다 (아래).

import type {
  BondRange,
  GearRange,
  PlannerTargets,
  PotentialsRange,
  SkillsRange,
  WeaponRange,
  WeaponStarRange,
} from '@/types/planner';

/**
 * 선택 항목이 없을 때 화면이 보여 주는 값. 모두 current = target 이라 비용이 0 이다
 * (계산기는 없는 항목을 건너뛰므로 화면 기본값과 결과가 같다). normalizeTargets 가 빠진 스킬 · 잠재 트랙을 채울 때도 쓴다.
 * 공유 객체라 고치지 말고 새 객체로 바꿀 것.
 */
export const TARGET_DEFAULTS: {
  readonly gear: GearRange;
  readonly weapon: WeaponRange;
  readonly weaponStar: WeaponStarRange;
  readonly skills: SkillsRange;
  readonly potentials: PotentialsRange;
  readonly bond: BondRange;
} = {
  gear: { currentTier: 0, targetTier: 0 },
  weapon: { currentLevel: 0, targetLevel: 0 },
  weaponStar: { current: 1, target: 1 },
  skills: {
    ex: { current: 1, target: 1 },
    normal: { current: 1, target: 1 },
    passive: { current: 1, target: 1 },
    sub: { current: 1, target: 1 },
  },
  potentials: {
    hp: { current: 0, target: 0 },
    attack: { current: 0, target: 0 },
    crit: { current: 0, target: 0 },
  },
  bond: { current: 1, target: 1 },
};

type Obj = Record<string, unknown>;

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? Math.floor(v) : null);

/**
 * { [a]: 숫자, [b]: 숫자 } 쌍. 한쪽만 숫자면 그 값으로 양쪽을 채우고, 둘 다 아니면 null.
 */
function pair<A extends string, B extends string>(v: unknown, a: A, b: B): Record<A | B, number> | null {
  if (!isObj(v)) return null;
  const x = num(v[a]);
  const y = num(v[b]);
  if (x === null && y === null) return null;
  return { [a]: x ?? y, [b]: y ?? x } as Record<A | B, number>;
}

type Track = { current: number; target: number };

/** 트랙 묶음 (skills · potentials) — 빠지거나 틀린 트랙은 기본값(의 사본)으로 채운다 */
function tracks<K extends string>(v: unknown, defaults: Readonly<Record<K, Track>>): Record<K, Track> | null {
  if (!isObj(v)) return null;
  const out = {} as Record<K, Track>;
  for (const k of Object.keys(defaults) as K[]) out[k] = pair(v[k], 'current', 'target') ?? { ...defaults[k] };
  return out;
}

const numArray = (v: unknown): number[] | null =>
  Array.isArray(v) && v.every((x) => num(x) !== null) ? v.map((x) => num(x) as number) : null;

/** 새로 추가한 학생 · 초기화한 학생의 목표 (레벨 1 → 1, 나머지는 화면 기본값). 공유 객체를 고치지 않게 매번 새로 만든다 */
export function defaultTargets(): PlannerTargets {
  return { level: { current: 1, target: 1 } };
}

/**
 * 어떤 값이 와도 PlannerTargets 로 만든다.
 * - level 이 없거나 틀리면 1 → 1
 * - 선택 항목(gear · weapon · weaponStar · equipment · skills · potentials · bond)은 없으면 그대로 없음,
 *   쓸 수 없는 모양이면 빼고(= 화면 기본값), 일부만 틀리면 그 부분만 기본값
 */
export function normalizeTargets(raw: unknown): PlannerTargets {
  const src: Obj = isObj(raw) ? raw : {};
  const out: Obj = { ...src };

  out.level = pair(src.level, 'current', 'target') ?? { current: 1, target: 1 };

  const setOptional = (key: string, value: unknown) => {
    if (src[key] === undefined) return;
    if (value === null) delete out[key];
    else out[key] = value;
  };

  setOptional('gear', pair(src.gear, 'currentTier', 'targetTier'));
  setOptional('weapon', pair(src.weapon, 'currentLevel', 'targetLevel'));
  setOptional('weaponStar', pair(src.weaponStar, 'current', 'target'));
  setOptional('bond', pair(src.bond, 'current', 'target'));
  setOptional('skills', tracks(src.skills, TARGET_DEFAULTS.skills));
  setOptional('potentials', tracks(src.potentials, TARGET_DEFAULTS.potentials));

  if (src.equipment !== undefined) {
    const eq = isObj(src.equipment) ? src.equipment : null;
    const current = eq ? numArray(eq.current) : null;
    const target = eq ? numArray(eq.target) : null;
    if (current && target) out.equipment = { current, target };
    else delete out.equipment;
  }

  return out as unknown as PlannerTargets;
}
