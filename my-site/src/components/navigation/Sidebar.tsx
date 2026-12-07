import { useState, useEffect } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import { ChevronDown } from 'lucide-react';
import type { AuthUser } from '@/types/auth';
import { useAuthStore } from '@/stores/authStore';
import { canEditRole, isAdminRole } from '@/utils/roles';
import { MeetupRepository } from '@/repositories/meetupRepository';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

type NavLink = { name: string; path: string };
type NavGroup = { name: string; children: NavLink[] };
type NavItem = NavLink | NavGroup;

const navItems: NavItem[] = [
  { name: '대시보드', path: '/' },
  {
    name: '정보',
    children: [
      { name: '정보글',      path: '/guide' },
      { name: '학생 목록',   path: '/students' },
      { name: '리세계 추천', path: '/reroll' },
    ],
  },
  {
    name: '계산기',
    children: [
      { name: '엘리그마 계산기', path: '/calculator/eligma' },
      { name: '제조 계산기',    path: '/calculator/crafting' },
      { name: '이벤트 계산기',  path: '/calculator/event' },
      { name: '보고서 계산기',  path: '/calculator/report' },
      { name: '인연 계산기',    path: '/calculator/bond' },
    ],
  },
  {
    name: '플래너',
    children: [
      { name: '육성 플래너',    path: '/planner/cultivation' },
      { name: '재화 인벤토리',  path: '/planner/inventory' },
    ],
  },
];

const linkBase = 'px-4 py-2 rounded-md font-medium transition-colors block';
const linkActive = 'bg-blue-50 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300';
const linkIdle = 'text-gray-600 dark:text-slate-400 hover:bg-gray-50 dark:hover:bg-slate-700 hover:text-gray-900 dark:hover:text-slate-100';

/**
 * 상단 계정 영역 링크 (로그인했을 때, 로그아웃 버튼 위). 순서 = 표시 순서.
 * 보이는 조건은 화면 편의일 뿐 — 실제 권한은 라우트 가드(router)와 RLS 가 정한다.
 */
interface AccountLink {
  name: string;
  path: string;
  visible: (ctx: { user: AuthUser; isMeetupTreasurer: boolean }) => boolean;
  /** 현재 페이지가 이 메뉴에 속하는지 (`?internal=true` 인 정보글 작성 · 수정 화면은 내부 공지) */
  isActive: (pathname: string, isInternalContext: boolean) => boolean;
  /** 활성일 때 색 (메뉴마다 다름) */
  activeClass: string;
}

const ACCOUNT_LINKS: AccountLink[] = [
  {
    name: '유저 관리',
    path: '/admin/users',
    visible: ({ user }) => isAdminRole(user.role),
    isActive: (p) => p === '/admin/users',
    activeClass: 'bg-red-50 dark:bg-red-900/40 text-red-700 dark:text-red-300',
  },
  {
    // 부관리자 이상 (20261207_secret_notes_editor)
    name: '비밀 노트',
    path: '/admin/notes',
    visible: ({ user }) => canEditRole(user.role),
    isActive: (p) => p === '/admin/notes' || p.startsWith('/admin/notes/') || p === '/admin/deleted-notes',
    activeClass: 'bg-indigo-50 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300',
  },
  {
    // admin 편집 / editor 열람 / 총무는 자기 모임 편집 (일반 회원은 총무인 모임이 있을 때만)
    name: '모임 회계',
    path: '/admin/meetups',
    visible: ({ user, isMeetupTreasurer }) => canEditRole(user.role) || isMeetupTreasurer,
    isActive: (p) => p === '/admin/meetups' || p.startsWith('/admin/meetups/'),
    activeClass: 'bg-teal-50 dark:bg-teal-900/40 text-teal-700 dark:text-teal-300',
  },
  {
    name: '내부 공지',
    path: '/admin/notices',
    visible: ({ user }) => canEditRole(user.role),
    isActive: (p, isInternalContext) => p === '/admin/notices' || isInternalContext,
    activeClass: 'bg-yellow-50 dark:bg-yellow-900/40 text-yellow-700 dark:text-yellow-300',
  },
  {
    name: '마이페이지',
    path: '/mypage',
    visible: () => true,
    isActive: (p) => p === '/mypage',
    activeClass: linkActive,
  },
];

const STORAGE_KEY = 'sidebar.openGroups';
const DEFAULT_OPEN: string[] = ['정보', '계산기', '플래너'];

function loadOpenGroups(): Set<string> {
  if (typeof window === 'undefined') return new Set(DEFAULT_OPEN);
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) return new Set(parsed);
    }
  } catch {
    // ignore parse errors
  }
  return new Set(DEFAULT_OPEN);
}

