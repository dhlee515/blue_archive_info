import { Link } from 'react-router';

/** 없는 주소 (router 의 `path: '*'`) — MainLayout 안에 그려진다 */
export default function NotFoundPage() {
  return (
    <div className="text-center py-16 px-4">
      <h1 className="text-2xl font-extrabold text-gray-800 dark:text-slate-100 mb-2">페이지를 찾을 수 없습니다</h1>
      <p className="text-sm text-gray-500 dark:text-slate-400 mb-6">주소가 바뀌었거나 삭제된 페이지입니다.</p>
      <Link
        to="/"
        className="inline-block px-4 py-2 rounded-lg border border-gray-300 dark:border-slate-600 text-sm font-bold text-gray-700 dark:text-slate-200 hover:bg-gray-100 dark:hover:bg-slate-700"
      >
        홈으로
      </Link>
    </div>
  );
}
