# 구조 정리 계획 (2026-12)

> 근거: 2026-12-07 구조 점검 (코드 직접 읽기 + 프로덕션 빌드 · 소스맵 측정)
> 작성: 2026-12-07 · 상태: **1단계 완료(main 반영 2026-12-07), 2단계 완료(main 반영 2026-12-07 — 테스트 81개 · 사용하지 않는 변수 검사), 3단계 완료(main 반영 2026-12-07), 4단계 완료(main 반영 2026-12-07), 5단계 완료(main 반영 2026-12-07). 2차 점검 6 · 7단계는 §7 — 6단계 완료(main 반영 2026-12-07), 8단계 완료(브랜치 `refactor/8-async-data`, main 반영 대기) → 다음 7단계.** 결과 요약은 §3.6 §2 결정은 모두 추천안(2026-12-07 사용자 결정)
> 이전 리팩토링: [PLAN_refactoring.md](PLAN_refactoring.md) (2026-06 ~ 10, 완료). 그 문서 §5 "적용 안 함" 판단은 이 계획에서도 유지한다
> **데스크탑 앱 관련 항목은 보류** (2026-12-07 사용자 결정) — Tauri 전용 화면(`UpdateBadge`, `OcrImportDialog`)과 OCR 코드는 손대지 않는다

## 0. 요약

- **진단**: 뼈대는 잘 잡혀 있다.
  - 계층이 분리되어 있다: 페이지 → repositories → Supabase. 페이지가 DB를 직접 부르는 곳은 없다.
  - repository 형태가 통일되어 있다: static 클래스이고 `AppError`만 던진다.
  - 계산이 순수 함수로 분리되어 있다.
  - 비밀 노트와 이벤트 계산기는 플러그인 구조다.
  - 플래너의 이중 저장소는 인터페이스와 팩토리로 감싸져 있다.
- **약점**:
  1. 화면 쪽에 공통 부품이 없어 같은 코드가 여러 곳에 복사되어 있다.
  2. 첫 화면 번들이 3.2MB다. 쓰지 않는 아이콘 전체, 제조 데이터, 편집기가 들어 있다.
  3. 기능 경계가 어긋난 곳이 있다. 관리자 폴더, 계산기 → 플래너 내부 참조가 그렇다.
  4. 테스트가 없다.
- **목표**: 동작을 바꾸지 않고 다음을 줄인다.
  - 고칠 때 손대야 하는 곳의 수
  - 첫 로딩 크기
  - 기능 사이의 얽힘

  동작이 바뀌는 곳은 §2 결정 항목으로 따로 묻는다.
- **진행 방식**: 5단계로 나눈다.
  - 단계마다 브랜치 하나(`refactor/1-bundle` …)를 쓴다.
  - 항목마다 `수정 → npm run type-check → (2단계 이후) npm test → 빌드 크기·화면 확인 → 커밋`을 반복한다.
  - 커밋 접두어는 이전 리팩토링과 같은 `md/`다.
  - 단계가 끝날 때마다 결과를 보고한다. 사용자가 화면을 확인한 뒤 main에 fast-forward로 반영하고 push한다.
- **규모 표기**: S = 한두 파일, M = 여러 파일, L = 구조 변경

## 1. 점검 후 바로잡은 것

점검 때 대화로 정리한 내용을 빌드 측정과 코드 재확인으로 다시 검증했다. 아래는 그 결과 바뀐 판단이다.

| # | 점검 때 판단 | 검증 결과 | 계획 반영 |
|---|---|---|---|
| V1 | 번들이 큰 원인은 Tiptap과 제조 데이터 | **가장 큰 원인을 놓쳤다.** `service/secretNote/plugins/RuleIcon.tsx:1`의 `import * as LucideIcons`가 아이콘 1,657개를 전부 넣는다(약 839KB, 번들 1위) | 1-1 추가 |
| V2 | 제조 데이터 1.2MB | 1.2MB는 원본 JSON 크기다. 번들 안에서는 약 762KB(압축 후) | 수치 정정 |
| V3 | Tiptap을 빼려면 비밀 노트 플러그인을 고쳐야 함 | Tiptap은 가이드 폼과 비밀 노트 페이지 4개로만 들어온다. **라우트 지연 로딩만으로 메인 번들에서 빠진다.** 플러그인 분리는 계층 정리와 공개 노트 보기(`/n/:slug`)에서 편집기를 안 받게 하는 용도 | 1-2와 1-4를 분리 |
| V4 | repositories → service 역참조 3건이 문제 | `normalizeTargets`와 정산 정규화는 순수 함수라 데이터 계층이 써도 무방하다. **실제 문제는 비밀 노트 1건**이다. 레지스트리가 편집기 컴포넌트를 들고 있다 | 1-4만 수정. 허용 규칙은 4-4에 명시 |
| V5 | 게임 데이터 읽는 경로 세 갈래를 통합 | 표시용 변환 모델(학생 정보)과 계산용 원본(플래너·계산기)은 목적이 달라 둘 다 유지한다. 정리할 것은 인연 계산기의 직접 `fetchSchaleDB`뿐이다 | 4-1에 포함 |
| V6 | 경로·권한·메뉴가 라우터·사이드바·가드 3곳에 흩어짐 | 이 규모에서 단일 설정 체계는 과하다 | 관리자 메뉴만 배열화(3-7) |
| V7 | 이탈 경고를 공통 훅으로 | React Router 7.13.2는 **한 번에 하나의 blocker만** 지원한다(`"A router only supports one blocker at a time"`) | 훅은 한 화면에 한 번만 쓰는 규칙(3-1) |
| V8 | 모달 5개에 공통 틀 | 그중 `UpdateBadge`, `OcrImportDialog`는 데스크탑 전용이다 | 웹 모달 3개만(3-3) |
| V9 | 플래너 3페이지가 부족분 계산을 복사 | 부족분 계산은 2페이지다. 인벤토리는 로딩만 같다 | 3-2 범위 정정 |
| V10 | — | **새로 발견**: 가이드 목록과 내부 공지 목록이 같은 페이지의 복사본이고 이미 조금씩 어긋났다(작성자 색상, 다크모드 클래스) | 3-5 추가 |
| V11 | — | **새로 발견**: 사용하지 않는 변수 검사(`noUnusedLocals` / `noUnusedParameters`)가 꺼져 있다. 켜면 오류 3건 | 2-2 추가 |
| V12 | 모임 장부 페이지를 분해 | 이전 계획 §5에서 "큰 컴포넌트를 억지로 쪼개면 props drilling만 늘어난다"고 판단했다. 그래서 **도메인 동작을 순수 함수로 옮기는 것을 주로** 하고, 화면은 경계가 분명한 섹션만 나눈다 | 5단계 |
| V13 | 권장 순서: 공통 부품 → 테스트 → … | 큰 리팩터(4·5단계) 전에 테스트가 있어야 한다. 또 **게임 규칙 이동(4-1)은 계산 설계 ①(플래너 인연 권장 개선)보다 먼저** 해야 한다. ①은 플래너가 `calculator/utils/bondCalc.ts`를 쓰게 되는데, `bondCalc`는 이미 플래너를 import하므로 기능 간 순환이 생긴다 | 단계 순서 조정, §5 |

