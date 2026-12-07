import { Link, isRouteErrorResponse, useRouteError } from 'react-router';

interface Props {
  /** MainLayout 자체가 깨져 레이아웃 없이 그릴 때 — 화면 전체 배경까지 직접 칠한다 */
  standalone?: boolean;
}

/**
 * 라우트 렌더 중 오류 화면 (router 의 errorElement).
 * 없으면 React Router 기본 오류 화면(개발자용 영문 스택)이 레이아웃 밖에 뜬다.
 */
export default function RouteErrorPage({ standalone = false }: Props) {
  const error = useRouteError();
  console.error('Route error:', error);

  const notFound = isRouteErrorResponse(error) && error.status === 404;
  const body = (
    <div className="text-center py-16 px-4">
      <h1 className="text-2xl font-extrabold text-gray-800 dark:text-slate-100 mb-2">
        {notFound ? '페이지를 찾을 수 없습니다' : '문제가 발생했습니다'}
      </h1>
      <p className="text-sm text-gray-500 dark:text-slate-400 mb-6">
        {notFound
          ? '주소가 바뀌었거나 삭제된 페이지입니다.'
          : '화면을 그리는 중 오류가 났습니다. 새로고침해도 계속되면 관리자에게 알려 주세요.'}
      </p>
      <div className="flex justify-center gap-2">
        {!notFound && (
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold"
          >
            새로고침
          </button>
        )}
        <Link
          to="/"
          className="px-4 py-2 rounded-lg border border-gray-300 dark:border-slate-600 text-sm font-bold text-gray-700 dark:text-slate-200 hover:bg-gray-100 dark:hover:bg-slate-700"
        >
          홈으로
        </Link>
      </div>
    </div>
  );

  if (!standalone) return body;
  return <div className="min-h-screen bg-gray-50 dark:bg-slate-900">{body}</div>;
}
