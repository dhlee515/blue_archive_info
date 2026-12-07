# 감사 결과 수정 계획

> 근거: [AUDIT_2026-12-03.md](AUDIT_2026-12-03.md) (항목 ID 는 그 문서 기준)
> 작성: 2026-12-03 · 상태: **진행 중** — 1 · 2단계 커밋 완료(브랜치 `fix/audit-2026-12`, 2026-12-07 — 화면 수동 확인은 사용자 진행 중), 3단계 커밋 완료. 남은 것: 화면 수동 확인, `main` 반영, 4단계(확인 후 결정). 결정은 추천안(D2 는 B)으로 진행
> **데스크탑 앱 관련 항목은 보류** (2026-12-07 사용자 결정): 1-1(R1), 2-6 의 R2, D1, D9

## 0. 요약

- **목표**: 감사에서 "높음" 으로 분류된 버그 전부와, 재검증된 "중간" 버그를 고친다. 쉬운 "낮음" 항목은 같은 파일을 건드릴 때 함께 고친다.
- **제외**: OCR 가져오기(2026-06-15 부터 보류), 서버 RLS 를 확인해야 판단할 수 있는 항목, 기능 설계가 필요한 계산 한계(무기 부품 1.5배, 장비 레벨업 등) → §2 4단계에 "확인 후 결정" 으로만 남긴다.
- **진행 방식**: 4단계. 각 단계 안에서 항목별로 `수정 → npm run type-check → 수동 확인 → 커밋` 을 반복하고, 단계가 끝날 때마다 결과를 보고한 뒤 다음 단계로 넘어간다.
- **규모 표기**: S = 한두 파일 · 수십 줄, M = 여러 파일, L = 구조 변경 또는 DB 영향

## 1. 먼저 정할 것

수정 방법이 둘 이상이거나 사용자만 할 수 있는 일. 추천안대로 진행해도 되면 "추천대로" 로 답하면 된다.

| # | 결정 | 선택지 | 추천 |
|---|---|---|---|
| D1 | CI 빌드 환경 변수 (R1) | GitHub 저장소 Settings → Secrets 에 `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` 등록은 **사용자만 가능**. 워크플로 수정은 내가 함 | 등록 후 알려 주기. 두 값은 웹 번들에도 이미 들어가는 공개용 anon 값이라 노출 위험은 웹과 같음 |
| D2 | 숫자 입력 교차 보정 (P1, C4) | **A** `NumberInput` 에 `commitOnBlur` 옵션을 추가해 문제 칸만 입력 확정(blur / Enter) 때 `onChange` 호출 · **B** `onChange` 는 자기 값만 바꾸고 상대 값 보정은 새 `onCommit` 에서 | **B** (2026-12-04 변경). A 는 확정 전까지 값이 draft 에만 있어서 ① 저장 버튼이 비활성(`StudentCard.tsx:156` `!isDirty`)이라 첫 클릭이 먹히고 ② 그 칸에 커서가 있는 채로 탭을 닫으면 `beforeunload` 경고 없이 입력값이 사라짐. B 는 자기 값은 바로 반영되고 상대 값 보정만 확정 때 |
| D3 | 엘레프 입력 범위 (P2) | 플래너에 담긴 학생만 / + 보유량이 이미 입력된 엘레프 / 전체 학생 | **플래너 학생 + 보유량이 0 이 아닌 엘레프** (학생을 플래너에서 빼도 입력값이 사라지지 않게) |
| D4 | 뷰어 HTML 허용 범위 (G1) | YouTube 임베드만 허용 / 임의 iframe 허용 | **`youtube.com/embed` · `youtube-nocookie.com/embed` 만** 허용, 링크 `target="_blank"` 허용 + `rel="noopener noreferrer"` 강제 |
| D5 | 학생 스킬 표시 (S1) | 평타 표시 여부, 라벨 언어 | **평타 숨김**, 라벨을 `EX / 기본 / 강화 / 서브` 로. 애장품 강화판(`GearPublic`)은 "기본+", 전무 강화판(`WeaponPassive`)은 "강화+" |
| D6 | 프로필 조회 실패 · 비활성 계정 (G6) | 실패 시 `pending` 유지(현재) / 기존 사용자 유지 + 안내 · 비활성 계정 로그인 허용(현재) / 로그아웃 + 안내 | **실패 시 기존 사용자 유지(첫 로드면 재시도 안내)**, **비활성 계정은 로그아웃 + "비활성화된 계정입니다" 안내** |
| D7 | 플래너 목록 교체 방식 (P4) | **A** upsert 후 빠진 학생만 삭제(마이그레이션 불필요) · **B** Postgres 함수로 트랜잭션 처리(마이그레이션 적용 필요) | **A**. 실패해도 "남는 학생" 이 생길 뿐 목록이 비지 않고, 같은 학생의 행 id 가 유지되어 P3 도 완화됨 |
| D8 | 테스트 도입 | 지금처럼 type-check + 수동 확인 / 순수 함수용 vitest 추가 | 이번에는 **수동 확인**. 정산·플래너 계산·날짜 유틸에 vitest 를 붙이는 건 별도 작업으로 제안 |
| D9 | 릴리스 | 1단계 후 바로 v0.1.3 / 2단계까지 끝내고 v0.1.3 | **2단계 후 v0.1.3** (태그 push 는 사용자 확인 후) |