## 2. 먼저 정할 것

추천안대로 진행해도 되면 "추천대로"라고 답하면 된다.

| # | 결정 | 선택지 | 추천 |
|---|---|---|---|
| R1 | 라우트 지연 로딩 범위 (1-2) | **A** 무거운 페이지만: 제조 계산기, 비밀 노트 4개, 가이드 폼, 관리자·모임 페이지 · **B** 홈을 뺀 전부 | **A**. 큰 덩어리는 A로 다 빠진다. B는 페이지마다 첫 방문 때 요청이 하나씩 늘어난다 |
| R2 | 규칙 아이콘 로딩 방식 (1-1) | **A** 편집기 선택 목록(`CURATED_LUCIDE_ICONS`, 70개)만 이름으로 import하는 표 · **B** `lucide-react/dynamic`으로 이름별 지연 로딩 | **A**. B는 빌드 결과물이 아이콘 수만큼(1,600여 개) 생긴다. A는 **선행 확인**이 필요하다: 기존 노트에 목록 밖 아이콘이 있으면 "?"로 보이므로 §6 SQL로 먼저 확인 |
| R3 | 사용하지 않는 변수 검사의 OCR 오류 2건 (2-2) | **A** 삭제(git 기록에 남음) · **B** `export`해서 그대로 보존 | **B**. OCR 보류 영역은 재개할 때 다시 평가한다는 이전 판단 유지 |
| R4 | 플래너 앱 안 이동 경고 (3-1) | **A** 추가: 저장 안 한 목표·인벤토리가 있으면 다른 메뉴로 이동할 때 확인창 · **B** 지금처럼 새로고침·탭 닫기 때만 경고 | **A**. 모임 장부는 이미 그렇게 동작한다. 지금 플래너는 사이드바를 누르면 입력이 경고 없이 사라진다. **동작 변화** |
| R5 | 공통 스타일 적용 방식 (3-4) | **A** 상수·컴포넌트를 만들고 **손대는 파일부터** 교체 · **B** 한 번에 전부(입력칸류 60곳, 파란 버튼 24곳) 교체 | **A**. B는 화면 회귀를 일일이 확인해야 해서 효과에 비해 위험이 크다 |

## 3. 단계별 작업

### 1단계 — 첫 화면 번들 줄이기 (동작 변화 없음)

현재 메인 JS: **3,230KB (gzip 680KB)**. 구성은 §6에 있다.

#### 1-1. 규칙 아이콘 전체 import 제거 · S
- **변경**: `RuleIcon.tsx`에서 `import * as LucideIcons`를 없앤다.
  - `icons.ts`의 선택 목록 이름 → 컴포넌트 표를 만든다(`import { Shield, ShieldAlert, … }`).
  - 표에 없는 이름은 지금처럼 "?"로 표시한다.
- **선행**: R2와 §6 SQL. 결과에 목록 밖 이름이 있으면 표에 추가한다.
- **확인**: 규칙 노트 보기·편집기의 아이콘 선택. 빌드 후 lucide 몫이 수십 KB로 줄었는지.

#### 1-2. 라우트 지연 로딩 · S~M
- **변경**:
  - `router/index.tsx`에서 R1 범위의 페이지를 `React.lazy`로 바꾼다.
  - 경로 없는 감싸기 라우트(`errorElement: <RouteErrorPage />`가 있는 곳)에 `element: <Suspense fallback={…}><Outlet /></Suspense>`를 하나 둔다.
  - 기존 `LazyGuideForm`의 개별 Suspense는 이것으로 대체한다.
