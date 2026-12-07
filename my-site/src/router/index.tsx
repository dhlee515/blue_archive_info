import { lazy, Suspense } from 'react';
import { createBrowserRouter, Outlet } from 'react-router';
import MainLayout from '@/components/layouts/MainLayout';
import HomePage from '@/service/home/pages/HomePage';
import StudentListPage from '@/service/student/pages/StudentListPage';
import StudentDetailPage from '@/service/student/pages/StudentDetailPage';
import EligmaCalcPage from '@/service/calculator/pages/EligmaCalcPage';
import EventCalcHubPage from '@/service/calculator/pages/EventCalcHubPage';
import EventCalcDetailPage from '@/service/calculator/pages/EventCalcDetailPage';
import ReportCalcPage from '@/service/calculator/pages/ReportCalcPage';
import BondCalcPage from '@/service/calculator/pages/BondCalcPage';
import GuideListPage from '@/service/guide/pages/GuideListPage';
import GuideDetailPage from '@/service/guide/pages/GuideDetailPage';
import LoginPage from '@/service/auth/pages/LoginPage';
import SignUpPage from '@/service/auth/pages/SignUpPage';
import MyPage from '@/service/auth/pages/MyPage';
import RerollPage from '@/service/reroll/pages/RerollPage';
import CultivationPlannerPage from '@/service/planner/pages/CultivationPlannerPage';
import PlannerStudentDetailPage from '@/service/planner/pages/PlannerStudentDetailPage';
import InventoryPage from '@/service/planner/pages/InventoryPage';
import AdminRoute, { EditorRoute, AuthRoute } from '@/components/guards/AdminRoute';
import RouteErrorPage from '@/components/errors/RouteErrorPage';
import NotFoundPage from '@/components/errors/NotFoundPage';

// ── 지연 로딩 페이지 (PLAN_refactoring_2026-12 1-2, R1 = 무거운 페이지만) ──
// 메인 번들에서 빼는 것: 제조 계산기 데이터(약 760KB), Tiptap 편집기(가이드 작성 · 비밀 노트), 관리자 · 모임 화면.
// 이동할 때는 라우터가 startTransition 으로 바꾸므로 새 페이지가 준비될 때까지 이전 화면이 유지되고,
// 아래 Suspense fallback 은 주소로 바로 들어왔을 때만 보인다. 청크를 못 받으면 RouteErrorPage (배포 직후 옛 탭 → 자동 새로고침).
const CraftingCalcPage = lazy(() => import('@/service/calculator/pages/CraftingCalcPage'));
const GuideFormPage = lazy(() => import('@/service/guide/pages/GuideFormPage'));
const SecretNoteViewPage = lazy(() => import('@/service/secretNote/pages/SecretNoteViewPage'));
const SecretNoteManagePage = lazy(() => import('@/service/secretNote/pages/SecretNoteManagePage'));
const SecretNoteFormPage = lazy(() => import('@/service/secretNote/pages/SecretNoteFormPage'));
const DeletedNotesPage = lazy(() => import('@/service/secretNote/pages/DeletedNotesPage'));
const UserManagePage = lazy(() => import('@/service/admin/pages/UserManagePage'));
const CategoryManagePage = lazy(() => import('@/service/guide/pages/CategoryManagePage'));
const GuideLogPage = lazy(() => import('@/service/guide/pages/GuideLogPage'));
const DeletedGuidesPage = lazy(() => import('@/service/guide/pages/DeletedGuidesPage'));
const InternalNoticePage = lazy(() => import('@/service/guide/pages/InternalNoticePage'));
const InternalCategoryManagePage = lazy(() => import('@/service/guide/pages/InternalCategoryManagePage'));
const MeetupManagePage = lazy(() => import('@/service/meetup/pages/MeetupManagePage'));
const MeetupLedgerPage = lazy(() => import('@/service/meetup/pages/MeetupLedgerPage'));
const MeetupSettlementViewPage = lazy(() => import('@/service/meetup/pages/MeetupSettlementViewPage'));

// OCR 라벨링 · 진단 도구 — 개발 서버에서만 (저장이 vite.config.ts 의 dev 전용 미들웨어). 운영 빌드에서는
// import.meta.env.DEV 가 false 로 바뀌어 라우트와 코드가 통째로 빠지고 /dev/label 은 NotFoundPage 가 된다.
const LabelPage = import.meta.env.DEV ? lazy(() => import('@/service/label/pages/LabelPage')) : null;