## 2. 단계별 작업

### 1단계 — 앱이 안 뜨거나 데이터가 사라지는 문제

#### 1-1. CI 빌드 환경 변수 — R1 · S — ⏸ 보류 (데스크탑)
- **변경**: `.github/workflows/release.yml` 의 `tauri-action` 단계 `env` 에 `VITE_SUPABASE_URL: ${{ secrets.VITE_SUPABASE_URL }}`, `VITE_SUPABASE_ANON_KEY: ${{ secrets.VITE_SUPABASE_ANON_KEY }}` 추가
- **선행**: D1 (secrets 등록)
- **확인**: 다음 태그 빌드의 설치 파일이 정상 실행되는지 — 태그 push 는 D9 에 따름

#### 1-2. 숫자 입력 교차 보정 — P1, C4 · M — 구현됨
- **변경**
  - `components/form/NumberInput.tsx`: `onCommit?: (value: number) => void` 추가 — blur 또는 Enter 에서 범위 보정이 끝난 최종 값으로 한 번 호출. 기존 `onChange` 동작은 그대로
  - 플래너 `LevelTargetInput.tsx`, `SkillTargetInput.tsx`, `PotentialTargetInput.tsx`, `BondTargetInput.tsx`, `WeaponTargetInput.tsx`: `onChange` 에서는 자기 칸 값만 바꾸고, 현재 ↔ 목표 맞추기는 `onCommit` 으로 옮김
  - `service/calculator/pages/BondCalcPage.tsx`: 현재 랭크 `onChange` 는 랭크만, 진행 EXP 보정 · 목표 올리기는 `onCommit`
  - 슬라이더(range)는 값이 바로 확정되므로 그대로
- **확인**: 현재 80 → 목표 "90" 입력 → 현재 80 유지 · 목표 90. 목표 50 입력 후 blur → 현재가 50 으로 내려감(의도된 보정). 인연 계산기 랭크 20 · 진행 500 → 랭크 "25" → 진행이 랭크 25 구간 기준으로만 보정
- **주의**: 입력 중(확정 전)에는 현재 > 목표 인 상태가 잠깐 있을 수 있음 — 계산기는 이 경우 0 으로 처리하므로 미리보기만 잠깐 0. 저장 버튼 클릭은 blur 가 먼저 일어나 보정된 뒤 저장되는지 확인