- 가드(`AdminRoute` 등)는 `children`을 받는 형태라 그대로 감싸면 된다.
- 청크 로드 실패는 이미 `RouteErrorPage`가 받는다.
- **배포 직후의 옛 탭 대응**:
  - 문제: 새 버전이 배포되면 옛 청크 파일이 사라진다. 옛 버전을 열어 둔 사용자가 지연 페이지로 이동하면 그 파일 요청이 `vercel.json` 재작성(`/(.*)` → `index.html`)으로 HTML을 받아 import가 실패한다. 지금은 "문제가 발생했습니다" 일반 오류로 보인다.
  - 대응:
    - `RouteErrorPage`가 청크 로드 실패(동적 import 실패 메시지)를 구분해 "새 버전이 배포되었습니다 — 새로고침" 안내를 보여 준다.
    - 또는 한 번만 자동 새로고침한다. `sessionStorage` 표시로 무한 새로고침을 막는다.
    - Vite의 `vite:preloadError` 이벤트도 같은 처리로 연결한다.
- **확인**:
  - 빌드 후 메인 번들에서 Tiptap(약 375KB)과 제조 데이터(약 762KB)가 빠졌는지
  - 각 페이지에 처음 들어갈 때 로딩 표시가 깜빡이지 않는지
  - 오프라인 상태에서 지연 페이지에 들어가면 오류 화면이 뜨는지

#### 1-3. 개발 도구 라우트를 운영 빌드에서 제외 · S
- **변경**: `/dev/label`(`LabelPage`)을 `import.meta.env.DEV`일 때만 라우트에 넣는다. 저장 기능이 개발 서버 전용 미들웨어라 운영에서는 원래 동작하지 않는다.
- **확인**: `npm run dev`에서는 열리고, 빌드 결과에는 `LabelPage`가 없는지.

#### 1-4. 비밀 노트 플러그인을 "데이터 변환"과 "화면"으로 분리 · S~M
- **변경**:
  - `NoteTypePlugin`에서 순수 부분(`type`, `label`, `createEmpty`, `serialize`, `deserialize`)을 codec으로 나눈다.
  - `secretNoteRepository`는 codec 레지스트리만 import한다.
  - 화면 레지스트리는 `Editor`를 `lazy`로 두고, `SecretNoteFormPage`에서 Suspense로 감싼다.
- **효과**:
  - 데이터 계층이 React 컴포넌트를 import하지 않는다.
  - 공개 노트 보기(`/n/:slug`)가 편집기(Tiptap)를 받지 않는다.
- **확인**: 노트 작성·수정·보기(자유 / 규칙 둘 다)와 목록·삭제 목록의 타입 배지.

> 1단계 후 예상 메인 번들은 **약 1.2MB 안팎**이다(소스맵 기준 추정). 실측해서 이 문서에 기록한다.

**1단계 실측 (2026-12-07)**: 메인 JS 크기 변화

| 시점 | 크기 | gzip |
|---|---|---|
| 시작 | 3,230KB | 680KB |
| 1-1 후 | 2,400KB | 529KB |
| 1-2 후 | 869KB | 256KB |
| 1-3 · 1-4 후 | **855KB** | **253KB** |

- 추정치(약 1.2MB)보다 많이 줄었다. 지연 로딩한 관리자·모임 화면 몫까지 빠졌기 때문이다.
- 남은 큰 덩어리는 기본 라이브러리다: @supabase 183KB, react-dom 177KB, react-router 90KB.
- 공개 비밀 노트(`/n/:slug`)가 받는 추가 JS는 약 450KB에서 약 42KB로 줄었다. 편집기(`RichTextEditor`, 400KB)는 편집 화면에서만 받는다.
- 커밋: `026679c`(1-1) · `4ba43e6`(1-2) · `243a198`(1-3) · `e959f45`(1-4)

### 2단계 — 안전망

#### 2-1. vitest 도입 · M
- **변경**: `vitest`를 devDependency로 추가하고 `npm test` 스크립트를 만든다. `vite.config.ts`의 `@/` 별칭을 그대로 쓴다.
- **테스트 대상**: UI 없는 순수 함수부터. 지금까지 수정 때마다 일회용 스크립트로 확인하던 것들이다.
  - `meetupSettlement`: 정산 합계 불변식(Σ 잔액 + 통장 = 0), 옛 데이터 변환, 검증
  - `cultivationCalculator/*`, `calculator/utils/bondCalc.ts`, `reportCalc.ts`
  - `utils/date.ts`, `plannerTargets.normalizeTargets`, `plannerBackup.parseBackup`, `contentCodec`
- DOM이 필요한 `sanitizeHtml`은 나중에 `happy-dom` 환경으로 붙인다.
- **문서**: CLAUDE.md의 "There is no test runner" 문구를 고친다.

#### 2-2. 사용하지 않는 변수 검사 켜기 · S
- **변경**: `tsconfig.json`에 `noUnusedLocals`, `noUnusedParameters`를 켠다. 현재 오류 3건:
  - `lib/ocr/gridDetection.ts`의 `HARMONIC_CHECK_MIN_RATIO`, `buildGridForPeriod` → R3
  - `RichTextEditor.tsx:59`의 사용 안 하는 매개변수 `view` → `_view`
- 참고: ESLint는 이번에 넣지 않는다(§4).

### 3단계 — 화면 공통 부품

