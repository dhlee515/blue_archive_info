import { lazy, Suspense } from 'react';
import { createBrowserRouter } from 'react-router';
import MainLayout from '@/components/layouts/MainLayout';
import HomePage from '@/service/home/pages/HomePage';
import StudentListPage from '@/service/student/pages/StudentListPage';
import StudentDetailPage from '@/service/student/pages/StudentDetailPage';
import EligmaCalcPage from '@/service/calculator/pages/EligmaCalcPage';
import CraftingCalcPage from '@/service/calculator/pages/CraftingCalcPage';
import EventCalcHubPage from '@/service/calculator/pages/EventCalcHubPage';
import EventCalcDetailPage from '@/service/calculator/pages/EventCalcDetailPage';
import ReportCalcPage from '@/service/calculator/pages/ReportCalcPage';
import BondCalcPage from '@/service/calculator/pages/BondCalcPage';
import GuideListPage from '@/service/guide/pages/GuideListPage';
import GuideDetailPage from '@/service/guide/pages/GuideDetailPage';
import LoginPage from '@/service/auth/pages/LoginPage';
import SignUpPage from '@/service/auth/pages/SignUpPage';
import MyPage from '@/service/auth/pages/MyPage';
import UserManagePage from '@/service/admin/pages/UserManagePage';
import CategoryManagePage from '@/service/admin/pages/CategoryManagePage';
import GuideLogPage from '@/service/admin/pages/GuideLogPage';
import DeletedGuidesPage from '@/service/admin/pages/DeletedGuidesPage';
import InternalNoticePage from '@/service/admin/pages/InternalNoticePage';
import InternalCategoryManagePage from '@/service/admin/pages/InternalCategoryManagePage';
import RerollPage from '@/service/reroll/pages/RerollPage';
import SecretNoteViewPage from '@/service/secretNote/pages/SecretNoteViewPage';
import SecretNoteManagePage from '@/service/admin/pages/SecretNoteManagePage';
import SecretNoteFormPage from '@/service/admin/pages/SecretNoteFormPage';
import DeletedNotesPage from '@/service/admin/pages/DeletedNotesPage';
import MeetupManagePage from '@/service/admin/pages/MeetupManagePage';
import MeetupLedgerPage from '@/service/admin/pages/MeetupLedgerPage';
import MeetupSettlementViewPage from '@/service/meetup/pages/MeetupSettlementViewPage';
import CultivationPlannerPage from '@/service/planner/pages/CultivationPlannerPage';
import PlannerStudentDetailPage from '@/service/planner/pages/PlannerStudentDetailPage';
import InventoryPage from '@/service/planner/pages/InventoryPage';
import LabelPage from '@/service/label/pages/LabelPage';
import AdminRoute, { EditorRoute, AuthRoute } from '@/components/guards/AdminRoute';
import RouteErrorPage from '@/components/errors/RouteErrorPage';
import NotFoundPage from '@/components/errors/NotFoundPage';

const GuideFormPage = lazy(() => import('@/service/guide/pages/GuideFormPage'));
const LazyGuideForm = () => <Suspense fallback={<div className="text-center py-12 text-gray-400">로딩 중...</div>}><GuideFormPage /></Suspense>;

export const router = createBrowserRouter([
  {
    path: '/',
    element: <MainLayout />,
    // MainLayout 자체가 깨졌을 때 (레이아웃 없이 그림)
    errorElement: <RouteErrorPage standalone />,
    children: [
      {
        // 경로 없는 감싸기 라우트 — 페이지에서 난 오류를 여기서 받아 MainLayout(헤더 · 사이드바) 안에 보여 준다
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
            element: <EditorRoute><LazyGuideForm /></EditorRoute>,
          },
          {
            path: 'guide/:id',
            element: <GuideDetailPage />,
          },
          {
            path: 'guide/:id/edit',
            element: <EditorRoute><LazyGuideForm /></EditorRoute>,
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
          {
            path: 'dev/label',
            element: <LabelPage />,
          },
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