#### 1-3. 플래너 목록 교체 · 동기화 후 저장 유실 — P4, P3 · M — 구현됨
- **계획과 달라진 점**: 이미 없는 학생을 지우는 `removeStudent` 는 오류가 아니라 그냥 성공으로 둠(원하는 결과와 같고, 교체 후에도 행 id 가 유지되므로). 이벤트는 바뀐 저장소(`'local' | 'cloud'`)를 실어 보내 그 저장소를 쓰는 화면만 다시 불러옴. `StudentCard` 저장 실패가 콘솔에만 찍히던 것을 알림으로 표시
- **변경**
  - `repositories/plannerRepository.ts` `replaceStudents`: D7-A — `upsert(rows, { onConflict: 'user_id,student_id' })` 후, 새 목록에 없는 `student_id` 만 삭제
  - `repositories/localPlannerRepository.ts` `replaceStudents`: 같은 `studentId` 의 기존 id 유지 (클라우드와 동작 맞춤)
  - `updateStudent` / `removeStudent`(클라우드는 `.select('id')` 로 행 수 확인, 로컬은 id 존재 확인): 0행이면 `AppError('NOT_FOUND')` — 화면에 "다른 곳에서 데이터가 바뀌었습니다. 새로고침하세요" 표시
  - `service/planner/components/SyncDialog.tsx`: push / pull / 비우기 성공 후 `planner:replaced` 이벤트 발행 → `CultivationPlannerPage`, `PlannerStudentDetailPage`, `InventoryPage`, `LoginDataBanner` 가 받아서 다시 불러옴. 다시 불러오면 열린 화면의 저장 안 한 입력은 버려지므로 덮어쓰기 확인 문구에 "열려 있는 플래너 화면의 저장하지 않은 변경도 사라집니다" 추가 (지금도 그 입력은 동기화 후 저장하면 옛 id 로 가서 사라지거나, 덮어쓴 데이터를 다시 덮음)
- **확인**: 상세 페이지를 연 채 push → 화면이 다시 로드됨. 일부러 옛 id 로 저장하면(개발자 도구) 오류 표시. 백업 가져오기 중 네트워크 차단 → 클라우드 목록이 비지 않음

#### 1-4. 모임 회계 저장 중 입력 유실 · 다시 열기 — M1, M2, M3d · S — 구현됨
- **변경** (`service/admin/pages/MeetupLedgerPage.tsx`)
  - fieldset `disabled={locked || saving}`, 공유 토글·링크 재발급도 `saving` 중 비활성, 저장 버튼도 `shareBusy` 중 비활성 (M3d)
  - "다시 열기" 는 `handleSave` 를 타지 않고 `repositories/meetupRepository.ts` 에 새로 만들 상태 전용 메서드(`setStatus(id, status, updatedAt)`, 같은 `updated_at` 잠금)로 `status` 만 바꿈. `updateLedger` 는 저장할 때마다 `data` 를 다시 쓰고 `public_snapshot` 을 다시 계산하므로(`meetupRepository.ts:155`), 이걸로 다시 열면 검증 오류가 있는 데이터로 공개 결산이 덮어써짐 → 상태만 바꾸면 `data` · 공개 결산은 닫을 때 그대로 남음. `status` 는 가드 트리거 대상 컬럼이 아니라 총무도 바꿀 수 있음
- **확인**: 저장 직후 입력 시도 → 입력 불가. 오류가 있는 닫힌 장부(테스트용으로 만든 것) → 다시 열기 성공 후 오류 수정 가능

#### 1-5. 썸네일 교체 순서 — G4 · S — 구현됨
- **계획과 달라진 점**: 순서만 바꾸면 RLS 에 조용히 막힌 수정(`return=minimal`)도 성공으로 보여 옛 파일이 지워짐 → `lib/supabaseRest.ts` 에 바뀐 행 수를 돌려주는 `restUpdateCount` 를 추가해 `updateGuide` 에서 사용. 0행이면 `NOT_FOUND` 오류 + 파일은 아무것도 안 지움. 서버가 거절한 경우에만 방금 올린 파일을 지우고, 네트워크 오류는 실제로 반영됐을 수 있어 남겨 둠
- **변경**: `repositories/guideRepository.ts` `updateGuide` 를 "새 파일 업로드 → 행 업데이트 → 성공하면 옛 파일 삭제" 순서로. `createGuide` 는 insert 실패 시 방금 올린 썸네일 삭제
- **확인**: 썸네일 교체 정상 동작, 업데이트 실패 시(오프라인) 기존 썸네일 유지