#### 3-1. 이탈 경고 훅 `useUnsavedChangesGuard(isDirty)` · S
- **변경**: `beforeunload`와 `useBlocker` 확인창을 묶은 훅을 만든다. 지금 복사되어 있는 3곳(`MeetupLedgerPage`, `InventoryPage`, `StudentCard`)을 교체한다.
- **규칙**: 한 화면에 한 번만 쓴다(V7). 플래너 상세 페이지는 `StudentCard`가 하나라 카드 안에서 써도 된다.
- **동작 변화**: R4가 A면 플래너도 앱 안 이동 때 확인창이 뜬다. 동기화(`notifyPlannerReplaced`)로 다시 불러오는 경우는 이동이 아니라서 지금처럼 입력을 버린다.

#### 3-2. 플래너 데이터 훅 `usePlannerPageData` · S~M
- **변경**: 3페이지의 로딩 effect를 훅 하나로 합친다. 공통 로딩은 게임 데이터, 선물 태그, 학생, 인벤토리 로드와 언마운트 확인, 다시 불러오기 키다.
  - `DEFAULT_TARGETS` 중복 정의 2곳은 `plannerTargets.ts`로 옮긴다.
  - 인벤토리 페이지의 "학생 목록 실패는 무시" 동작은 옵션으로 유지한다.
  - 부족분 계산(`aggregateAllWithBond` → `computeDeficit`)이 같은 2페이지는 계산 부분도 함수 하나로 묶는다.
- 플래너 밖의 불러오기는 화면마다 조건이 달라 범용 훅을 만들지 않는다(§4).

#### 3-3. 모달 틀 `components/ui/Modal` · S~M
- **변경**: 공통 동작을 한 컴포넌트로 만든다.
  - 배경 클릭으로 닫기, Esc로 닫기
  - `role="dialog"` + `aria-modal`
  - 열려 있는 동안 본문 스크롤 잠금
- 웹 모달 3개(`StudentPickerModal`, `MemberPickerModal`, `SyncDialog`)에 적용한다. 데스크탑 전용 2개는 보류다.
- **동작 변화(작음)**: Esc로 닫힌다. 지금은 Esc로 닫히는 모달이 하나도 없다.

#### 3-4. 공통 스타일 상수와 로딩 표시 · S
- **변경**:
  - `components/ui/`에 입력칸·버튼·카드 클래스 상수를 둔다.
  - "데이터를 불러오는 중…" 표시 컴포넌트를 만든다(지금 23곳에 같은 문구).
  - 교체는 R5에 따른다.

#### 3-5. 가이드 목록과 내부 공지 목록 합치기 · M
- **변경**: `GuideListPage`와 `InternalNoticePage`의 공통부를 `service/guide/components/GuideBoard`로 만든다. 공통부는 카테고리 탭, 목록, 공지 고정, 작성자 표시다.
- 두 페이지는 설정만 넘기는 얇은 페이지가 된다. 설정은 내부 여부, 제목·설명, 카테고리 저장소, 관리 링크, 새 글 링크, `state.from`이다.
- 이미 어긋난 부분은 다음처럼 정리한다.
  - 작성자 색상: 일반 회원을 회색으로 하는 목록 쪽 규칙으로 통일한다. 내부 공지는 부관리자 이상만 쓰므로 결과는 같다.
  - 다크모드 클래스: 한쪽으로 통일한다.
  - "내부" 배지: 내부 공지에만 표시한다.
- **확인**: 두 목록의 탭, 공지 고정, 작성 버튼 권한, 상세 페이지에서 "목록으로" 돌아가기.

#### 3-6. 카테고리 repository 하나로 · S
- **변경**: `createCategoryRepository(table)` 팩토리 하나로 합치고, `CategoryRepository` / `InternalCategoryRepository`는 그 결과로 둔다. 두 파일은 주석 외 코드가 같다(`diff -w`로 확인).
- 이전 계획 Tier 4는 화면만 합쳤고 repository는 남겨 두었다. 이번에 마무리한다.

#### 3-7. 사이드바 관리자 메뉴를 설정 배열로 · S
- **변경**: 손으로 쓴 4개 링크(유저 관리, 비밀 노트, 모임 회계, 내부 공지)를 배열로 옮긴다. 각 항목은 `{ name, path, isActive(pathname, search), visible(user, ctx), color }` 형태다.
- 긴 클래스 문자열 복사가 사라진다.
- 모임 회계의 "총무인 모임이 있을 때만 표시" 조건은 `visible`에서 처리한다.

### 4단계 — 폴더·의존 정리 (import 경로 변경 위주, 동작 변화 없음)

#### 4-1. 게임 규칙을 공용 폴더 `src/game/`으로 · M
- **이유**:
  - 계산기가 플래너 내부를 9곳에서 import한다(`service/calculator` → `service/planner/utils/...`).
  - 계산 설계 ①을 하면 반대 방향 import가 생겨 순환이 된다(V13).
- **옮길 것**: "게임 자체의 규칙과 표"
  - `planner/utils/tables/*` → `game/tables/*`
  - `planner/utils/plannerGameData.ts` → `game/gameData.ts`. 인연 계산기의 직접 `fetchSchaleDB`도 이것으로 바꾼다(V5).
  - 선물 매칭: `bondGifts`의 `favorMultiplier` · `getFavorItems` · `getFavorChoiceBoxes`, `bondCalc`의 `isLimitedGift` · `choiceBoxValue` · `requiredBondExp` 등 → `game/favor.ts`
  - `levelCost`(레벨업 비용)
  - `expConversion` 중 EXP 값과 환산 함수. 인벤토리 키(`report:` 등) 변환은 플래너에 남긴다.
- **남길 것**:
  - 플래너: 목표·인벤토리·부족분 집계(`aggregate`, `calculateBondGifts` 등)
  - 계산기: 화면과 계산기 전용 조합
