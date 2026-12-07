# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Blue Archive Info (site name 프라나 AI) — React 19 + TypeScript app for the Korean game "Blue Archive". Provides character info (SchaleDB-backed), guides, a reroll recommendation page, calculators (Eligma / crafting / event / report / bond rank), a cultivation planner with material deficit reporting, and an admin area (users, guide categories, internal notices, secret notes, offline meetup ledgers). Ships as both a web SPA (Vercel, `vercel.json` SPA rewrite) and a Tauri 2 desktop app with auto-update (+ an OCR inventory import that is on hold). Dynamic data lives in Supabase (Auth, Postgres via PostgREST, Storage).

## Tech Stack

Versions are the installed ones (`package.json` uses `^` ranges with lower minimums).

- **React 19.2** with TypeScript 5.9 (strict mode, target ES2020, `moduleResolution: bundler`)
- **Vite 6.4** (build tool, dev server — port 5173, `strictPort`)
- **React Router 7.13** (SPA routing, `createBrowserRouter`)
- **Tailwind CSS 4.2** via `@tailwindcss/vite` plugin (no separate tailwind.config)
- **Zustand 5.0** (state management — currently only `authStore`)
- **Supabase** (Auth, PostgreSQL DB via PostgREST, Storage)
- **SchaleDB** (remote `kr` JSON — students / items / equipment / config are used; raids / currency / furniture / localization endpoints are defined but unused — cached in localStorage, 24h TTL + stale-while-error)
- **Tiptap 3** (`service/guide/components/RichTextEditor` — guides, `free` notes, and every rich field of `rules` notes: subtitle, item bodies, banner, footer). It reads `content` only when it is created (no sync effect), so mount it after the data has loaded; images arrive through the `onImageUpload` prop
- **dnd-kit** (drag-and-drop: category ordering, planner student ordering, event card-matching board)
- **Tauri 2** (desktop wrapper) with plugins: `updater`, `store`, `dialog`, `process` (+ `log` in debug builds)
- **Others**: `lucide-react` (icons), `dompurify` (sanitizes stored HTML in guide / secret note viewers through `utils/sanitizeHtml.ts` — see Gotchas), `modern-screenshot` (reroll page PNG export), `tesseract.js` + `@huggingface/transformers` (browser OCR, on hold)
- **vitest 5** (dev only — pure-function tests, see Commands)
- **Package manager**: npm

## Commands

```bash
npm run dev          # Vite dev server on http://localhost:5173
npm run build        # tsc + vite build → dist/
npm run preview      # Preview production build
npm run type-check   # tsc --noEmit
npm test             # vitest run (pure-function tests, src/**/*.test.ts)
npm run test:watch   # vitest in watch mode
npm run tauri:dev    # Tauri desktop in dev (spawns Vite via beforeDevCommand)
npm run tauri:build  # Tauri desktop production build + updater artifacts
npm run build:ocr-index  # Build public/ocr/* matching index (tsx tools/ocr_build_index.ts)
npm run verify:ocr       # OCR pipeline check (tsx tools/ocr_verify.ts)
```

Run these from `my-site/`. Verify changes with `npm run type-check`, `npm test` and by running the app.
- **Tests** (vitest 5, since 2026-12-07): `vitest.config.ts` merges `vite.config.ts`, so `@/` works.
  - Tests cover only pure functions in the Node environment: date / content codec / chunk-reload guard, planner target normalization / backup parsing / cost calculators / EXP conversion, bond and report calculators, secret-note codecs and the rule-icon list, and meetup settlement. Settlement has seeded random ledgers that check Σ balances = 0 and that every node ends at 0 after the transfers.
  - Expected values come from the `data/planner` tables and documented totals, not from running the code.
  - Repositories and pages aren't tested: `lib/supabase.ts` throws at import without env vars.
  - Put a new test next to its module as `*.test.ts`.
  - `src/architecture.test.ts` checks the folder dependency rules (see Architecture → Dependency rules).
- `tsconfig.json` has `noUnusedLocals` / `noUnusedParameters` on (prefix an intentionally unused parameter with `_`). It includes only `src`, so `tools/`, `vite.config.ts` and `vitest.config.ts` are not type-checked.

## Architecture

All source code lives under `my-site/src/`.

**Path alias**: `@/` → `src/` (configured in both tsconfig.json and vite.config.ts)

### Key directories