### 2단계 — 잘못 표시되는 기능

#### 2-1. 엘레프 입력 — P2 · M — 구현됨
- **참고**: 보유량 기준 목록은 페이지를 불러올 때만 정함(입력 중 0 을 치면 칸이 사라지지 않게). SchaleDB 에 엘레프 아이템이 없는 학생 2명(호시노(무장), 슈에링(수영복))은 칸을 만들 수 없음
- **변경**
  - `service/planner/utils/inventoryCatalog.ts`: 인자에 엘레프로 보여 줄 학생 id 목록 추가 → `eleph` 그룹(키 = `String(studentId)`, SchaleDB items 에서 `Category: 'SecretStone'`, 이름 "○○의 엘레프") 생성. 머리 주석 정리
  - `service/planner/pages/InventoryPage.tsx`: 플래너 학생 목록을 불러와 D3 기준으로 id 목록을 만들어 전달
  - 이름·아이콘은 `getMaterialInfo` 가 items 에서 그대로 찾으므로 추가 작업 없음
- **확인**: 성급 목표가 있는 학생의 엘레프가 인벤토리에 나오고, 입력하면 플래너 부족분이 줄어듦

#### 2-2. YouTube 임베드 · 새 탭 링크 — G1 · S — 구현됨 (jsdom 으로 허용 · 차단 사례 확인)
- **변경**: `utils/sanitizeHtml.ts` 신설 — DOMPurify 설정(`ADD_TAGS: ['iframe']`, 필요한 속성 추가) + 훅으로 iframe `src` 를 D4 허용 도메인만 남기고, `target` 이 있는 링크에 `rel="noopener noreferrer"` 강제. `GuideDetailPage.tsx:134`, `FreeViewer.tsx:31`, `rules/bodyFormat.ts:48` 이 이 함수를 쓰게 변경
- **확인**: 에디터로 넣은 YouTube 가 가이드·자유 노트·규칙 본문에서 재생됨. 허용 외 도메인 iframe 을 DB 에 직접 넣으면 제거됨

#### 2-3. 학생 스킬 라벨 — S1 · S — 구현됨
- **계획과 달라진 점**: 처리하지 않던 태그를 키 이름으로 남기는 대신 SchaleDB `localization` 의 공식 이름(`BuffName`)으로 치환(`<b:>` 도 같은 경로, 손 매핑은 대체용). 전체 283명 · 1,484개 스킬에서 남는 태그 없음 확인. EX 코스트가 레벨마다 다르면 "5→4" 로 표시, 설명 줄바꿈 표시
- **변경**: `repositories/schaledbStudentRepository.ts` `SKILL_KEY_ORDER` 를 `Ex → EX`, `Public → Normal`, `GearPublic → Normal(+)`, `Passive → Passive`, `WeaponPassive → Passive(+)`, `ExtraPassive → Sub` 로 바꾸고 SchaleDB `Normal`(평타)은 제외. `StudentDetailPage.tsx` 라벨을 D5 대로. 처리하지 않는 설명 태그(`<d:…>`, `<c:…>`, `<s:…>`)는 꺾쇠 없이 키 이름만 남김
- **확인**: 아루 상세 → 하드보일드 샷(EX) · 느와르 어택(기본) · 느와르 어택+(기본+) · 사장님의 위엄(강화) · 사장님의 위엄+(강화+) · 무법자의 길(서브)