- **확인**: 아래 두 검사가 모두 0건이어야 한다.
  - `grep "@/service/planner" src/service/calculator`
  - `grep "@/service/calculator" src/service/planner`

#### 4-2. 관리자 폴더의 기능 페이지를 기능 폴더로 · S~M
- **변경** (URL은 그대로):
  - 모임 장부 2개 → `service/meetup/pages/`
  - 비밀 노트 관리 3개 → `service/secretNote/pages/`
  - 가이드 관련 5개(로그, 삭제 목록, 내부 공지, 카테고리 관리 2개) + `CategoryManager` → `service/guide/`
  - `service/admin/`에는 유저 관리만 남는다.
- 모임 장부는 일반 회원인 총무도 쓰므로 admin 폴더에 있을 이유가 없다.

#### 4-3. `lib/sync.ts` → `service/planner/utils/plannerSync.ts` · S
- 플래너 전용 기능이 인프라 폴더에 있으면서 위 계층(repositories)을 import하고 있다. 사용처는 2곳이다.

#### 4-4. 의존 규칙 명시 + CLAUDE.md 갱신 · S
CLAUDE.md에 다음 규칙을 적는다.
- `types` → 아무것도 import하지 않는다.
- `lib` · `utils` → `types`만.
- `game` → `types` · `lib` · `utils`만.
- `repositories` → 위 계층과 **`service/*/utils`의 순수 함수**는 쓸 수 있다. 컴포넌트·페이지는 안 된다.
- `components`(공용) → 기능 폴더의 컴포넌트는 꼭 필요할 때만. 현재 헤더 → `SyncDialog` 1건은 허용한다.

디렉터리 설명도 이동에 맞춰 고친다.

### 5단계 — 모임 장부 페이지 정리 (2단계 테스트 이후)

#### 5-1. 도메인 동작을 순수 함수로 · M
- **옮길 것**: 지금 `MeetupLedgerPage.tsx` 안에 있는 규칙
  - 회원 추가와 닉네임 중복 시 ` (2)` 붙이기
  - 참가자 삭제 시 그 사람의 결제를 통장으로 돌리기
  - 총무 임명 시 ◉ 이동
  - 새 지출 기본값
  - 정산 완료 표시 수 세기
- 이 함수들을 정산 유틸 쪽으로 옮기고 테스트를 붙인다.
- **주의**: 미저장 판정이 `JSON.stringify` 비교라서, 새 함수가 만드는 객체도 `normalizeLedgerData`와 같은 키 순서를 지켜야 한다(CLAUDE.md "Writes").

#### 5-2. `meetupSettlement.ts` 분할 · S~M
- **변경**: 7가지 역할을 `meetup/utils/settlement/` 아래 파일로 나눈다(정규화, 조회, 검증, 분배·정산, 표시·공개, 기간, 공유 텍스트).
- 기존 `meetupSettlement.ts`는 re-export만 남겨 import 경로를 유지한다.

#### 5-3. 화면 섹션 분리 · M
- **변경**: 참가자 / 지출 / 공유·상태 / 총무 임명을 섹션 컴포넌트로 나눈다.
- 넘기는 값은 `data`, `update`, `editLocked`와 필요한 콜백 정도로 제한한다. props가 길어지는 섹션은 나누지 않는다(V12).

### 3.6 결과 요약 (2026-12-07)

| 단계 | 결과 |
|---|---|
| 1 번들 | 메인 JS 3,230KB → 855KB (gzip 680 → 253KB). 아이콘 전체 import 제거 · 무거운 페이지 지연 로딩 · 옛 탭 자동 새로고침 · /dev/label 개발 전용 · 노트 편집기 분리 |
| 2 안전망 | vitest 도입(순수 함수 테스트, 일부러 넣은 버그를 잡는지 확인) · 사용하지 않는 변수 검사 |
| 3 공통 부품 | 이탈 경고 훅(플래너도 앱 안 이동 확인) · 플래너 데이터 훅 · 모달 틀(Esc) · 공통 스타일 · 정보글 / 내부 공지 목록 공통화 · 카테고리 저장소 통합 · 사이드바 메뉴 배열 |
| 4 폴더 · 의존 | 게임 규칙 `src/game/` (계산기 ↔ 플래너 교차 import 9 → 0) · 관리자 폴더의 기능 페이지를 기능 폴더로 · `plannerSync` · 의존 규칙을 `architecture.test.ts` 로 검사 |
| 5 모임 장부 | 편집 규칙 `ledgerEdits` (키 순서 테스트 포함) · 정산 유틸 518줄 → `settlement/` 8개 파일 · 참가자 / 지출 섹션 분리 (페이지 846 → 549줄) |

테스트: 0 → 104개. 다음으로 이어지는 일은 계산 설계 ①(플래너 인연 권장 개선 — 필요한 규칙이 `game/bond.ts` 에 모여 있다).

## 4. 하지 않는 것