export default function Sidebar({ isOpen, onClose }: Props) {
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const isInternalContext = searchParams.get('internal') === 'true';
  const user = useAuthStore((s) => s.user);
  const signOut = useAuthStore((s) => s.signOut);

  // 일반 회원: 총무인 모임이 있을 때만 '모임 회계' 메뉴 표시 (부관리자 이상은 항상 표시)
  const [isMeetupTreasurer, setIsMeetupTreasurer] = useState(false);
  useEffect(() => {
    if (!user || canEditRole(user.role) || user.role === 'pending') {
      setIsMeetupTreasurer(false);
      return;
    }
    let cancelled = false;
    MeetupRepository.hasTreasurerLedger(user.id).then((has) => {
      if (!cancelled) setIsMeetupTreasurer(has);
    });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const [openGroups, setOpenGroups] = useState<Set<string>>(loadOpenGroups);

  // 펼침 상태 영속화
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify([...openGroups]));
    } catch {
      // ignore storage errors
    }
  }, [openGroups]);

  // 현재 경로가 그룹 하위에 있으면 해당 그룹 자동 펼침
  useEffect(() => {
    setOpenGroups((prev) => {
      let changed = false;
      const next = new Set(prev);
      navItems.forEach((item) => {
        if ('children' in item) {
          const active = item.children.some(
            (c) => location.pathname === c.path || location.pathname.startsWith(c.path + '/')
          );
          if (active && !next.has(item.name)) {
            next.add(item.name);
            changed = true;
          }
        }
      });
      return changed ? next : prev;
    });
  }, [location.pathname]);

  const toggleGroup = (name: string) => {
    setOpenGroups((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  };

  const isActive = (path: string): boolean => {
    if (path === '/') return location.pathname === '/';
    const matched = location.pathname === path || location.pathname.startsWith(path + '/');
    if (!matched) return false;
    if (path === '/guide' && isInternalContext) return false;
    return true;
  };

  const handleSignOut = async () => {
    await signOut();
    onClose();
  };

  const navContent = (
    <div className="p-4 flex flex-col gap-2 h-full overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {/* 상단: 로그인/로그아웃, 마이페이지, 유저 관리 */}
      <div className="flex flex-col gap-1 pb-3 border-b border-gray-200 dark:border-slate-700 mb-1">
        {user ? (
          <>
            {ACCOUNT_LINKS.filter((l) => l.visible({ user, isMeetupTreasurer })).map((l) => (
              <Link
                key={l.path}
                to={l.path}
                onClick={onClose}
                className={`${linkBase} ${l.isActive(location.pathname, isInternalContext) ? l.activeClass : linkIdle}`}
              >
                {l.name}
              </Link>
            ))}
            <button
              onClick={handleSignOut}
              className="px-4 py-2 text-left rounded-md font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/50 transition-colors"
            >
              로그아웃
            </button>
          </>
        ) : (
          <Link
            to="/login"
            onClick={onClose}
            className={`${linkBase} ${linkIdle}`}
          >
            로그인
          </Link>
        )}
      </div>

      {/* 하단: 메뉴 */}
      <h2 className="text-sm font-bold text-gray-400 dark:text-slate-400 uppercase mb-1 px-2">메뉴</h2>
      {navItems.map((item) => {
        if ('children' in item) {
          const isOpenGroup = openGroups.has(item.name);
          const groupActive = item.children.some((c) => isActive(c.path));
          return (
            <div key={item.name} className="flex flex-col gap-1">
              <button
                type="button"
                onClick={() => toggleGroup(item.name)}
                aria-expanded={isOpenGroup}
                className={`w-full flex items-center px-4 py-2 rounded-md font-medium transition-colors ${
                  groupActive
                    ? 'text-blue-700 dark:text-blue-300'
                    : 'text-gray-600 dark:text-slate-400 hover:bg-gray-50 dark:hover:bg-slate-700 hover:text-gray-900 dark:hover:text-slate-100'
                }`}
              >
                <span className="flex-1 text-left">{item.name}</span>
                <ChevronDown className={`w-4 h-4 transition-transform ${isOpenGroup ? '' : '-rotate-90'}`} />
              </button>
              {isOpenGroup && (
                <div className="flex flex-col gap-1">
                  {item.children.map((c) => {
                    const active = isActive(c.path);
                    return (
                      <Link
                        key={c.path}
                        to={c.path}
                        onClick={onClose}
                        className={`pl-7 pr-4 py-1.5 rounded-md text-sm font-medium transition-colors ${
                          active ? linkActive : linkIdle
                        }`}
                      >
                        {c.name}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        }

        // 단일 링크
        const active = isActive(item.path);
        return (
          <Link
            key={item.path}
            to={item.path}
            onClick={onClose}
            className={`${linkBase} ${active ? linkActive : linkIdle}`}
          >
            {item.name}
          </Link>
        );
      })}
    </div>
  );

  return (
    <>
      {/* 데스크톱 사이드바 */}
      <aside className="w-64 bg-white dark:bg-slate-800 border-r border-gray-200 dark:border-slate-700 hidden md:flex flex-col h-[calc(100vh-64px)] sticky top-16">
        {navContent}
      </aside>

      {/* 모바일 오버레이 */}
      {isOpen && (
        <div className="fixed inset-0 z-40 md:hidden" onClick={onClose}>
          <div className="absolute inset-0 bg-black/50" />
          <aside
            className="absolute top-16 left-0 w-64 bg-white dark:bg-slate-800 h-[calc(100vh-64px)] shadow-lg flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}