const pageFallback =<div className="text-center py-12 text-gray-400 dark:text-slate-400">불러오는 중...</div>;

export const router = createBrowserRouter([
  {
    path: '/',
    element: <MainLayout />,
    // MainLayout 자체가 깨졌을 때 (레이아웃 없이 그림)
    errorElement: <RouteErrorPage standalone />,
    children: [
      {
        // 경로 없는 감싸기 라우트 — 페이지에서 난 오류를 여기서 받아 MainLayout(헤더 · 사이드바) 안에 보여 준다.
        // 지연 로딩 페이지의 Suspense 도 여기 하나 (페이지마다 감쌀 필요 없음)
        element: <Suspense fallback={pageFallback}><Outlet /></Suspense>,
        errorElement: <RouteErrorPage />,
        children: [
          {
            index: true,
            element: <HomePage />,
          },
          {
            path: 'students',
            element: <StudentListPage />,
          },
          {
            path: 'students/:id',
            element: <StudentDetailPage />,
          },
          {
            path: 'guide',
            element: <GuideListPage />,
          },
          {
            path: 'guide/new',
            element: <EditorRoute><GuideFormPage /></EditorRoute>,
          },
          {
            path: 'guide/:id',
            element: <GuideDetailPage />,
          },
          {
            path: 'guide/:id/edit',
            element: <EditorRoute><GuideFormPage /></EditorRoute>,
          },
          {
            path: 'reroll',
            element: <RerollPage />,
          },
          {
            path: 'n/:slug',
            element: <SecretNoteViewPage />,
          },
          {
            path: 'm/:slug',
            element: <MeetupSettlementViewPage />,
          },
          {
            path: 'calculator/eligma',
            element: <EligmaCalcPage />,
          },
          {
            path: 'calculator/crafting',
            element: <CraftingCalcPage />,
          },
          {
            path: 'calculator/event',
            element: <EventCalcHubPage />,
          },
          {
            path: 'calculator/event/:eventId',
            element: <EventCalcDetailPage />,
          },
          {
            path: 'calculator/report',
            element: <ReportCalcPage />,
          },
          {
            path: 'calculator/bond',
            element: <BondCalcPage />,
          },
          {
            path: 'planner/cultivation',
            element: <CultivationPlannerPage />,
          },
          {
            path: 'planner/cultivation/:plannerStudentId',
            element: <PlannerStudentDetailPage />,
          },
          {
            path: 'planner/inventory',
            element: <InventoryPage />,
          },
          ...(LabelPage ? [{ path: 'dev/label', element: <LabelPage /> }] : []),
          {
            path: 'login',
            element: <LoginPage />,
          },
          {
            path: 'signup',
            element: <SignUpPage />,
          },
          {
            path: 'mypage',
            element: <MyPage />,
          },
          {
            path: 'admin/users',
            element: <AdminRoute><UserManagePage /></AdminRoute>,
          },
          {
            path: 'admin/categories',
            element: <AdminRoute><CategoryManagePage /></AdminRoute>,
          },
          {
            path: 'admin/guide-logs/:id',
            element: <AdminRoute><GuideLogPage /></AdminRoute>,
          },
          {
            path: 'admin/deleted-guides',
            element: <AdminRoute><DeletedGuidesPage /></AdminRoute>,
          },
          {
            path: 'admin/notices',
            element: <EditorRoute><InternalNoticePage /></EditorRoute>,
          },
          {
            path: 'admin/internal-categories',
            element: <AdminRoute><InternalCategoryManagePage /></AdminRoute>,
          },
          // 비밀 노트 관리 — 부관리자 이상 (DB: 20261207_secret_notes_editor)
          {
            path: 'admin/notes',
            element: <EditorRoute><SecretNoteManagePage /></EditorRoute>,
          },
          {
            path: 'admin/notes/new',
            element: <EditorRoute><SecretNoteFormPage /></EditorRoute>,
          },
          {
            path: 'admin/notes/:id/edit',
            element: <EditorRoute><SecretNoteFormPage /></EditorRoute>,
          },
          {
            path: 'admin/deleted-notes',
            element: <EditorRoute><DeletedNotesPage /></EditorRoute>,
          },
          {
            path: 'admin/meetups',
            element: <AuthRoute><MeetupManagePage /></AuthRoute>,
          },
          {
            path: 'admin/meetups/:id',
            element: <AuthRoute><MeetupLedgerPage /></AuthRoute>,
          },
          {
            // 없는 주소
            path: '*',
            element: <NotFoundPage />,
          },
        ],
      },
    ],
  },
]);