| 항목 | 이유 |
|---|---|
| 다른 큰 페이지 분해 (`CraftingCalcPage`, `BondCalcPage`, `RerollPage`, `RulesEditor` 등) | 이전 계획 §5 판단 유지: 하위 컴포넌트가 이미 분리되어 있고, 더 쪼개면 props drilling만 늘어난다 |
| 게임 데이터 모델 하나로 통합 | 표시용 변환 모델과 계산용 원본은 목적이 다르다(V5) |
| 라우트·메뉴·권한 단일 설정 체계 | 이 규모에서는 과하다. 관리자 메뉴 배열화까지만(V6) |
| 범용 데이터 로딩 훅(`useAsync` 류) | 플래너 밖은 화면마다 조건이 달라 억지 추상화가 된다 → **§7 8단계에서 판단을 바꿈**: 불러오기 실패가 "없음"으로 보이는 화면이 14곳이고, 그 대부분이 같은 모양이었다 |
| `authStore`의 인증 이벤트 구독을 repository로 | 10월 리팩토링에서 미사용 메서드를 정리했고, 리스너 안 SDK 호출 교착 문제(af8ff4f)와 얽혀 있다 |
| repository → 순수 함수 import 제거 | 허용 규칙으로 명시한다(V4, 4-4) |
| ESLint 도입 | 2단계 이후 선택. `react-hooks` 규칙은 가치가 있지만 기존 코드 경고 정리 비용이 크다 |
| 두 플러그인 레지스트리(노트 · 이벤트) 공통화 | 이전 계획 §5 판단 유지 |
| OCR 코드 정리 | 보류 영역. 4곳에 2,854줄(전체의 13%)이 있고, 빌드 결과에 `ort-wasm` 23MB가 함께 배포된다. OCR 재개나 데스크탑 작업 때 다시 판단 |

## 5. 다른 계획과의 관계

- **계산 설계(감사 4단계)**: ① 플래너 인연 권장 개선은 **4-1 이후**에 한다(V13). ②·③ 배분 방식은 4-1의 `game/favor.ts`를 쓴다. ④ 장비 레벨업은 데이터 출처 결정이 먼저다.
- **테스트(2단계)**: 감사 계획 D8에서 "별도 작업으로 제안"한 것과 같은 일이다.
- **데스크탑 보류 해제 시**: 3-3 모달 틀을 `UpdateBadge`·`OcrImportDialog`에도 적용한다.

## 6. 측정 근거와 확인 방법

**메인 번들 구성** (2026-12-07, `vite build --sourcemap` 후 소스맵 매핑 바이트를 패키지별로 합산. 전체 3,230KB 중 매핑된 2,943KB 기준)

