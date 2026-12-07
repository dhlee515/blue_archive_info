import type { InventoryMap, PlannerStudent, PlannerTargets } from '@/types/planner';
import { supabase } from '@/lib/supabase';
import { AppError } from '@/utils/AppError';
import { normalizeTargets } from '@/service/planner/utils/plannerTargets';

export class PlannerRepository {
  /**
   * 유저의 플래너 학생 목록을 가져옵니다.
   */
  static async getStudents(userId: string): Promise<PlannerStudent[]> {
    const { data, error } = await supabase
      .from('planner_students')
      .select('*')
      .eq('user_id', userId)
      .order('sort_order', { ascending: true });

    if (error) throw new AppError('플래너 학생 목록을 불러오지 못했습니다.', 'API_ERROR', error);

    return (data ?? []).map(PlannerRepository.toPlannerStudent);
  }

  /**
   * 플래너에 학생을 추가합니다.
   * (user_id, student_id) 복합 unique 위반 시 AppError 를 던집니다.
   */
  static async addStudent(
    userId: string,
    studentId: number,
    targets: PlannerTargets,
  ): Promise<PlannerStudent> {
    const existing = await PlannerRepository.getStudents(userId);
    const maxOrder = existing.length > 0 ? Math.max(...existing.map((s) => s.sortOrder)) : -1;

    const { data, error } = await supabase
      .from('planner_students')
      .insert({
        user_id: userId,
        student_id: studentId,
        targets,
        sort_order: maxOrder + 1,
      })
      .select()
      .single();

    if (error) {
      if (error.code === '23505') {
        throw new AppError('이미 플래너에 추가된 학생입니다.', 'API_ERROR', error);
      }
      throw new AppError('플래너 학생 추가에 실패했습니다.', 'API_ERROR', error);
    }

    return PlannerRepository.toPlannerStudent(data);
  }

  /**
   * 플래너 학생의 목표치 / 순서를 갱신합니다.
   * 응답은 id 만 받아 실제로 바뀐 행이 있는지 확인합니다 — 동기화 · 다른 탭에서 지워진 학생에
   * 저장하면 오류 없이 0행이 바뀌어 "저장됨" 으로 보였기 때문 (RLS 로 막힌 경우도 같음).
   */
  static async updateStudent(
    id: string,
    patch: { targets?: PlannerTargets; sortOrder?: number },
  ): Promise<void> {
    const updateData: Record<string, unknown> = {};
    if (patch.targets !== undefined) updateData.targets = patch.targets;
    if (patch.sortOrder !== undefined) updateData.sort_order = patch.sortOrder;

    const { data, error } = await supabase
      .from('planner_students')
      .update(updateData)
      .eq('id', id)
      .select('id');

    if (error) throw new AppError('플래너 학생 수정에 실패했습니다.', 'API_ERROR', error);
    if (!data || data.length === 0) {
      throw new AppError(
        '이 학생이 다른 곳에서 삭제되었거나 바뀌었습니다. 새로고침한 뒤 다시 시도해 주세요.',
        'NOT_FOUND',
      );
    }
  }

  /**
   * 플래너에서 학생을 제거합니다. (하드 삭제)
   * 이미 없는 행이면 원하는 결과와 같으므로 오류로 보지 않습니다.
   */
  static async removeStudent(id: string): Promise<void> {
    const { error } = await supabase
      .from('planner_students')
      .delete()
      .eq('id', id);

    if (error) throw new AppError('플래너 학생 제거에 실패했습니다.', 'API_ERROR', error);
  }

  /**
   * 유저의 학생 목록을 주어진 목록으로 교체합니다 (백업 가져오기 · 로컬 → 클라우드 업로드).
   * 1) (user_id, student_id) 로 upsert → 이미 있는 학생은 행 id 를 유지한 채 목표 · 순서만 덮어씀
   * 2) 새 목록에 없는 학생만 삭제
   * 전부 지운 뒤 넣던 방식은 넣기가 실패하면 목록이 통째로 비었다. 지금은 어느 단계에서 실패해도
   * 기존 학생이 남는 쪽으로만 어긋난다.
   */
  static async replaceStudents(
    userId: string,
    students: Array<{ studentId: number; targets: PlannerTargets; sortOrder: number }>,
  ): Promise<void> {
    // 같은 학생이 두 번 있으면 upsert 한 문장 안에서 충돌하므로 첫 번째만 쓴다
    const seen = new Set<number>();
    const rows = students
      .filter((s) => {
        if (seen.has(s.studentId)) return false;
        seen.add(s.studentId);
        return true;
      })
      .map((s) => ({
        user_id: userId,
        student_id: s.studentId,
        targets: s.targets,
        sort_order: s.sortOrder,
      }));

    if (rows.length > 0) {
      const { error: upError } = await supabase
        .from('planner_students')
        .upsert(rows, { onConflict: 'user_id,student_id' });
      if (upError) throw new AppError('학생 데이터 저장에 실패했습니다.', 'API_ERROR', upError);
    }

    let del = supabase.from('planner_students').delete().eq('user_id', userId);
    if (rows.length > 0) del = del.not('student_id', 'in', `(${rows.map((r) => r.student_id).join(',')})`);
    const { error: delError } = await del;
    if (delError) {
      throw new AppError(
        '목록에서 빠진 학생을 지우지 못했습니다. 학생 목표는 저장되었으니 다시 시도해 주세요.',
        'API_ERROR',
        delError,
      );
    }
  }

  /**
   * 플래너 학생 순서를 재정렬합니다.
   */
  static async reorderStudents(orderedIds: string[]): Promise<void> {
    for (let i = 0; i < orderedIds.length; i++) {
      const { error } = await supabase
        .from('planner_students')
        .update({ sort_order: i })
        .eq('id', orderedIds[i]);

      if (error) throw new AppError('플래너 학생 순서 변경에 실패했습니다.', 'API_ERROR', error);
    }
  }

  /**
   * 보유 재화 인벤토리를 가져옵니다. row 가 없으면 빈 맵을 반환합니다.
   */
  static async getInventory(userId: string): Promise<InventoryMap> {
    const { data, error } = await supabase
      .from('planner_inventory')
      .select('items')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) throw new AppError('인벤토리를 불러오지 못했습니다.', 'API_ERROR', error);
    if (!data) return {};

    return (data.items as InventoryMap) ?? {};
  }

  /**
   * 보유 재화 인벤토리를 저장합니다. row 가 없으면 생성, 있으면 갱신.
   */
  static async updateInventory(userId: string, items: InventoryMap): Promise<void> {
    const { error } = await supabase
      .from('planner_inventory')
      .upsert({ user_id: userId, items }, { onConflict: 'user_id' });

    if (error) throw new AppError('인벤토리 저장에 실패했습니다.', 'API_ERROR', error);
  }

  private static toPlannerStudent(row: Record<string, unknown>): PlannerStudent {
    return {
      id: row.id as string,
      userId: row.user_id as string,
      studentId: row.student_id as number,
      // DB 기본값 targets = '{}' 등 모양이 틀린 값도 화면 · 계산기가 깨지지 않게 정규화
      targets: normalizeTargets(row.targets),
      sortOrder: (row.sort_order as number) ?? 0,
      createdAt: row.created_at as string,
      updatedAt: row.updated_at as string,
    };
  }
}