#### 2-4. 날짜 · 포인트 계산기 — C1, C2, C3, C5a, C5b · S — 구현됨
- **계획과 달라진 점**: 브라우저 시간대 대신 **한국 시간 고정**(`todayKst`). 예상 도달일은 "오늘도 하루로 센다"(남은 일수와 같은 기준) 로 맞춤 — 하루치면 오늘. 백업 파일 · 리세계 PNG 파일 이름의 날짜도 같은 함수로
- **변경**
  - `utils/date.ts` 신설: `todayYmd()`(로컬 기준 `YYYY-MM-DD`), `parseYmd()`(로컬 자정 Date), `formatYmd()`
  - `repositories/eventRepository.ts`, `events/archetypes/pointAccumulation/pointAccumulation.ts`, `events/shared/EventHeader.tsx` 에서 `toISOString().slice(0,10)` · `new Date('YYYY-MM-DD')` 를 위 함수로 교체
  - `canAchieve` 를 `remainingPoints === 0 || (…)` 로 (C3)
  - `ReportCalcPage.tsx` 진행률 `Math.round` → `Math.floor` (C5a)
- **확인**: PC 시계를 KST 00:30 으로 두고 종료 다음 날 이벤트가 "종료" 에 있음. 목표 달성 + 평균 0 → "✅ 가능", 예상 도달일 = 오늘

#### 2-5. 인증 — G2, G3, G6 · M — 구현됨
- **확정한 동작 (2026-12-07)**: 새로고침 직후 프로필 조회 실패 → 1초 뒤 한 번 재시도 → 그래도 실패하면 `pending` + 상단 안내(`AuthNoticeBanner`). 로그인 중 재조회 실패 → 기존 정보 유지. `deleted_at` 이 있을 때만 로그아웃 + 안내(로그인 화면에서는 오류 문구로). 마이페이지에서 튕길 때는 `/login?redirect=/mypage`
- **변경**
  - `service/auth/pages/MyPage.tsx`: `isLoading` 동안 로딩 표시, 끝난 뒤에만 `/login` 이동
  - `stores/authStore.ts`: `refreshUser()` 추가 → 닉네임 변경 후 `initialize()` 대신 호출 (G3)
  - `repositories/authRepository.ts` `fetchAuthUser`: `deleted_at` 도 조회(컬럼은 이미 있음 — 유저 관리가 사용 중), 조회 오류는 `AppError` 로 던짐 → `authStore` 가 D6 대로 처리(기존 사용자 유지 / 비활성 계정 로그아웃 + 안내). 단 `.single()` 의 "행 없음"(PGRST116 — 프로필이 없거나 RLS 가 비활성 행을 숨긴 경우)은 오류가 아니라 지금처럼 `pending` 으로 처리
- **확인**: `/mypage` 새로고침 유지. 닉네임 변경 즉시 사이드바 반영. 비활성화한 테스트 계정 로그인 → 안내 후 로그아웃

#### 2-6. 작은 수정 묶음 — S2, R2, G5a, S4a · S — 구현됨 (R2 제외)
- `service/reroll/pages/RerollPage.tsx`: SchaleDB 실패 시 오류 문구 + 다시 시도 버튼 (S2)
- ~~`components/Header/UpdateBadge.tsx`: `error` 상태에서도 클릭으로 다시 확인·설치 (R2)~~ — ⏸ 보류 (데스크탑)
- `router/index.tsx`: `MainLayout` 안에 `path: '*'` → 404 페이지, 루트에 `errorElement` → 레이아웃 포함 오류 화면 (G5a)
- `service/secretNote/plugins/rules/RulesEditor.tsx`: 자체 `newId()` 대신 `utils/id.ts` 사용 (S4a)

### 3단계 — 정리 · 방어

