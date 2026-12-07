import { create } from 'zustand';
import type { AuthUser, SessionUser } from '@/types/auth';
import type { Subscription } from '@supabase/supabase-js';
import { AuthRepository } from '@/repositories/authRepository';
import { supabase } from '@/lib/supabase';
import { AppError } from '@/utils/AppError';
import { canEditRole, isAdminRole } from '@/utils/roles';

interface AuthState {
  user: AuthUser | null;
  isLoading: boolean;
  /** 화면 위쪽 안내 문구 (프로필을 못 읽음 · 비활성 계정이라 로그아웃됨). null = 없음 */
  authNotice: string | null;
  _subscription: Subscription | null;
  initialize: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, nickname: string) => Promise<void>;
  signOut: () => Promise<void>;
  /** 프로필(닉네임 · 역할)을 다시 읽는다 — 닉네임 변경 후 등. 실패하면 기존 정보 유지 */
  refreshUser: () => Promise<void>;
  dismissAuthNotice: () => void;
}

const PROFILE_ERROR_NOTICE = '계정 정보를 불러오지 못했습니다. 일부 메뉴가 보이지 않을 수 있으니 새로고침해 주세요.';
const DEACTIVATED_NOTICE = '비활성화된 계정입니다. 관리자에게 문의하세요.';

type ProfileResult = 'ok' | 'deactivated' | 'error';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** 이미 로그아웃된 상태 등에서 나는 오류는 무시 */
async function signOutQuietly(): Promise<void> {
  try {
    await AuthRepository.signOut();
  } catch {
    // ignore
  }
}

/** store.signIn 이 프로필을 직접 처리하는 동안 SIGNED_IN 이벤트 쪽 중복 조회를 건너뛴다 */
let signingIn = false;

export const useAuthStore = create<AuthState>((set, get) => {
  /**
   * 세션 사용자의 프로필을 읽어 반영한다.
   * - 성공 → user 갱신. 안내는 모두 지움 (프로필 오류는 해결됐고, 비활성 안내는 다른 계정 로그인이면 맞지 않음)
   * - 비활성 계정 → 로그아웃 + 안내
   * - 조회 실패 → retry 면 1초 뒤 한 번 더. 그래도 실패하면 같은 사람의 기존 정보가 있으면 유지,
   *   없으면(새로고침 직후) 예전처럼 'pending' 으로 두고 안내
   */
  const applyProfile = async (session: SessionUser, retry: boolean): Promise<ProfileResult> => {
    try {
      const user = await AuthRepository.fetchAuthUser(session.id, session.email);
      set({ user, authNotice: null });
      return 'ok';
    } catch (e) {
      if (e instanceof AppError && e.code === 'UNAUTHORIZED') {
        await signOutQuietly();
        set({ user: null, authNotice: DEACTIVATED_NOTICE });
        return 'deactivated';
      }
      if (retry) {
        await sleep(1000);
        return applyProfile(session, false);
      }
      console.error('프로필 조회 실패:', e);
      const prev = get().user;
      set({
        user: prev?.id === session.id ? prev : { id: session.id, email: session.email, nickname: '', role: 'pending' },
        authNotice: PROFILE_ERROR_NOTICE,
      });
      return 'error';
    }
  };

  return {
    user: null,
    isLoading: true,
    authNotice: null,
    _subscription: null,

    initialize: async () => {
      // 중복 초기화 방지
      if (get()._subscription !== null) return;

      try {
        const session = await AuthRepository.getSessionUser();
        if (session) await applyProfile(session, true);
        else set({ user: null });
        set({ isLoading: false });

        const { data: { subscription } } = supabase.auth.onAuthStateChange(
          (event: string, session: { user?: { id: string; email?: string } } | null) => {
            if (event === 'SIGNED_OUT') {
              set({ user: null });
            } else if (event === 'SIGNED_IN' && session?.user && !signingIn) {
              // 로그인 시에만 프로필 조회. SDK 콜백 안에서 바로 SDK 를 부르지 않도록 다음 틱으로 미룬다 (af8ff4f 참고)
              const su: SessionUser = { id: session.user.id, email: session.user.email ?? '' };
              setTimeout(() => void applyProfile(su, true), 0);
            }
            // TOKEN_REFRESHED 등 다른 이벤트는 무시 — 기존 user 유지
          },
        );

        set({ _subscription: subscription });
      } catch {
        set({ user: null, isLoading: false });
      }
    },

    signIn: async (email: string, password: string) => {
      signingIn = true;
      try {
        const session = await AuthRepository.signIn(email, password);
        const result = await applyProfile(session, true);
        if (result === 'deactivated') {
          // 로그인 화면이 오류로 직접 보여 주므로 상단 안내는 띄우지 않는다
          set({ authNotice: null });
          throw new AppError(DEACTIVATED_NOTICE, 'UNAUTHORIZED');
        }
      } finally {
        signingIn = false;
      }
    },

    signUp: async (email: string, password: string, nickname: string) => {
      await AuthRepository.signUp(email, password, nickname);
    },

    signOut: async () => {
      await AuthRepository.signOut();
      set({ user: null, authNotice: null });
    },

    refreshUser: async () => {
      const session = await AuthRepository.getSessionUser().catch(() => null);
      if (session) await applyProfile(session, false);
    },

    dismissAuthNotice: () => set({ authNotice: null }),
  };
});

/** 역할이 바뀌면 리렌더되도록 boolean 을 직접 구독 */
export const useIsAdmin = () => useAuthStore((s) => isAdminRole(s.user?.role));
export const useCanEdit = () => useAuthStore((s) => canEditRole(s.user?.role));
