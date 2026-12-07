import type { AuthUser, SessionUser, UserRole, UserProfile } from '@/types/auth';
import { supabase } from '@/lib/supabase';
import { updateAuthUser } from '@/lib/supabaseRest';
import { AppError } from '@/utils/AppError';
import { requireChanged } from './writeChecks';

export class AuthRepository {
  /**
   * 이메일/비밀번호로 로그인하고 세션 사용자를 돌려줍니다.
   * 프로필(닉네임 · 역할)은 호출부(authStore)가 fetchAuthUser 로 따로 읽습니다 — 실패 처리 정책이 store 에 있기 때문.
   */
  static async signIn(email: string, password: string): Promise<SessionUser> {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new AppError('이메일 또는 비밀번호가 올바르지 않습니다.', 'API_ERROR', error);

    return { id: data.user.id, email: data.user.email ?? '' };
  }

  /**
   * 회원가입합니다. profiles 테이블에 닉네임과 pending 역할로 저장됩니다.
   */
  static async signUp(email: string, password: string, nickname: string): Promise<void> {
    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) throw new AppError('회원가입에 실패했습니다.', 'API_ERROR', error);
    if (!data.user) throw new AppError('회원가입에 실패했습니다.', 'API_ERROR');

    const { error: profileError } = await supabase
      .from('profiles')
      .insert({ id: data.user.id, nickname });

    if (profileError) throw new AppError('프로필 생성에 실패했습니다.', 'API_ERROR', profileError);
  }

  /**
   * 로그아웃합니다.
   */
  static async signOut(): Promise<void> {
    const { error } = await supabase.auth.signOut();
    if (error) throw new AppError('로그아웃에 실패했습니다.', 'API_ERROR', error);
  }

  /**
   * 현재 세션의 사용자 id · 이메일 (프로필 조회 없음). 로그인 안 됐으면 null.
   */
  static async getSessionUser(): Promise<SessionUser | null> {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.user) return null;
    return { id: session.user.id, email: session.user.email ?? '' };
  }

  /**
   * 전체 유저 프로필 목록을 가져옵니다. (관리자용)
   */
  static async getAllUsers(): Promise<UserProfile[]> {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .is('deleted_at', null)
      .order('created_at', { ascending: false });

    if (error) throw new AppError('유저 목록을 불러오지 못했습니다.', 'API_ERROR', error);

    return (data ?? []).map((row) => ({
      id: row.id as string,
      email: '',
      nickname: row.nickname as string,
      role: row.role as UserRole,
      createdAt: row.created_at as string,
    }));
  }

  /**
   * 닉네임을 변경합니다.
   */
  static async updateNickname(userId: string, nickname: string): Promise<void> {
    const { data, error } = await supabase
      .from('profiles')
      .update({ nickname })
      .eq('id', userId)
      .select('id');

    if (error) throw new AppError('닉네임 변경에 실패했습니다.', 'API_ERROR', error);
    requireChanged(data, '프로필을 찾을 수 없습니다. 다시 로그인한 뒤 시도하세요.');
  }

  /**
   * 비밀번호를 변경합니다.
   */
  static async updatePassword(newPassword: string): Promise<void> {
    await updateAuthUser({ password: newPassword }, '비밀번호 변경에 실패했습니다.');
  }

  /**
   * 유저를 비활성화합니다. (soft delete, 관리자용)
   */
  static async deactivateUser(userId: string): Promise<void> {
    const { data, error } = await supabase
      .from('profiles')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', userId)
      .select('id');

    if (error) throw new AppError('유저 비활성화에 실패했습니다.', 'API_ERROR', error);
    requireChanged(data, '유저를 찾을 수 없습니다. 이미 없거나 권한이 없습니다.');
  }

  /**
   * 비활성화된 유저를 복원합니다. (관리자용)
   */
  static async reactivateUser(userId: string): Promise<void> {
    const { data, error } = await supabase
      .from('profiles')
      .update({ deleted_at: null })
      .eq('id', userId)
      .select('id');

    if (error) throw new AppError('유저 복원에 실패했습니다.', 'API_ERROR', error);
    requireChanged(data, '유저를 찾을 수 없습니다. 이미 없거나 권한이 없습니다.');
  }

  /**
   * 비활성화된 유저 목록을 가져옵니다. (관리자용)
   */
  static async getDeactivatedUsers(): Promise<UserProfile[]> {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .not('deleted_at', 'is', null)
      .order('created_at', { ascending: false });

    if (error) throw new AppError('비활성화된 유저 목록을 불러오지 못했습니다.', 'API_ERROR', error);

    return (data ?? []).map((row) => ({
      id: row.id as string,
      email: '',
      nickname: row.nickname as string,
      role: row.role as UserRole,
      createdAt: row.created_at as string,
    }));
  }

  /**
   * 유저의 역할을 변경합니다. (관리자용)
   */
  static async updateUserRole(userId: string, role: UserRole): Promise<void> {
    const { data, error } = await supabase
      .from('profiles')
      .update({ role })
      .eq('id', userId)
      .select('id');

    if (error) throw new AppError('역할 변경에 실패했습니다.', 'API_ERROR', error);
    requireChanged(data, '유저를 찾을 수 없습니다. 이미 없거나 권한이 없습니다.');
  }

  /**
   * 세션 사용자의 프로필(닉네임 · 역할)을 읽어 AuthUser 를 만듭니다.
   * - 조회 오류(네트워크 · 서버) → AppError `API_ERROR`. 예전에는 오류를 무시하고 `pending` 으로 만들어
   *   일시적 오류에도 관리자가 승인 대기 취급됐다 → 처리(기존 정보 유지 · 재시도)는 authStore 가 정한다
   * - 프로필 행 없음 → `pending` (가입 직후, 또는 RLS 가 행을 숨긴 경우)
   * - `profiles.deleted_at` 있음 → AppError `UNAUTHORIZED` (유저 관리에서 비활성화된 계정)
   */
  static async fetchAuthUser(id: string, email: string): Promise<AuthUser> {
    const { data: profile, error } = await supabase
      .from('profiles')
      .select('nickname, role, deleted_at')
      .eq('id', id)
      .maybeSingle();

    if (error) throw new AppError('계정 정보를 불러오지 못했습니다.', 'API_ERROR', error);
    if (profile?.deleted_at) {
      throw new AppError('비활성화된 계정입니다. 관리자에게 문의하세요.', 'UNAUTHORIZED');
    }

    return {
      id,
      email,
      nickname: (profile?.nickname as string | undefined) ?? '',
      role: (profile?.role as UserRole | undefined) ?? 'pending',
    };
  }
}