| 덩어리 | 크기 | 처리 |
|---|---|---|
| lucide-react (아이콘 1,657개 전부) | 839KB | 1-1 |
| 제조 계산기 데이터 (`data/crafting/*.json`) | 약 762KB | 1-2 |
| Tiptap / ProseMirror | 375KB | 1-2, 1-4 |
| @supabase/* | 184KB | 유지 (첫 화면부터 인증 필요) |
| react-dom | 178KB | 유지 |
| react-router | 90KB | 유지 |
| 플래너 / 관리자 / 모임 코드 | 79 / 63 / 28KB | 1-2 (R1 범위만큼) |
| @dnd-kit/* | 43KB | 유지 |

참고: 소스맵이 JSON 모듈을 따로 표시하지 않아 측정 스크립트에는 제조 데이터가 `EligmaCalcPage` 몫(766KB)으로 잡혔다. 번들 안의 `nodename` 구간 길이(756KB)와 JSON 압축 크기(762KB)로 정체를 확인했다.

**측정 재현**: 프로젝트 `dist/`를 건드리지 않도록 결과를 임시 폴더로 낸다.
```bash
cd my-site
npx vite build --sourcemap --outDir <임시 폴더> --emptyOutDir
# index-*.js.map 을 source-map-js 의 SourceMapConsumer 로 읽어
# 매핑 구간 길이를 node_modules 패키지 / src 폴더별로 합산
```

**1-1 선행 확인 SQL** (Supabase SQL Editor). 삭제된 노트도 복원될 수 있으므로 포함한다.
```sql
select distinct m[1] as icon
from secret_notes, regexp_matches(structured_data::text, 'lucide:([A-Za-z0-9]+)', 'g') as m
where note_type = 'rules'
order by 1;
```
결과가 `service/secretNote/plugins/rules/icons.ts`의 `CURATED_LUCIDE_ICONS` 안에 모두 들어 있으면 그대로 진행한다. 목록 밖 이름이 있으면 1-1의 표에 추가한다.

**React Router blocker 제약 확인 위치**: `node_modules/react-router/dist/development/chunk-*.js`의 `blockerFunctions.size > 1` 경고(7.13.2).

## 7. 2차 점검 — 6 · 7 · 8단계 (2026-12-07)

5단계까지 반영된 코드를 다시 읽고 남은 문제를 골랐다. 큰 구조(폴더 · 의존 규칙 · 게임 규칙 위치)는 그대로 둔다. 다루는 것은 두 가지다.
- 같은 일을 파일마다 따로 하는 곳
- 테스트할 수 없는 위치에 있는 순수 로직

진행 방식은 §0과 같다. 단계마다 브랜치 하나를 쓰고, 사용자가 확인한 뒤 main에 반영한다.

### 6단계 — 일관성 (`refactor/6-consistency`)

| # | 항목 | 내용 | 동작 변화 |
|---|---|---|---|
| 6-1 | 글 작성 폼 이탈 경고 · S | `GuideFormPage` · `SecretNoteFormPage`에 `useUnsavedChangesGuard`를 건다. 저장 뒤 이동은 `DISCARD_UNSAVED_STATE`로 한다. 규칙 노트의 옛 id 채우기는 `RulesEditor` 마운트 effect에서 rules codec `deserialize`로 옮긴다(열자마자 "변경됨"이 되지 않게) | 있음: 작성 중에 나가려 하면 확인 |
| 6-2 | 플래너 수동 저장 훅 · S | `useManualSave`(초안 비교 · 저장 상태 · "저장됨" 2초 · 이탈 경고)와 `SaveStatusLabel`을 만든다. `StudentCard` / `InventoryPage`에 따로 있던 두 벌을 없앤다 | 있음: 인벤토리 저장 실패를 알린다(예전에는 조용히 실패) |
| 6-3 | 플래너 기본값 · 무기 성급 보정 · S | 화면 기본값 `DEFAULT_*`를 `plannerTargets.ts`의 `TARGET_DEFAULTS`로 옮기고, `normalizeTargets`도 같은 값을 쓰게 한다. 성급별 무기 레벨 보정은 `game/tables/weaponLevel.ts`의 `clampWeaponToStar`로 옮기고 테스트를 붙인다 | 없음 |
| 6-4 | 저장소 쓰기 확인 · S~M | `repositories/writeChecks.ts`를 만든다. `updateWithLock`은 모임 · 비밀 노트의 낙관적 잠금 두 벌을 합친 것이고, `requireChanged`는 0행이면 `NOT_FOUND`를 던진다. 적용 대상: 카테고리 이름 · 순서 · 삭제, 유저 비활성화 · 복원 · 역할 · 닉네임, 모임 장부 삭제 · 복원. 진행하면서 정보글 삭제 · 복원도 `restUpdateCount`로 바꿨고(0행이면 로그를 남기지 않음), 그 결과 쓰는 곳이 없어진 `restUpdate`(`return=minimal`)는 지웠다 | 있음: RLS에 막힌 쓰기가 성공처럼 보이지 않는다 |

6-4 확인: `.select('id')`를 붙이면 바뀐 행이 SELECT 정책을 통과해야 한다. 그렇지 않으면 Postgres가 오류를 낸다. `rls_hardening`의 SELECT 정책을 대상별로 확인했다.
- profiles와 categories는 모두에게, internal_categories는 editor 이상에게, meetup_ledgers는 admin에게 열려 있다. 해당 쓰기는 모두 admin(닉네임은 본인)이 하므로 문제없다.
- guides는 삭제된 글도 editor 이상에게 열려 있고, 삭제 · 복원은 editor 이상이 한다.

**6단계 결과 (2026-12-07)**
- 테스트가 104개에서 116개로 늘었다: 규칙 노트 id 채우기, 성급별 무기 레벨 범위 · 보정, 화면 기본값, 쓰기 확인(`lib/supabase` mock).
- 잠금 갱신과 성급 보정은 일부러 버그를 넣어 테스트가 잡는지 확인했다.
- 메인 번들은 852KB로 변화가 없다.
- 화면에서 할 일이 늘어난 곳은 다음과 같다.
  - 정보글 · 비밀 노트 작성 중 이동 확인
  - 인벤토리 저장 실패 알림
  - 막힌 쓰기를 실패로 표시

**뺀 것 — 상세 페이지 공용 데이터 로딩 훅.** id 파라미터 페이지가 응답 순서를 확인하지 않는다는 점은 사실이다. 하지만 같은 라우트 안에서 id만 바뀌는 이동이 앱에 없어서(상세로 가는 링크는 모두 목록에서 나온다) 실제 문제는 생기지 않는다. §4의 "범용 데이터 로딩 훅" 판단과도 같다.

### 7단계 — 순수 로직 꺼내기 · 테스트 (`refactor/7-pure-tests`)

§4의 "큰 페이지 분해"와는 다르다. 화면은 그대로 두고 계산만 꺼낸다.

| # | 항목 | 내용 |
|---|---|---|
| 7-1 | 제조 계산 · S | `CraftingCalcPage` 안의 확률 계산을 `calculator/utils/craftingCalc.ts`로 옮기고 테스트를 붙인다. 티어별 상태 6개는 티어 배열 하나로 줄인다. 데이터는 번들된 JSON이라 비동기 불러오기(로딩 상태)도 필요 없다 |
| 7-2 | 엘리그마 계산 · S | 페이지 안의 `getEligmaCostByTier`를 utils로 옮기고 테스트를 붙인다 |
| 7-3 | 이벤트 계산 · S | 이미 순수 함수인 `pointAccumulation.ts` / `materialExchange.ts`에 테스트만 추가한다 |
| 7-4 | SchaleDB 변환 · S~M | `schaledbStudentRepository`의 변환 약 200줄(스킬 설명 태그 해석 포함)을 별도 모듈로 옮기고 테스트를 붙인다 |
| 7-5 | 리세계 이름 해석 · S | 별명 → 정확히 일치 → 하나뿐인 부분 일치 규칙을 순수 함수로 만들고 테스트를 붙인다. 정적 별명 표는 렌더마다 만들지 않고 모듈 수준에 둔다 |

### 8단계 — 불러오기 규격 (`refactor/8-async-data`, 7단계보다 먼저)

**계기.** "중앙에서 일정한 규격의 함수를 부르는 구조가 낫지 않나"라는 질문을 받고 세 계층을 다시 확인했다.
- 데이터 접근(저장소)은 이미 중앙화돼 있다. 화면은 저장소만 부르고, 실패는 `AppError`로 던지며, 함수 이름 규칙이 같고, 쓰기 확인은 6단계에서 `writeChecks`로 모았다.
  - 범용 CRUD(`BaseRepository<T>`)나 문자열 이름으로 부르는 중앙 함수는 맞지 않는다. 테이블마다 REST · codec · JSON 문서 · 정렬 · 이중 저장소 · RPC가 달라서 예외 처리용 덮어쓰기만 늘어나고, 타입 추론을 잃는다.
- 규격이 빠진 곳은 화면이었다.
  - 23개 화면이 불러오기를 각자 구현한다.
  - UI의 `catch` 69개 가운데 불러오기 실패를 콘솔에만 남기는 화면이 14곳이다. 이 화면들에서는 네트워크 실패가 "없음"처럼 보인다. 예를 들어 공개 비밀 노트는 "존재하지 않거나 삭제된 페이지입니다", 정보글 목록은 "표시할 정보글이 없습니다"가 뜬다.
- 저장소에서는 `getGuideById` / `getNoteById`가 네트워크 오류까지 NOT_FOUND로 던진다.

| # | 항목 | 내용 |
|---|---|---|
| 8-1 | 공용 부품 · S | `hooks/useAsyncData(load, deps)` → `{ data, loading, error, reload, setData }`. 의존값이 바뀌면 새로 부르고 늦은 응답은 버린다. `reload`는 이전 값을 보여 준 채 다시 부르며 reject하지 않는다. `load = null`이면 기다린다. `components/ui/PageStatus`에 `ErrorState`(문구 + 다시 시도)를 추가하고, `utils/AppError`에 `nullIfNotFound`를 둔다 |
| 8-2 | 저장소 "없음" 구분 · S | `getGuideById` / `getNoteById`를 `maybeSingle`로 바꾼다. 오류는 API_ERROR, 행이 없으면 NOT_FOUND. 진행하면서 `repositories/readChecks.ts` `requireRow`로 모았고 `getLedgerById`에도 적용했다. 잘못 친 주소의 uuid 형식 오류(22P02)도 NOT_FOUND로 본다 |
| 8-3 | 화면 적용 · M | 13곳에 적용한다: 학생 목록 · 상세, 정보글 목록(카테고리 · 글 따로), 정보글 상세, 수정 이력, 삭제된 글, 카테고리 관리, 유저 관리, 비밀 노트 목록 · 공개 보기 · 삭제된 노트, 모임 목록, 공개 결산. 제조 계산기는 번들된 JSON이라 실패할 수 없어서 7-1에서 데이터 구조와 함께 정리한다 |

규칙: **불러오기 실패는 화면 안에 표시하고(다시 시도), 버튼 동작 실패는 alert로 알린다(`errorMessage`).**
적용하지 않는 곳: 편집 상태를 채우는 화면(글 작성 폼 · 모임 장부)과 플래너(`usePlannerData`). 이미 오류를 보여 주는 화면(인연 · 리세계 · 이벤트 계산기)은 손댈 때 옮긴다.

**8단계 결과 (2026-12-07)**
- 불러오기 실패를 콘솔에만 남기던 화면 14곳 중 13곳은 "불러오지 못했습니다 + 다시 시도"를 보여 주고, 없는 대상만 "찾을 수 없음"이 된다. 남은 한 곳(제조 계산기)은 실패할 수 없는 화면이다.
- 정보글 목록이 탭을 바꿀 때마다 카테고리를 다시 받던 것을 없앴다.
- 비밀 노트 공개 보기가 렌더마다 `deserialize`를 부르던 것을 노트당 한 번으로 바꿨다. 6-1 이후로는 예전 규칙 노트의 id가 렌더마다 새로 만들어지고 있었다.
- 같은 규칙에 따라 버튼 동작이 실패해도 반응이 없던 두 곳(리세계 PNG 저장, 송금 금액 복사)에 알림을 붙였다.
- 테스트가 116개에서 123개로 늘었다(`errorMessage` · `nullIfNotFound` · `requireRow`). 훅은 DOM 테스트 환경이 없어 화면에서 확인한다.
- 화면 코드는 337줄 줄고 231줄 늘었다. 메인 번들은 853KB로 그대로다.

**하지 않는 것 — TanStack Query 같은 라이브러리.** 캐시 · 중복 요청 제거 · 변경 후 자동 갱신이 장점이지만, 지금 문제(실패 표시 · 로딩 규격)는 작은 훅으로 해결된다. SchaleDB는 이미 localStorage에 캐시하고 있다. 화면 사이 캐시나 여러 목록의 동시 갱신이 실제로 불편해지면 그때 다시 판단한다.

**그다음 (선택) — DB 스키마 타입.** `supabase gen types`로 테이블 · 컬럼 타입을 만들어, 행 캐스트 69곳(`row.x as string`)을 컴파일러가 검사하게 한다. Supabase CLI 로그인과 프로젝트 ID가 필요하다(사용자 작업).

### 손댈 때 같이 (R5 방식)

- `MeetupLedgerPage`의 불러오기 · 저장 · 공유 · 마감 흐름(`useState` 16개)을 `useMeetupLedger(id)`로 옮긴다. 모임 기능을 늘릴 때 한다.
- 오류 문구를 `errorMessage(e, 기본 문구)`로 통일한다. 6-2에서 만들고 플래너 저장에만 먼저 쓴다. 나머지는 `e instanceof Error ? e.message`가 원문(영어 포함)을 그대로 보여 주는 곳이다.
- 숫자 · 날짜 포매터(약 15곳)와 클립보드 복사(3벌)를 공통화한다.
- 훅인 `usePlannerReloadKey`가 `service/planner/utils/plannerEvents.ts`에 있는 것을 옮긴다.