> 2026-12-07 전부 구현. 계획과 달라진 점:
> - 3-5: 슬러그 규칙 `[A-Za-z0-9_-]{3,64}`. 수정 화면에서 바꾸면 "기존 주소는 더 이상 열리지 않습니다" 안내
> - 3-6: `normalizeTargets`(`service/planner/utils/plannerTargets.ts`) 를 백업 · 클라우드 행 · 로컬 읽기에 모두 적용(정상 값은 그대로 — 스크립트로 확인). 로컬 손상 데이터는 `planner.local.v1.corrupt.<시각>` 으로 옮기고 `LocalDataNoticeBanner` 로 안내, 그 밖의 읽기 오류는 빈 데이터로 보지 않고 오류로
> - 3-7: ◉ 변경 경고는 직접 바꿀 때와 총무 지정으로 자동으로 바뀔 때 둘 다
> - 3-8: `personal_weapon.json` 은 사용자 결정으로 유지. OCR 관련 미사용 코드(`disposeTesseract`, `buildGridForPeriod`)와 데이터 형식용 미사용 필드(`hint` · `version` 등)도 유지

| # | 항목 | 변경 요지 | 규모 |
|---|---|---|---|
| 3-1 | S3 | `20260418_secret_notes_down.sql` 에서 `generate_short_slug()` 삭제 줄 제거 + 모임 회계가 쓴다는 주석 (이미 적용된 up 에는 영향 없음) | S |
| 3-2 | P5a | 부족분 툴팁 "애장품" → "육성" (`MaterialCell.tsx`), `MaterialBreakdown.gear` 주석 정정 | S |
| 3-3 | G5b | 삭제된 카테고리를 가리키는 글: 수정 폼에 "(삭제된 카테고리)" 표시 + 저장 전 선택 요구 | S |
| 3-4 | G5c, G5d | 로그 페이지의 삭제 글 표시·`restore` 액션 타입, 내부 공지 상세의 카테고리 · 삭제 후 이동 경로 | S |
| 3-5 | S4b, S4e | 사용자 지정 슬러그 검증(`[A-Za-z0-9_-]`, 길이 제한), 중복 시 전용 문구, 링크 복사 시 `encodeURIComponent`. 수정 폼은 슬러그를 바꾼 경우에만 전송 | S |
| 3-6 | P5c, P5d | 백업 `targets` 구조 검증·기본값 채우기, 클라우드 행 `targets` 가 `{}` 일 때 기본값. 로컬 저장소가 손상된 데이터를 읽으면 빈 값으로 덮지 않고 원본을 다른 키에 보관 후 안내 | M |
| 3-7 | M3a, M3b | ◉ 변경 시 완료 기록이 있으면 경고, 총무 선택에서 걸러진 기존 총무 안내 | S |
| 3-8 | 미사용 코드 | AUDIT §9 목록 삭제(`GuideCard.tsx`, 미사용 export 등)와 오래된 주석 정정. `personal_weapon.json` 은 삭제 여부 확인 후 | S |

### 4단계 — 확인 후 결정 (코드만으로 결정할 수 없음)

- **서버 정책 확인**: `profiles`, `guides`, `categories`, `internal_categories`, `guide_logs` 와 `guide-images` 버킷의 RLS 를 Supabase 대시보드에서 확인해 AUDIT §6 "RLS 에 따라 문제가 되는 것" 을 판정. 가능하면 정책을 `supabase/migrations/` 로 내보내 저장소에 남기기 (사용자 작업 또는 SQL 결과 공유 필요)
- **OCR 재개 시**: 런타임 자산 번들 또는 CSP 확장(O1), 인덱스 빌드 수정(O2), O3 목록
- **Tauri 공개 링크 주소**: 비밀 노트·모임 회계 링크가 앱 내부 주소로 복사되는 문제 — 데스크탑 배포 재개 시
- **계산 기능 설계**: 무기 부품 1.5배 반영, 장비 레벨업(강화석) 계산, 인연 권장 시 학생 간 선물 배분, 랭크 안 진행 EXP 반영

## 3. 검증