- `router/index.tsx` — Route definitions (all wrapped in `MainLayout`)
- `service/{feature}/pages/` — Page components per feature domain (home, student, guide, calculator, planner, reroll, secretNote, meetup, auth, admin, label). Pages are grouped by feature, not by who may open them. The secret-note and meetup management pages live with their public views in `service/secretNote/` / `service/meetup/`. Guide logs, deleted guides, internal notices and both category managers (+ `CategoryManager`) live in `service/guide/`. `service/admin/` holds only `UserManagePage` (moved 2026-12-07, URLs unchanged)
- `service/{feature}/components/` — Feature-specific components
- `service/calculator/events/` — Event calculator plugin system: `archetypes/<camelCase>/` (e.g. `pointAccumulation/`; Form + pure calc where needed — `cardMatching/` is a UI-only drag-and-drop memo board whose state isn't saved) registered in `archetypes/index.ts`. Every Form receives the whole `EventConfig` union and narrows it with an early return before its hooks — copy that pattern. `events/shared/` has `EventCalcShell` / `EventHeader`
- `service/calculator/utils/` — Pure helpers for calculator pages: `reportCalc.ts` (reachable level from EXP). The bond calculator's rules live in `game/bond.ts`
- `game/` — **Game rules and tables shared by the planner and the calculators**. It never imports a feature folder, and the calculator and planner never import each other (see Dependency rules).
  - `tables/`: student / weapon / skill / potential / bond / eleph cost tables over `data/planner/*.json`.
  - `gameData.ts`: SchaleDB loaders `loadGameData` / `loadStudentsAndItems` / `loadCommonFavorTags`, raw SchaleDB shape.
  - `bond.ts`: bond EXP (`calculateBondExp`, `requiredBondExp`, `maxBondFromExp`), gift multiplier `favorMultiplier`, `getFavorItems` / `getFavorChoiceBoxes`, `isLimitedGift`, `choiceBoxValue`, the gift table and shortfall suggestion.
  - `level.ts`: `calculateLevelCost`.
  - `expItems.ts`: report / weapon-part / equipment-stone EXP values, totals and grade breakdown, plus the weapon-part bonus mapping. Its item keys `report:` / `wpart:` / `estone:` are shared by the planner inventory and the report calculator.
  - Moved here from the planner / calculator folders 2026-12-07.
- `service/secretNote/plugins/` — Note-type plugin system: `{type}/codec.ts` (type / label / empty value / serialize / badge, no React) registered in `plugins/codecs.ts`, and `{type}/index.ts` (codec + lazy `Editor` + `Viewer`) registered in `plugins/registry.ts`
- `service/planner/utils/` — Pure calculation utilities (`cultivationCalculator/` — per-domain files behind an `index.ts` barrel; cost tables and level / bond rules come from `@/game`), dual-backend factory (`plannerRepoFactory.ts`), local ↔ cloud sync (`plannerSync.ts`, formerly `lib/sync.ts`), backup/restore (`plannerBackup.ts`), `inventoryCatalog.ts`, `syntheticExp.ts` (EXP-item holdings → synthetic `student_exp` / `weapon_exp` totals for the deficit), `materialInfo.ts` (material key → display name / icon). Page data / deficit hooks are in `service/planner/hooks/`
- `service/meetup/` — `utils/meetupSettlement.ts` (pure settlement math), `components/SettlementSections.tsx` (summary / balance / transfer cards shared by the ledger page and the public page), `components/MemberPickerModal.tsx`
- `components/` — Shared: `Header/` (`Header`, `UpdateBadge` and `ModeBadge` — both Tauri-only, ModeBadge opens `SyncDialog` — `LoginDataBanner`, shown after login when local planner data exists, `AuthNoticeBanner`, shows `authStore.authNotice`, and `LocalDataNoticeBanner`, shown when corrupt local planner data was quarantined), `layouts/MainLayout` (calls `authStore.initialize()`), `errors/` (`RouteErrorPage` — router `errorElement`; `NotFoundPage` — `path: '*'`), `navigation/Sidebar`, `guards/AdminRoute` (3 guards in one file), `form/NumberInput` (all integer inputs — see Styling), `student/StudentPickerModal` (student search grid — planner add + bond calculator), `ui/` (`Modal` — shared overlay / panel / title + close header with Esc, scroll lock and `role="dialog"`; `PageStatus` — `LoadingState` / `EmptyState`; `styles.ts` — repeated Tailwind class strings, see Styling)
- `hooks/` — Shared React hooks: `useUnsavedChangesGuard(isDirty)` (see Gotchas). Feature hooks live in `service/{feature}/hooks/` (`service/planner/hooks/usePlannerData.ts`)
- `repositories/` — Data access layer (Supabase / SchaleDB remote / static JSON / localStorage — see Repositories table)
- `types/` — Domain types (per-module imports, no barrel)
- `utils/` — Utility functions (`AppError`, `format.ts` (SchaleDB enums → Korean labels), `contentCodec.ts` (Base64 content), `roles.ts` (`isAdminRole` / `canEditRole`), `id.ts` (`newId()` — `crypto.randomUUID` with a fallback for non-secure contexts such as phone → LAN-IP dev server), `date.ts` (KST calendar dates — `todayKst`, `daysBetween`, `addDays`, `endOfDayKstMs`), `sanitizeHtml.ts` (DOMPurify for stored rich text — see Gotchas), `chunkReload.ts` (lazy-chunk load failure → reload once — see Gotchas))
- `data/` — Static JSON: `crafting/` (3-tier probability tables: node weights + per-node item weights joined on `nodename`; the shown chance is node × item; ~1.2 MB of JSON, ~760 KB minified, imported by `craftingRepository` and so loaded only with the lazy `CraftingCalcPage` chunk), `planner/` (`student_level` / `weapon_level` / `skill_cost` / `potential_level` / `bond_exp` cost tables + `exp_conversion` item EXP values), `events/` (per-event configs, glob-loaded by `eventRepository`), `reroll.{kr,jp}.json` (reroll picks per server), `studentAliases.json` (nickname aliases for the reroll page search), `weapon_star.json` (Eligma calculator + `game/tables/weaponStar.ts`), `logo.png`. `personal_weapon.json` is not imported anywhere
- `stores/` — Zustand stores (`authStore` is the only one; also exports `useIsAdmin()` / `useCanEdit()` boolean hooks)
- `lib/` — Infrastructure: `supabase.ts` (client — auth `lock` replaced by a no-op, see Data flow), `supabaseRest.ts` (raw-fetch writes — see Data flow), `ocr/` (browser OCR pipeline — see Desktop app), `schaledb.ts`+`schaledbCache.ts`+`schaledbImage.ts` (remote fetch + TTL cache + stale-while-error; `SCHALEDB_REGION` = region array index `[Jp, Global, Cn]`, KR server = Global, `isReleasedInGlobal()`), `kvstore.ts` (`WebKVStore` ↔ `TauriKVStore`), `runtime.ts` (`isTauri()`), `updater.ts` (Tauri auto-update), `ocrMatching.ts` (Korean-aware fuzzy matching)
- `styles/` — `global.css` (Tailwind imports), `editor.css` (Tiptap styles)

### Dependency rules

Enforced by `src/architecture.test.ts` (`npm test`). It scans every `@/…` import (static, dynamic, side-effect) outside test files.

| Folder | May import |
|---|---|
| `types/` | nothing outside `types` |
| `utils/` | `types` |
| `lib/` | `lib`, `types`, `utils` — no repositories or feature folders |
| `game/` | `types`, `lib`, `utils`, `data` — never a feature folder |
| `repositories/` | anything but feature UI: no `service/*/components`, `pages` or `hooks`, no `plugins/registry`, no `components/` or `stores/`. Pure feature functions are fine: `plannerTargets.normalizeTargets`, `meetupSettlement` normalization / snapshot, `secretNote/plugins/codecs` |
| shared `components/` | feature folders only for the header's planner sync (`SyncDialog`, `plannerSync`, `plannerEvents`) |
| `service/calculator` ↔ `service/planner` | never each other — shared rules go to `game/` |
| `service/*/pages/*` | imported only by `router/index.tsx` |

Inside a feature folder, use relative imports (`../utils/…`). To share something between features, move it to `game/` (game rules), `components/` / `hooks/` (UI) or `utils/` (generic) rather than importing across features.

### Routes

| Path | Page | Guard |
|------|------|-------|
| `/` | HomePage | — |
| `/students` | StudentListPage | — |
| `/students/:id` | StudentDetailPage | — |
| `/guide` | GuideListPage | — |
| `/guide/new` | GuideFormPage (lazy) | EditorRoute |
| `/guide/:id` | GuideDetailPage | — (in-component check redirects internal notices for non-editors) |
| `/guide/:id/edit` | GuideFormPage (lazy) | EditorRoute |
| `/reroll` | RerollPage | — (`?region=kr` / `jp`, alias search, PNG export) |
| `/calculator/eligma` | EligmaCalcPage | — |
| `/calculator/crafting` | CraftingCalcPage | — |
| `/calculator/event` | EventCalcHubPage | — |
| `/calculator/event/:eventId` | EventCalcDetailPage | — |
| `/calculator/report` | ReportCalcPage | — |
| `/calculator/bond` | BondCalcPage | — (bond rank calculator, single student) |
| `/planner/cultivation` | CultivationPlannerPage | — (works for anon via localStorage) |
| `/planner/cultivation/:plannerStudentId` | PlannerStudentDetailPage | — |
| `/planner/inventory` | InventoryPage | — (works for anon via localStorage) |
| `/dev/label` | LabelPage | — (**dev server only** — registered when `import.meta.env.DEV`, so production builds drop it and the path falls to `NotFoundPage`. OCR 라벨링/진단 도구, 사이드바 미노출. "JSON 저장" posts to the dev-only `/api/save-label` middleware in `vite.config.ts` → `my-site/data/labels/`) |
| `/login` | LoginPage | — (honors `?redirect=<path>` after login) |
| `/signup` | SignUpPage | — |
| `/mypage` | MyPage | — (waits for auth loading; logged out → `/login?redirect=/mypage`) |
| `/admin/users` | UserManagePage | AdminRoute |
| `/admin/categories` | CategoryManagePage | AdminRoute |
| `/admin/guide-logs/:id` | GuideLogPage | AdminRoute |
| `/admin/deleted-guides` | DeletedGuidesPage | AdminRoute |
| `/admin/notices` | InternalNoticePage | EditorRoute (internal notices = `guides` rows with `is_internal`) |
| `/admin/internal-categories` | InternalCategoryManagePage | AdminRoute |
| `/n/:slug` | SecretNoteViewPage | — |
| `/admin/notes` | SecretNoteManagePage | EditorRoute |
| `/admin/notes/new` | SecretNoteFormPage | EditorRoute |
| `/admin/notes/:id/edit` | SecretNoteFormPage | EditorRoute |
| `/admin/deleted-notes` | DeletedNotesPage | EditorRoute |
| `/admin/meetups` | MeetupManagePage | AuthRoute (offline meetup ledgers — admin creates/edits all, editor reads all, a ledger's treasurer edits that ledger; RLS decides what each user sees. Soft-deleted ledgers are listed / restored on this page — no separate route) |
| `/admin/meetups/:id` | MeetupLedgerPage | AuthRoute (editable for admin + that ledger's treasurer, read-only otherwise) |
| `/m/:slug` | MeetupSettlementViewPage | — (public settlement snapshot, only when sharing is on) |
| `*` | NotFoundPage | — (inside `MainLayout`; render errors → `RouteErrorPage`, see Gotchas) |

### Role-based access

4 roles: `admin`, `editor`, `user`, `pending`
- **AdminRoute** — admin only
- **EditorRoute** — admin + editor
- **AuthRoute** — any logged-in user (excludes `pending`)
- On failure AdminRoute / EditorRoute redirect to `/guide`; AuthRoute redirects to `/login` (without `?redirect`)
- Role checks go through `utils/roles.ts` (guards, Sidebar) or `useIsAdmin()` / `useCanEdit()` (components) — avoid inline `role === '...'` comparisons. `pending` has no helper yet, so `role === 'pending'` still appears inline (AuthRoute, Sidebar, UserManagePage, MemberPickerModal)
- **Sidebar**: public groups 정보 / 계산기 / 플래너; account area shows 유저 관리 to admin, 비밀 노트 and 내부 공지 to editor+, 모임 회계 to editor+ and to members who are treasurer of a live ledger. Pages not in the sidebar are linked from their parent pages: `/admin/categories`, `/admin/deleted-guides`, `/admin/guide-logs/:id` from GuideListPage; `/admin/internal-categories` (+ deleted guides, logs) from InternalNoticePage; `/admin/deleted-notes` from SecretNoteManagePage

### Data flow

- **Dynamic user data** (guides, profiles, categories, secret notes, planner): Pages → Repositories → **Supabase** (PostgREST + JS SDK; planner uses RLS `user_id = auth.uid()`)
- **Game data** (students, equipment, items, skills): Pages → `SchaleDBStudentRepository` / direct `fetchSchaleDB` → **SchaleDB JSON** (cached in localStorage under `schaledb_*` keys, 24h TTL + stale-while-error; on `QuotaExceededError` the oldest `schaledb_*` entry is evicted and the write retried once). `studentRepository` is a thin facade over the SchaleDB version (translated display types). Planner pages and BondCalcPage load the raw SchaleDB shape through `game/gameData.ts`. The two models are deliberate: display vs calculation.
- **Event configs**: `import.meta.glob('@/data/events/*.json', { eager: true })` — drop a JSON in (`id` = URL slug, `startDate` / `endDate` = date-only `YYYY-MM-DD`; nothing is validated at runtime). The hub lists only active (`start ≤ today ≤ end`) and ended events — not-yet-started ones are hidden but reachable by URL — and "today" is the **KST** date (`utils/date.ts` `todayKst`; an event counts as running through the whole KST end date, not the in-game end hour).
- **Cultivation planner — dual backend**: `plannerRepoFactory.getPlannerRepo(userId)` returns Supabase impl when logged in, `LocalPlannerRepository` (kvstore → localStorage in web / `@tauri-apps/plugin-store` JSON file in desktop) when anon. Same interface either way. Switching identities does NOT auto-merge; `service/planner/utils/plannerSync.ts` exposes explicit `pullFromCloud` / `pushToCloud` via `SyncDialog` — each replaces the whole dataset on the other side (no timestamps compared). `replaceStudents` upserts on `(user_id, student_id)` and then deletes the students missing from the new list, so a student present on both sides keeps its row id and a failure leaves extra students rather than an empty list (local does the same). After push / pull / clear, `SyncDialog` fires `notifyPlannerReplaced('cloud' | 'local')` (`utils/plannerEvents.ts`); the planner pages (through `usePlannerData`) and `LoginDataBanner` reload through `usePlannerReloadKey`, dropping unsaved edits. A save to a row that no longer exists throws `NOT_FOUND` (`updateStudent`); removing an already-missing row is a no-op. On the web, `SyncDialog` is reachable only from `LoginDataBanner`.
- Guide content is **Base64 encoded** before storage, decoded on read (same pattern for `secret_notes`; shared codec in `utils/contentCodec.ts`)
- Images stored in **Supabase Storage** (`guide-images` bucket; shared by guides and secret notes) via `ImageRepository`
- **Raw REST writes (do not revert to SDK)**: every guide write (create / update / soft delete / restore) plus `guide_logs` inserts, and the password change (`updatePassword`), use `lib/supabaseRest.ts` (`restInsert` / `restUpdate` / `restUpdateCount` / `updateAuthUser`) instead of supabase-js. `updateGuide` uses `restUpdateCount` (returns the changed row count) and replaces a thumbnail as upload new → update row → delete old only if a row changed; a server-rejected write deletes the just-uploaded file, other failures leave files alone. Calling the SDK inside an `onAuthStateChange` callback can deadlock supabase-js's internal auth lock and hang later SDK queries (af8ff4f). `lib/supabase.ts` also replaces the SDK's auth `lock` with a pass-through (`(_, _, fn) => fn()`). Profiles, categories, secret notes, planner and meetup ledgers still write through the SDK. `restInsert` uses `return=minimal`, so `createGuide` re-queries the author's newest guide to get the new id.
- **Auth state**: `authStore` reacts only to `SIGNED_IN` / `SIGNED_OUT`, and `initialize()` runs once (later calls are no-ops — use `refreshUser()` to re-read the profile, e.g. after a nickname change). `AuthRepository.fetchAuthUser` reads `nickname` / `role` / `deleted_at` (`maybeSingle`): no row → role `pending`; query error → `API_ERROR`; `deleted_at` set → `UNAUTHORIZED`. The store's `applyProfile` decides what happens. On an error it retries once after 1 s, then keeps the same user's existing info, or falls back to `pending` on a fresh load, and shows `authNotice`. A deactivated account is signed out with a notice (`LoginPage` shows it inline). This is client-side only — real blocking still depends on RLS, and if RLS hides a deactivated user's own profile row it looks like "no row" (`pending`). While `store.signIn` runs, the `SIGNED_IN` listener skips its own fetch.
- Deletes are **soft delete** (`deleted_at` column) — also how users are deactivated / reactivated (`profiles.deleted_at`, UserManagePage)
- Guide edits tracked via `guide_logs` table
- **Internal notices** are `guides` rows with `is_internal = true` (categories in `internal_categories`); `GuideRepository.getGuides(categoryId, isInternal)` filters on it. `/admin/notices` lists them — `GuideListPage` and `InternalNoticePage` both render `service/guide/components/GuideBoard` (`kind: 'public' | 'internal'`; per-board titles, category repository, links and the "내부" badge live in its `BOARDS` table, so a change to the list UI applies to both); new notices use `GuideFormPage` with `?internal=true` (+ `&category=`), while on edit the flag comes from the row. Since `20261207_rls_hardening`, the server returns no row for internal / deleted guides to non-editors. `GuideDetailPage` then shows "찾을 수 없습니다" plus a login link for anon users. Its older client-side redirect (anon → `/login?redirect=…`, others → `/guide`) only runs if a row comes back.
- **Magic category names**: rows named `전체` and `공지` are special in both `categories` and `internal_categories` — `전체` is the "all" tab, `공지` guides are pinned at the top in red. Only `CategoryManager`'s UI protects them from rename / delete. Deleting a category is a soft delete. Its guides keep the dead `category_id`, so they show only under `전체`. `GuideFormPage` then shows "(삭제된 카테고리)" and blocks saving until a live category is picked.
- `secret_notes` is managed by **editor+** (admin and editor have the same rights: list, write, edit any note, soft delete / restore, custom slug / regeneration — `20261207_secret_notes_editor`; only the admin policy allows a hard `DELETE`, which the app never sends). Saves are guarded by an `updated_at` optimistic lock (the edit form passes the loaded `updatedAt`; 0 rows → `CONFLICT` if the note is still live, else `NOT_FOUND`; the DB trigger bumps `updated_at` on every update, so a delete or slug regeneration in between also conflicts), and delete / restore throw `NOT_FOUND` when no row changed.
- `secret_notes` uses a 12-char random slug (DB trigger; an editor+ may set a custom slug or regenerate it) and is only reachable via `/n/:slug`. A custom slug must match `SecretNoteRepository.SLUG_PATTERN` (`[A-Za-z0-9_-]{3,64}`), a clash with any note including deleted ones → `CONFLICT`, and the edit form sends the slug only when it changed (re-sending the loaded slug used to revive a link regenerated in another tab); older slugs outside the pattern keep working and links are copied `encodeURIComponent`-ed; anon access goes through a `SECURITY DEFINER` RPC so the table itself stays editor+ only
- `secret_notes` supports pluggable content types via `note_type` column (`'free' | 'rules'`). `free` stores Base64 HTML in `content`; `rules` stores a structured JSON in `structured_data` (with `content = ''`; a DB check requires `structured_data` whenever `note_type <> 'free'`). Each type is encapsulated as a plugin under `service/secretNote/plugins/{type}/`: `codec.ts` (serialize / deserialize / empty value / badge — no React) and `index.ts` (codec + `Editor` via `React.lazy` + `Viewer`). `secretNoteRepository` and `TypeBadge` use only `codecs.ts` (`getCodec`), so the data layer and list pages never pull in the Tiptap editor, and the public view (`/n/:slug`) loads the editor chunk only on the edit page (which wraps `Editor` in its own `Suspense`). Adding a new type = add the literal to `NoteType` (`types/secretNote.ts`) + a plugin folder + one line each in `plugins/codecs.ts` and `plugins/registry.ts`. The `rules` plugin's `deserialize` is a plain cast (no validation); its rich fields may hold HTML or legacy plain text, so viewers go through `bodyToSafeHtml` and editors through `bodyForEditor` (`rules/bodyFormat.ts`)
- **`meetup_ledgers`** (offline meetup accounting — see `PLAN_meetup_ledger.md`; settlement math is pure in `service/meetup/utils/meetupSettlement.ts`):
  - **Access**: RLS = admin all + editor SELECT + treasurer SELECT/UPDATE on rows where `auth.uid() = any(treasurer_user_ids)`; trigger `meetup_ledgers_guard_bu` blocks non-admins from changing `treasurer_user_ids` / `deleted_at` / `created_by`. The treasurer policies also require a non-`pending` role, and treasurer UPDATE only applies to non-deleted rows; `status` has a DB check (`'open' | 'closed'`). In the UI, admin and that ledger's treasurers can edit, everyone else is read-only; `status: 'closed'` (정산 완료) also locks editing. Non-admin treasurers can also toggle sharing, regenerate the link and close / reopen; the sharing controls sit outside the locked fieldset, so they still work on a closed ledger. Any `validateLedger` issue blocks save and closing and hides the settlement / transfer cards. Reopening goes through `MeetupRepository.setStatus` (status only — `data` and `public_snapshot` stay as they were at close), so a closed ledger with issues can still be reopened and fixed. While a save is in flight the inputs are disabled, and save and share changes are never sent at the same time (both lock on the same `updated_at`).
  - **Storage**: the whole ledger is one jsonb `data` document (`MeetupLedgerData`, `version: 2`, normalized on read). The period is two columns `meetup_date` (start) + `meetup_end_date` (null = one day, DB check end ≥ start) and is display-only.
  - **Model**: each participant has `prepaid` (money handed to the treasurer beforehand, always credited back) and `settledAmount` (set by the per-person 완료 checkbox, hub mode only — it stores the current full balance; null = not settled). Each expense is an "event" (e.g. 고기 1차) paid by `TREASURY` (from prepaid money) or a participant, split evenly among attendees (`splitEven` — leftover won go to the first ids). Attendance is stored as the list of **absent** participant ids (`expense.absent`), so a new event and a later-added participant default to attending; toggled from the expense card or the participant row (`toggleAbsent`); `expenseSharers` resolves who pays.
  - **Settlement** (`computeSettlement`, integer won): balance = prepaid + expenses paid personally − event shares; the treasury (prepaid − treasury-paid expenses) always settles to 0 (invariant Σ balances + treasury = 0). `transferMode` is `hub` (총무 경유 — everyone settles with the settlement treasurer `data.treasurerId`; people already marked settled only send / receive the later `diff`) or `min` (greedy fewest transfers, ignores settled marks); with no treasurer it is forced to `min`. A treasurer is required as soon as there is prepaid money or a treasury payment (`needsTreasurer`). There are no fee tiers / fee-covered expenses / surplus-deficit modes any more.
  - **Legacy data**: older shapes (fee tiers + 선납, covers `fee` / `split` / `present` / `event`, attendance windows) are converted in `normalizeLedgerData(raw, period)` on read (paid fee → prepaid, fee-covered → everyone shares; the only place the period matters) and rewritten on the next save. Public snapshots saved before that keep rendering via the optional legacy fields (`LegacyMeetupSummary`, `tierLabel` / `feePaid` / `attendLabel` / `date`).
  - **Participants & treasurers**: creating a ledger requires at least one treasurer (MeetupManagePage); the treasurers become the first participants and the first one becomes ◉. Participants are picked from site members (`MemberPickerModal` → `AuthRepository.getAllUsers()`); 회원 추가 is open to anyone who can edit the ledger, so a non-admin treasurer relies on `profiles` being readable by members (that policy isn't in the repo). `userId` + nickname are copied at add time (suffix ` (2)`, ` (3)` … on clashes); `userId` never goes into the public snapshot; `userId: null` = legacy free-text entry. Deleting a participant asks for confirmation and turns the expenses they paid into `TREASURY` payments. `treasurer_user_ids` (several members, `pending` excluded from the picker) are appointed by admin only (총무 지정) — `updateLedger` sends them only when the admin passes `treasurerUserIds`. The settlement treasurer `data.treasurerId` (◉ 정산, receives transfers) must be one of them (`validateLedger(data, treasurerUserIds)`). Treasurers are always participants: appointing adds missing ones as participants and, if the settlement treasurer is no longer a treasurer, moves ◉ to the first appointed one; treasurer rows have no delete button until unassigned. The sidebar shows 모임 회계 to members who are treasurer of a live ledger (`MeetupRepository.hasTreasurerLedger`).
    - The treasurer picker names existing treasurers it can't list (deactivated / `pending`) and says they will be dropped. Its count covers only members who will actually be appointed.
    - Changing ◉ (by hand, or because appointing moves it) asks for confirmation when hub-mode 완료 marks exist. Those marks were computed against the old ◉, and the math is not adjusted.
  - **Public page**: every save also writes `public_snapshot` (memo- and userId-free, built by `buildPublicSnapshot`; carries per-person `shares` / `paidDirect` / `absentEvents`, per-expense `sharerCount` and hub-mode `completedTransfers` — all optional so older snapshots still render); anon reads only that via the `get_meetup_settlement_by_slug` RPC when `share_enabled`. The ledger page also builds a KakaoTalk / Discord settlement text (`buildShareText`; the bank account typed there is not saved).
  - **Writes**: `updated_at` optimistic lock (0 rows → re-fetch → `CONFLICT` if the row is still readable, else `NOT_FOUND` — so a user who can read but not update, e.g. an editor, also gets `CONFLICT`); share toggle and slug regeneration return the new `updated_at`. Delete / restore have no lock, and restore keeps `share_enabled`, so an old public link works again immediately. The page's unsaved-change check compares `JSON.stringify` of `data` and the treasurer ids, so objects the page builds must keep the same key order as `normalizeLedgerData`. Slugs reuse `generate_short_slug()` from the secret_notes migration.
- The same **plugin/registry pattern** is reused by event calculators under `service/calculator/events/archetypes/` — register `{label, Form}` in `archetypes/index.ts` keyed by `EventArchetypeId` (`'point-accumulation' | 'material-exchange' | 'card-matching'`).

### Repositories

| Repository | Backend | Purpose |
|------------|---------|---------|
| `authRepository` | Supabase (SDK + REST) | Auth, user profiles (sign-up inserts the `profiles` row), nickname / password change, role management, user deactivate / reactivate (soft delete) |
| `guideRepository` | Supabase (SDK + REST) | Guide CRUD incl. internal notices (`is_internal`), thumbnails via `ImageRepository`, soft delete / restore, audit logs. Reads use the SDK; all writes go through `lib/supabaseRest.ts` |
| `imageRepository` | Supabase Storage | `guide-images` upload (JPG/PNG/GIF/WebP, ≤5MB → `VALIDATION` AppError; random file name) / delete by public URL (failures ignored). Used by guide thumbnails and, through the `onImageUpload` prop, by every `RichTextEditor` (guide form, `free` / `rules` note editors — paste, drop or file pick) |
| `categoryRepository` | Supabase | Guide categories. `createCategoryRepository(table)` builds the repository for `categories` or `internal_categories` (same columns, different RLS); `CategoryRepository` is the `categories` one |
| `internalCategoryRepository` | Supabase | Internal notice categories — `createCategoryRepository('internal_categories')` |
| `secretNoteRepository` | Supabase (SDK + RPC) | Editor+ notes with public slug-based URL (`/n/:slug`), serialized through the note-type plugin, custom slug / slug regeneration, soft delete / restore. `updateNote(id, formData, loadedUpdatedAt)` is optimistically locked. Anon 열람은 `get_secret_note_by_slug` RPC 만 노출 |
| `meetupRepository` | Supabase (SDK + RPC) | Meetup ledgers (admin write, editor read, per-ledger treasurer write) (`meetup_ledgers`) with optimistic locking, share toggle / slug regeneration (return new `updated_at`), soft delete / restore, `hasTreasurerLedger` (sidebar). Public settlement via `get_meetup_settlement_by_slug` RPC (`/m/:slug`) |
| `plannerRepository` | Supabase | Cloud cultivation planner: `planner_students` (1:N, `unique (user_id, student_id)` → duplicate add throws '이미 플래너에 추가된 학생입니다.') + `planner_inventory` (1:1 jsonb `items`). RLS `user_id = auth.uid()` |
| `localPlannerRepository` | kvstore (localStorage / Tauri store) | Anonymous fallback for the cultivation planner. Same interface as `plannerRepository`, paired via `plannerRepoFactory`. Reads normalize students (`normalizeTargets`, entries without `id` / `studentId` dropped). If the stored JSON is corrupt (`KVCorruptError` from `kvstore`), the raw string is moved to `planner.local.v1.corrupt.<ISO time>`, the main key is cleared, and `LocalDataNoticeBanner` tells the user. Any other read error throws, so a write can't overwrite data it failed to read |
| `schaledbStudentRepository` | SchaleDB (remote JSON, cached) | Student list / detail and reroll data (the planner and bond calculator read raw SchaleDB through `fetchSchaleDB` instead). Translates SchaleDB shape → project types. Skills follow game terms: SchaleDB `Normal` (basic attack) is dropped, `Public` = 기본 (type `Normal`), `Passive` = 강화, `ExtraPassive` = 서브, and `GearPublic` / `WeaponPassive` are the enhanced versions (`enhanced: true`, label "+"). Skill description tags: `<b|d|c|s:Name>` → SchaleDB `localization` `BuffName` (`Buff_` / `Debuff_` / `CC_` / `Special_` + Name; falls back to the hand-written table), `<kb:n>` → "일정 거리", colour `<b class=…>` tags stripped, `<?n>` → that parameter's max-level value. The detail page loads `localization` too (a failure is tolerated) |
| `studentRepository` | (facade) | 14-line wrapper that delegates to `SchaleDBStudentRepository` |
| `eventRepository` | Static JSON via `import.meta.glob` | Loads all `src/data/events/*.json` eagerly; filters by start/end date |
| `craftingRepository` | Static JSON | Crafting data from `crafting/*.json` |

### Styling

100% Tailwind CSS utility classes. Class strings that repeat across pages live in `components/ui/styles.ts`: header buttons, list-row buttons, field label, text input. They are copied verbatim from existing pages, so switching to them doesn't change the look. Existing pages switch over only when they are touched for other work, not in one sweep (PLAN_refactoring_2026-12 R5). Use `LoadingState` / `EmptyState` (`components/ui/PageStatus`) for "데이터를 불러오는 중..." and empty lists, and `components/ui/Modal` for new dialogs. Integer inputs use `components/form/NumberInput` (`type="text"` + `inputMode="numeric"`, non-digits stripped, select-all on focus; keeps a draft string while typing — in-range values commit immediately, values above `max` snap to `max`, empty / below-`min` drafts are fixed on blur to `emptyValue` (default `min`); `zeroAsEmpty` shows 0 as blank; `onCommit` fires once with the final value on blur or Enter) — don't add raw `type="number"` inputs. Dark mode supported (`dark:` variants). Mobile-first responsive design. Tiptap editor has dedicated styles in `styles/editor.css`.

### Type system

- `types/auth.ts` — UserRole, AuthUser, UserProfile
- `types/student.ts` — Student, StudentDetail, StudentStats, StudentSkill, etc.
- `types/schaledb.ts` — Raw SchaleDB shapes (`SchaleDBStudent`, `SchaleDBEquipment`, `SchaleDBItem`, `SchaleDBSkill`, `SchaleDBConfig`, `*Map` records, …). Used by `schaledbStudentRepository` and also directly by the planner (pure calculators, `inventoryCatalog`, `materialInfo`, components) and the bond calculator, which work on raw SchaleDB data
- `types/guide.ts` — Category, Guide (incl. `deletedAt` — `getGuideById` also returns soft-deleted rows), GuideLog, `GuideLogAction` (`create` / `update` / `delete` / `restore`), GuideFormData
- `types/secretNote.ts` — SecretNote, SecretNoteFormData, NoteType, RulesData, RuleSection, RuleItem, RuleBanner, RuleColor, RuleIcon
- `types/meetup.ts` — MeetupLedger (`status: 'open' | 'closed'`), MeetupLedgerData (participants with `prepaid` / `settledAmount`, expenses with `absent`, `transferMode: 'hub' | 'min'`), MeetupPublicSnapshot (+ `LegacyMeetupSummary`), MeetupPublicSettlement (RPC result), `TREASURY` sentinel
- `types/event.ts` — EventArchetypeId, EventConfig (discriminated union: PointEventConfig / ExchangeEventConfig / CardMatchingConfig)
- `types/planner.ts` — PlannerStudent + PlannerTargets (level/gear/weapon/weaponStar/equipment/skills/potentials/bond), BondRange, InventoryMap, RequiredMaterials, DeficitReport
- `types/reroll.ts` — RerollCategory, RerollStudent, RerollRegion (`'kr' | 'jp'`), `REROLL_REGIONS`, `normalizeRerollRegion()`
- `types/crafting.ts` — CraftingNode, CraftingItem
- Per-module imports (e.g. `from '@/types/planner'`) — no barrel
- Custom `AppError` class with error codes in `utils/AppError.ts` (`API_ERROR` / `NOT_FOUND` / `VALIDATION` / `UNAUTHORIZED` / `CONFLICT` / `UNKNOWN`). **Repositories throw only `AppError`** with a Korean message; the original Supabase / REST error is kept in `cause` for logging. Exception: `LocalPlannerRepository` lets kvstore write errors (quota, Tauri IPC) through unwrapped (read errors are wrapped; corrupt data is quarantined — see Repositories)

### Environment variables

```
VITE_SUPABASE_URL=       # Supabase project URL
VITE_SUPABASE_ANON_KEY=  # Supabase anon/public key
```

## Desktop app (Tauri)

`my-site/src-tauri/` is a Tauri 2 wrapper around the same SPA.

- **Entry**: `src/lib.rs` registers `tauri_plugin_store`, `tauri_plugin_dialog`, `tauri_plugin_process` and the `ocr_import` command. In `setup` it registers `tauri_plugin_updater` on desktop only (gated by `#[cfg(desktop)]` so mobile builds compile) and `tauri_plugin_log` in debug builds. The dialog plugin is registered and allowed in `capabilities/default.json`, but the frontend doesn't import it (backup export is a browser Blob download).
- **Release**: pushing a `v*` tag runs `.github/workflows/release.yml` — `tauri-action` builds macOS (aarch64 + x64), Windows and Linux, signs updater artifacts with the `TAURI_SIGNING_PRIVATE_KEY` secret and publishes a non-draft GitHub Release with `latest.json` (`includeUpdaterJson`). The app version lives in `tauri.conf.json` → `version` (currently 0.1.2, same as `package.json`). ⚠ The workflow passes no `VITE_SUPABASE_*` values and `.env` is gitignored, while `lib/supabase.ts` throws at import when they are missing — so a CI-built desktop app cannot start unless those values are added to the build env (not checked against the published binaries).
- **Auto-update**: `lib/updater.ts` calls `check()` from `@tauri-apps/plugin-updater`; if an update exists, the header shows `UpdateBadge` and the user confirms before `downloadAndInstall()` + `relaunch()`. Update endpoint and minisign pubkey are pinned in `tauri.conf.json` → `plugins.updater` (GitHub Releases `latest.json`).
- **Storage parity**: `kvstore.ts` exposes one interface for KV reads/writes; the web build uses `localStorage`, the Tauri build uses `@tauri-apps/plugin-store` (single `app.json` on disk). `LocalPlannerRepository` is environment-agnostic because it goes through `kvstore`.
- **OCR inventory import** (on hold since 2026-06-15, see `PROGRESS_ocr_visual_matching.md`): InventoryPage shows the import button only when `isTauri()`. `OcrImportDialog` runs a **browser-side** pipeline (`lib/ocr/pipeline.ts`, lazy-loaded via `runOcrPipeline()`): `detectCells` (built on `gridDetection`) → `extractIcon` → `matchAgainstIndex` (color-histogram narrow to 500 candidates → DINOv2-small embedding cosine top-5 via `@huggingface/transformers`, optional adapter 384→128; pHash / HOG scores are computed for debugging only — they were dropped as filters) → `extractCount` (`tesseract.js`, worker reused). The matching index is fetched from `public/ocr/` (`items.json` + `icons` / `hist` / `phash` / `hog` / `embed` `.bin`, plus `adapter.bin` when enabled; gitignored — **not present in deployed builds**). `npm run build:ocr-index` writes no adapter, and its `embed.bin` is malformed (384-dim vectors copied at the 128-float `EMBEDDING_DIM` stride), so a freshly rebuilt index can't match until that is fixed; the adapter comes from the Python chain in `tools/ocr/`. At run time the pipeline downloads tesseract.js's worker / core / traineddata from cdn.jsdelivr.net and the DINOv2-small model (~86 MB) from huggingface.co (+ onnxruntime wasm from jsdelivr). The Tauri CSP (`script-src 'self'`, no `blob:` / `worker-src`, `connect-src` without those hosts) blocks all of that, yet the import button is shown only in Tauri. A failed index or model load stays cached until reload. `LabelPage` (`/dev/label`) is the labeling/diagnostic tool for this pipeline. `lib/ocrMatching.ts` (text → item name matching) is effectively unused: the browser pipeline never produces item-name text (`name: ''`), and manual search is a plain substring filter.
- **Legacy Python OCR**: the Rust `ocr_import` command (`src-tauri/src/ocr.rs`, spawns `tools/ocr/extract_inventory.py` with PaddleOCR; looks for a venv at `tools/ocr/venv/{bin,Scripts}/python` relative to the parent of the process cwd — only the dev layout finds it — else `python3`) is still registered in `lib.rs` and bundled via `tauri.conf.json` → `bundle.resources`, but the frontend no longer invokes it.
- **CSP** allows Supabase, SchaleDB, YouTube embeds — defined in `tauri.conf.json` → `app.security.csp`.

## Cultivation planner notes

- The deficit report (`utils/cultivationCalculator/`, pure functions split by domain: `_shared` → `gearWeapon` / `skills` / `potentials` / `bondGifts` (+ `@/game/level`, `@/game/bond`) → `aggregate`, re-exported via `index.ts`) is the single source of "what materials are needed". It uses synthetic keys `credit` / `student_exp` / `weapon_exp` for resources that have no SchaleDB item id; the UI distinguishes those from numeric item ids when rendering (`materialInfo.getMaterialInfo`). Cost tables are under `game/tables/` (JSON in `data/planner/`). The barrel exports `aggregateAllWithBond` / `aggregatePerStudent` / `aggregateAll` / `computeDeficit` (+ types); domain functions are imported by sub-path when needed.
- **Inventory keys**: `credit`; prefixed `report:<id>` / `wpart:<id>` / `estone:<id>` for student reports, weapon parts and equipment stones (keys come from `data/planner/exp_conversion.json` — their raw ids collide between items and equipment); bare numeric ids for everything else, with items and equipment sharing that namespace. `materialInfo.getMaterialInfo` resolves a key in the order synthetic → prefixed → items → equipment.
- **EXP items vs synthetic keys**: before the deficit is computed, `syntheticExp.enrichInventoryWithSyntheticTotals(inventory)` (EXP values from `game/expItems.ts`) converts them into `student_exp` / `weapon_exp` totals (`computeDeficit(required, enrichInventoryWithSyntheticTotals(inventory))` in `usePlannerDeficit`). `DeficitPanel` and `ReportCalcPage` turn an EXP amount back into report counts with `breakdownStudentExp`. Weapon parts count at 1.0× (the 1.5× matching-series bonus is only a label), so the weapon EXP deficit is overstated; equipment *level-up* (강화석) isn't calculated at all, only tier-up crafting.
- **Ranges**: cost tables are delta arrays (index i = step i−1 → i; indices 0 and 1 are placeholders); calculators clamp into the table range and a target below current costs 0. Per-star weapon level limits are enforced only in the UI (`StudentCard`), not in the calculator. Normal skill 9 → 10 is hard-coded as 비의서 (9999) ×1 + credits. Equipment tier-up expands each tier's `Recipe` (blueprints + `RecipeCost`) from current+1 to target.
- **Saving is manual**: `StudentCard` and `InventoryPage` keep a draft and compare it with `savedRef`; the 저장 button writes. Unsaved edits trigger `useUnsavedChangesGuard`: the browser warns on reload / tab close, and in-app navigation asks to confirm (since 2026-12-07 — before that, in-app navigation dropped them silently). Removing the student from the detail page navigates with `DISCARD_UNSAVED_STATE`, so it doesn't ask twice.
- **Page data**: the three planner pages load through `service/planner/hooks/usePlannerData`. It picks the repo, reloads on `notifyPlannerReplaced`, and loads game data / favor tags / students / inventory. It returns `failed`, and each page shows its own message. The inventory page passes `withFavorTags: false` and `studentsOptional: true`, and uses `onLoaded` to fix `savedRef` and the eleph rows at load time. `usePlannerDeficit` runs aggregate → deficit. New students and reset students get `plannerTargets.defaultTargets()`, a fresh object each time.
- `inventoryCatalog.ts` builds the grouped inventory page from SchaleDB items: credit, student reports, weapon parts (4 series × 4 grades), equipment stones (holdings only, not converted), skill books (BookItem + 비의서), skill CDs (BD, school × grade), WB (2000~2002), equipment blueprints, all `Favor` gifts (gear + bond) + the gift selection box, artifacts, and a defensive "other gear material" group. The **eleph group** (key `String(student.Id)`, the SchaleDB `SecretStone` item with the student's id — the key weapon-star costs use) lists only the planner's students plus elephs that already had holdings when the page loaded (`elephIdsWithHoldings`); it is fixed at load so typing 0 doesn't remove a row. Two students have no eleph item in SchaleDB (호시노(무장), 슈에링(수영복), checked 2026-12-07), so their eleph demand can't be entered. `CatalogGroup.hint` / `defaultOpen` are never rendered.
- Planner state has dual storage; tests/dev should be aware that an anon session's data lives in localStorage (web) or Tauri store file (desktop) and is **not** synced automatically when the user logs in — they must trigger `SyncDialog` (push or pull).
- Backup/restore via `plannerBackup.ts` + `BackupButtons` produces a JSON file download (`planner-backup-<date>.json`) usable across web ↔ desktop; import overwrites everything (`replaceStudents` + `updateInventory`). `parseBackup` requires `version === BACKUP_VERSION` (1), a `students` array with unique numeric `studentId` and an object `targets`, and drops non-numeric inventory values. **`targets` from outside goes through `utils/plannerTargets.ts` `normalizeTargets`** (backup import, cloud rows — whose DB default is `'{}'` — and local reads). It leaves valid values untouched and keeps unknown fields. A missing or broken `level` becomes 1 → 1, a broken optional range is dropped (the UI then shows its default), and missing skill / potential tracks are filled. Adding optional fields to `PlannerTargets` stays backward-compatible (no version bump), but give a new field a case in `normalizeTargets` if a malformed value could crash the calculators.
- **Bond rank**: `PlannerTargets.bond` (1~100) + `aggregateAllWithBond()` produces combined `required` + `breakdown: { gear, bond }` per item (`gear` actually means **all non-bond demand** — level, weapon, skills, equipment … — and the UI tooltip labels it 육성) + per-student `bondPlans` (recommended gift counts, shortfall EXP). Gift matching (`game/bond.ts` `favorMultiplier`, shared with the bond calculator) follows SchaleDB `common.js`: `ExpValue × (min(matchCount, 3) + 1)` where `matchCount = |item.Tags ∩ (student.FavorItemTags ∪ FavorItemUniqueTags ∪ config.CommonFavorItemTags)|`. Recommendation (`calculateBondGifts`): Phase A spends owned gifts in efficiency order (multiplier first, then EXP per item, then smaller holding — so a ×4 SR beats a ×3 SSR), Phase B fills the rest with the single most efficient gift. Each student's plan sees the whole inventory, not what other students or gear already use, so combined demand can exceed holdings. Bond EXP curve (1~100 cumulative, KR server) is hard-copied to `data/planner/bond_exp.json` because SchaleDB doesn't host it (and its config lists `BondMaxLevel` 50 for every region); source documented in `game/tables/bondExp.ts`. **Costume students (FavorAlts) each have independent bond ranks** — `FavorAlts` exists only in the SchaleDB type; nothing links them.
- **Gift data (planner vs bond calculator)** (SchaleDB data checked 2026-12-03): 52 `Favor` gifts; event-limited ones (5996~5999, bouquets / photo card) have `Craftable` / `Shop` / `StageDrop` all false in the Global region (`game/bond.ts` `isLimitedGift`). The gift selection box (100008, `ConsumeType: 'Choice'`, contents = 35 SR gifts 5000~5034) is detected by `getFavorChoiceBoxes()` and listed in the inventory catalog, but **only the bond calculator counts it** (`choiceBoxValue` — box = student's best gift inside). The planner's bond recommendation still ignores the box, doesn't take in-rank progress EXP, and can pick limited bouquets — see `PLAN_bond_calculator.md` §7. The rules needed to fix that (`requiredBondExp`, `isLimitedGift`, `choiceBoxValue`, `suggestShortfall`) are already in `game/bond.ts`, so the planner can use them without importing the calculator.

## Database (Supabase)

- `supabase/migrations/` holds `{date}_{name}_{up,down}.sql` pairs only for the newer features: `secret_notes` (+ `rules` note type, + `editor` access), the cultivation planner (`planner_students` / `planner_inventory`) and `meetup_ledgers` (+ `editor_read` / `period` / `treasurer` follow-ups). Shared SQL helpers defined there: `generate_short_slug()`, `touch_updated_at()`.
- The older tables (`profiles`, `guides`, `categories`, `internal_categories`, `guide_logs`) and the `guide-images` Storage bucket predate the migrations folder, so their **schema is not** in the repo — check the live project before assuming it. The client needs `profiles` (id, nickname, role) to be readable by anon users (guide author names) and by members (meetup participant picker).
- **RLS (2026-12-07)**: the live policies were found to check only "logged in" despite their editor / admin names. Any account could make itself admin through `profiles`, write or hard-delete any guide, and anon could read internal / deleted guides (AUDIT §6 "RLS 점검 결과").
  - `20261207_rls_hardening_{up,down}.sql` rewrites every policy on those tables plus `secret_notes`, `meetup_ledgers` and `guide-images`. It routes role checks through `app_is_admin()` / `app_is_editor()` / `app_is_member()` (SECURITY DEFINER; deactivated accounts never count).
  - It adds the `profiles_guard` trigger: only admins change `role` / `deleted_at`, and a self-inserted profile is forced to `pending`. The trigger skips non-API roles, so the SQL Editor and dashboard are unaffected.
  - Guides: public guides are readable by anyone; internal / deleted guides and all writes need editor+, `author_id` / `editor_id` must be the caller, and there is no DELETE policy (soft delete only).
  - **Applied to the live project 2026-12-07** (by hand in the SQL Editor). Migrations here are applied manually, so later ones need the same step. New tables should use the helpers too.
  - `20261207_secret_notes_editor_{up,down}.sql` (needs `rls_hardening` first) keeps `secret_notes_admin_all` and adds editor+ SELECT / INSERT (`author_id` = caller) / UPDATE policies through `app_is_editor()`. **Applied to the live project 2026-12-07** (checked by simulating roles in the SQL Editor: an editor sees every note incl. deleted ones, a `user` sees none). Without it, the editor-facing note pages show an empty list and failing saves.
- **Rollback order**: run the newest downs first (`20261207_secret_notes_editor`, `20261207_rls_hardening`, then meetup treasurer → period → editor_read → base, then planner, then secret_notes). Shared helpers are never dropped by a down script. `generate_short_slug()` (used by both the secret_notes and meetup slug triggers) and `touch_updated_at()` stay, and the secret_notes down script prints the manual `drop` for when everything is rolled back. plpgsql dependencies aren't tracked, so dropping a helper still in use would "succeed" and break later inserts.

## Gotchas

- **`NumberInput` calls `onChange` for every in-range prefix as you type** (select-all, then "90" sends 9, then 90). A handler that adjusts *another* field must do it in `onCommit`, not `onChange` — the planner target inputs and the bond calculator's current rank do this (`onChange` sets only their own value). While typing, the pair can be briefly out of order (current > target); the calculators treat that as 0 cost, and `BondCalcPage` computes with clamped values.
- **Dates**: don't use `new Date().toISOString().slice(0, 10)` for "today". It is the UTC date, which in KST is still yesterday until 09:00. `new Date('YYYY-MM-DD')` is UTC midnight. Calendar-date logic goes through `utils/date.ts`: dates are `YYYY-MM-DD` strings, "today" is KST, and arithmetic is in whole days.
- **Sanitizing stored HTML**: use `utils/sanitizeHtml.ts`, not `DOMPurify.sanitize` directly. The default config strips `<iframe>` and `target`, which hides editor YouTube embeds and makes links open in the same tab. The util runs a private DOMPurify instance that keeps an iframe only when its `src` is a `youtube.com` / `youtube-nocookie.com` `/embed/` URL (any other iframe is removed). It also forces `target="_blank"` + `rel="noopener noreferrer"` on links that carry a `target`, and removes `target` from any other element.
- **RLS-blocked writes look successful**: `restUpdate` uses `return=minimal`, and SDK `.update()` / `.delete()` calls don't check affected rows. Exceptions that do: meetup `lockedUpdate`, planner `updateStudent`, guide `updateGuide` (`restUpdateCount`), secret note `updateNote` / `deleteNote` / `restoreNote`.
- **Router errors**: all pages sit under a pathless child route of `MainLayout` with `errorElement: <RouteErrorPage />`. Page render errors (and failed lazy chunks) therefore show inside the layout, and `path: '*'` shows `NotFoundPage`. A new route goes inside that child's `children`. The root route's own `errorElement` (standalone) only covers `MainLayout` itself breaking.
- **Unsaved-change guard**: `hooks/useUnsavedChangesGuard(isDirty)` handles both `beforeunload` and the in-app `useBlocker` confirm (only when the pathname changes). React Router supports **one blocker at a time**, so use it once per screen. It is used by `MeetupLedgerPage`, `InventoryPage` and `StudentCard` (one card per detail page). A navigation that already got the user's OK to throw edits away passes `state: DISCARD_UNSAVED_STATE`.
- **Lazy pages**: heavy pages (crafting calculator, guide form, secret note pages, admin pages, meetup pages) are `React.lazy` in `router/index.tsx`; the pathless child route's element is the single `<Suspense><Outlet /></Suspense>`, so a lazy page needs no Suspense of its own. Navigation runs in `startTransition`, so the previous page stays on screen until the chunk arrives and the fallback shows only on a direct load. After a new deploy the old hashed chunks are gone and `vercel.json` rewrites the request to `index.html`, so an old tab's dynamic import fails: `utils/chunkReload.ts` reloads once (`RouteErrorPage` for chunk errors, `vite:preloadError` in `main.tsx`), guarded by a 10 s `sessionStorage` stamp and skipped offline; otherwise `RouteErrorPage` says a new version was deployed. Don't add `import * as X` of an icon / component library: `RuleIcon` used to look icons up that way and put all of lucide (~800 KB) in the main bundle (`rules/icons.ts` now imports the 70 picker icons by name).
- **ids**: use `utils/id.ts` `newId()`, not `crypto.randomUUID()` (missing over a LAN-IP dev server).

## Known leftovers (checked against the code 2026-12-03, updated 2026-12-07)

- `data/personal_weapon.json` — not imported anywhere
- Rust `ocr_import` + bundled Python resources — never invoked by the frontend
- `public/ocr/` index is gitignored, so OCR import fails to load its index in deployed builds
- Public share links are built from `window.location.origin` (`MeetupLedgerPage`, `SecretNoteManagePage`), which is the app-internal origin inside Tauri — deferred until the desktop app is actually served (`PLAN_meetup_ledger.md` §9)
- Planner bond recommendation limits (ignores in-rank progress EXP, may pick limited bouquets, ignores the gift selection box) — see Cultivation planner notes
- Root `STATUS_cultivation_planner.md` (2026-04-29) / `NEXT_STEPS_cultivation_planner.md` (2026-05-01) are outdated: items they list as pending — weapon star (엘레프), skills, potentials, student card drag ordering — are implemented
- Unused OCR code kept while OCR is on hold: `disposeTesseract`, `buildGridForPeriod` and `HARMONIC_CHECK_MIN_RATIO` (the last two are `export`ed only so `noUnusedLocals` passes); the OCR index's `icons.bin` (~11 MB) is downloaded but never read. (Other dead exports and `GuideCard.tsx` were removed 2026-12-07.)
- Unused fields kept on purpose: `CatalogGroup.hint` / `defaultOpen` (never rendered), `MeetupLedgerData.version` / `MeetupPublicSnapshot.version` (written for future migrations)
- Stale comment: `OcrImportDialog` still mentions OpenCV and ~25 MB downloads (OCR on hold)

## UI Language

All UI text is hardcoded in Korean (한국어). HTML lang is `ko`.