- 항목마다: `npm run type-check` (my-site/) → 해당 화면 수동 확인(각 항목의 "확인")
- 단계 끝마다: `npm run build` 로 프로덕션 빌드 확인
- 개발 서버도 `.env` 의 Supabase 프로젝트에 그대로 쓰므로, 쓰기가 있는 확인(플래너 push / pull / 백업 가져오기, 모임 회계 저장 · 다시 열기, 썸네일 교체, 비활성 계정)은 **테스트 계정 · 테스트 장부 · 테스트 글**로 한다
- 수동 확인은 `npm run dev` 웹 기준. 데스크탑 전용 항목(R1, R2)은 빌드 결과 또는 `npm run tauri:dev` 로 확인하며, 실행 환경이 없으면 확인하지 못했다고 보고

## 4. 커밋 · 문서

- 항목 하나당 커밋 하나, 메시지는 저장소 관례대로 `fix/<한국어 설명>` (예: `fix/플래너 목표 입력 시 현재 값이 내려가는 문제`). 커밋은 단계가 끝날 때 확인받고 한다
- 고친 항목은 `AUDIT_2026-12-03.md` 에 "✅ 수정 (커밋 해시)" 로 표시
- 동작이 바뀌는 항목은 `CLAUDE.md` 도 갱신: Gotchas(NumberInput · 날짜 · DOMPurify), 플래너 저장소 교체 방식, 인증 처리, 스킬 매핑

## 5. 위험 · 주의

### 데이터 · 마이그레이션 영향 (2026-12-04 점검)

- **적용할 마이그레이션 없음** (1~3단계, D7-A 기준). 라이브 DB 에 기대는 것은 이미 있는 두 가지뿐: `planner_students` 의 `unique (user_id, student_id)` (마이그레이션 파일에 있음 — 없으면 upsert 가 **삭제 전에** 실패하므로 안전), `profiles.deleted_at` (유저 관리가 이미 사용). RLS `planner_students_own` 이 `for all` 이라 upsert(INSERT + UPDATE) 도 허용됨
- 3-1 은 down 파일 **수정만** — 실행할 것 없음. D7-B 를 고르거나 4단계에서 RLS 를 바꾸게 되면 그때는 DB 작업이 생김
- **저장된 데이터를 일괄로 지우거나 고쳐 쓰는 항목 없음**. 쓰기 경로가 바뀌는 항목은 1-3(교체 방식), 1-4(다시 열기), 1-5(썸네일 순서), 2-1(인벤토리에 새 키 추가), 3-5(슬러그는 바꿀 때만 전송), 3-6(손상 데이터 보관) — 모두 기존보다 잃는 경우를 줄이는 방향
- 표시만 바뀌는 항목(2-2 HTML 정화, 2-3 스킬, 2-4 날짜)은 저장 데이터를 건드리지 않음
- 기존 동작 그대로인 것: 옛 형식 모임 장부는 저장할 때마다 새 형식으로 고쳐 써짐(`normalizeLedgerData`, 문서화된 동작)

- **NumberInput**: 공용 컴포넌트라 기본 동작은 바꾸지 않고 옵션으로만 추가. 옵션을 켠 칸은 입력 중 미리보기가 늦게 반영됨
- **upsert 교체(D7-A)**: `(user_id, student_id)` unique 제약을 이용. 삭제 단계가 실패하면 빠졌어야 할 학생이 남을 수 있음 → 오류 문구로 알림
- **iframe 허용(D4)**: 도메인 검사 없이 iframe 을 열면 저장된 HTML 로 임의 페이지를 띄울 수 있으므로 훅의 `src` 검사가 핵심
- **스킬 매핑**: 학생 페이지에만 영향(플래너·인연 계산기는 원본 SchaleDB 를 직접 씀)
- **날짜**: 이벤트 JSON 의 날짜를 "한국 시간 기준 그날" 로 해석하도록 바뀜. 실제 게임 이벤트 종료 시각(예: 10:59)까지 반영하는 것은 범위 밖
- **인증(D6)**: 비활성 계정 로그아웃은 클라이언트 처리일 뿐이고, 실제 차단은 서버 RLS 에 달려 있음(4단계)
