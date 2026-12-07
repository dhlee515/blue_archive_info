import type { NoteType, SecretNote, SecretNoteFormData } from '@/types/secretNote';
import { supabase } from '@/lib/supabase';
import { AppError } from '@/utils/AppError';
import { encodeContent, decodeContent } from '@/utils/contentCodec';
// codec 만 (React · 편집기 없음) — 화면 레지스트리를 import 하면 데이터 계층이 Tiptap 까지 끌고 왔다
import { getCodec } from '@/service/secretNote/plugins/codecs';

/**
 * 비밀 노트 — 테이블 접근은 부관리자 이상(admin · editor, RLS `app_is_editor()`), 비회원 열람은 RPC 만.
 * 완전 삭제(DELETE)는 최고 관리자 정책뿐이고 앱은 soft delete 만 쓴다.
 */
export class SecretNoteRepository {
  /**
   * 슬러그로 비밀 노트를 가져옵니다. (anon 허용, RPC 경유)
   */
  static async getNoteBySlug(slug: string): Promise<SecretNote | null> {
    const { data, error } = await supabase.rpc('get_secret_note_by_slug', { p_slug: slug });
    if (error) throw new AppError('비밀 노트를 불러오지 못했습니다.', 'API_ERROR', error);

    const row = (data ?? [])[0];
    if (!row) return null;

    return SecretNoteRepository.toNote(row);
  }

  /**
   * 비밀 노트 목록을 가져옵니다. (부관리자 이상)
   */
  static async getNotes(): Promise<SecretNote[]> {
    const { data, error } = await supabase
      .from('secret_notes')
      .select('*')
      .is('deleted_at', null)
      .order('created_at', { ascending: false });

    if (error) throw new AppError('비밀 노트 목록을 불러오지 못했습니다.', 'API_ERROR', error);

    return (data ?? []).map(SecretNoteRepository.toNote);
  }

  /**
   * 특정 비밀 노트를 가져옵니다. (편집 화면용, 부관리자 이상)
   */
  static async getNoteById(id: string): Promise<SecretNote> {
    const { data, error } = await supabase
      .from('secret_notes')
      .select('*')
      .eq('id', id)
      .single();

    if (error || !data) throw new AppError('비밀 노트를 찾을 수 없습니다.', 'NOT_FOUND', error);

    return SecretNoteRepository.toNote(data);
  }

  /** 사용자 지정 슬러그 형식 — URL 에 그대로 넣어도 안전한 문자만 */
  static readonly SLUG_PATTERN = /^[A-Za-z0-9_-]{3,64}$/;

  /**
   * 사용자 지정 슬러그 검사. 문제가 없으면 null, 있으면 안내 문구.
   * `/`, `?`, `#` 등이 들어가면 저장은 되지만 링크가 깨졌다.
   */
  static validateCustomSlug(slug: string): string | null {
    if (SecretNoteRepository.SLUG_PATTERN.test(slug)) return null;
    return '슬러그는 영문 · 숫자 · 하이픈(-) · 밑줄(_) 로 3~64자여야 합니다.';
  }

  /** 슬러그 unique 위반(23505) 이면 전용 문구, 아니면 기본 문구로 AppError */
  private static writeError(error: { code?: string } | null, failMessage: string): AppError {
    if (error?.code === '23505') {
      return new AppError('이미 쓰이고 있는 슬러그입니다 (삭제된 노트 포함). 다른 값을 입력하세요.', 'CONFLICT', error);
    }
    return new AppError(failMessage, 'API_ERROR', error);
  }

  /** customSlug 가 있으면 검사 후 반환 — 형식이 틀리면 VALIDATION */
  private static checkedSlug(customSlug: string | undefined): string | undefined {
    const slug = customSlug?.trim();
    if (!slug) return undefined;
    const problem = SecretNoteRepository.validateCustomSlug(slug);
    if (problem) throw new AppError(problem, 'VALIDATION');
    return slug;
  }

  /**
   * 새 비밀 노트를 작성합니다. (부관리자 이상 — `userId` 는 본인이어야 RLS 를 통과)
   * 플러그인이 pluginData → (content, structuredData) 로 직렬화합니다.
   * customSlug 가 비어있으면 DB 트리거가 자동으로 12자 랜덤 슬러그를 채웁니다.
   */
  static async createNote(formData: SecretNoteFormData, userId: string): Promise<SecretNote> {
    const codec = getCodec(formData.noteType);
    const { content, structuredData } = codec.serialize(formData.pluginData);

    const insertData: Record<string, unknown> = {
      title: formData.title,
      note_type: formData.noteType,
      content: encodeContent(content),
      structured_data: structuredData,
      author_id: userId,
    };
    const slug = SecretNoteRepository.checkedSlug(formData.customSlug);
    if (slug) insertData.slug = slug;

    const { data, error } = await supabase
      .from('secret_notes')
      .insert(insertData)
      .select()
      .single();

    if (error) throw SecretNoteRepository.writeError(error, '비밀 노트 작성에 실패했습니다.');

    return SecretNoteRepository.toNote(data);
  }

  /**
   * 비밀 노트를 수정합니다. (부관리자 이상)
   * customSlug 는 바꿀 때만 넘긴다 — 불러온 슬러그를 그대로 다시 보내면, 그 사이 다른 탭에서 재발급한
   * 링크를 옛 슬러그로 되돌려 폐기한 URL 이 되살아났다.
   *
   * 낙관적 잠금: 편집 화면이 불러온 `updated_at` 이 그대로일 때만 저장한다. 여러 사람이 편집하므로
   * 그 사이 다른 사람의 수정 · 삭제 · 슬러그 재발급이 있었으면 (DB 트리거가 매 update 마다 updated_at 갱신)
   * 덮어쓰지 않고 CONFLICT, 노트가 삭제되었거나 읽을 수 없으면 NOT_FOUND.
   */
  static async updateNote(id: string, formData: SecretNoteFormData, loadedUpdatedAt: string): Promise<SecretNote> {
    const codec = getCodec(formData.noteType);
    const { content, structuredData } = codec.serialize(formData.pluginData);

    const updateData: Record<string, unknown> = {
      title: formData.title,
      note_type: formData.noteType,
      content: encodeContent(content),
      structured_data: structuredData,
    };
    const slug = SecretNoteRepository.checkedSlug(formData.customSlug);
    if (slug) updateData.slug = slug;

    const { data, error } = await supabase
      .from('secret_notes')
      .update(updateData)
      .eq('id', id)
      .eq('updated_at', loadedUpdatedAt)
      .select();

    if (error) throw SecretNoteRepository.writeError(error, '비밀 노트 수정에 실패했습니다.');
    const row = data?.[0];
    if (row) return SecretNoteRepository.toNote(row);

    // 0 행 — 다른 사람이 먼저 바꿨는지, 노트가 없어졌는지(삭제 · 권한) 구분
    const { data: current, error: checkError } = await supabase
      .from('secret_notes')
      .select('id')
      .eq('id', id)
      .is('deleted_at', null)
      .maybeSingle();

    if (checkError) throw new AppError('비밀 노트 수정에 실패했습니다.', 'API_ERROR', checkError);
    if (current) {
      throw new AppError(
        '그 사이 이 노트가 다른 곳(다른 사람 · 다른 탭 · 슬러그 재발급)에서 먼저 수정되었습니다. 작성 중인 내용을 따로 복사해 두고 새로고침한 뒤 다시 반영하세요.',
        'CONFLICT',
      );
    }
    throw new AppError('비밀 노트를 찾을 수 없습니다. 삭제되었거나 권한이 없습니다.', 'NOT_FOUND');
  }

  /**
   * 비밀 노트를 삭제합니다. (soft delete, 부관리자 이상)
   * 바뀐 행이 없으면 (이미 없거나 RLS 로 막힘) NOT_FOUND — 막혀도 성공처럼 보이던 것을 막는다.
   */
  static async deleteNote(id: string): Promise<void> {
    const { data, error } = await supabase
      .from('secret_notes')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', id)
      .select('id');

    if (error) throw new AppError('비밀 노트 삭제에 실패했습니다.', 'API_ERROR', error);
    if (!data || data.length === 0) {
      throw new AppError('비밀 노트를 찾을 수 없습니다. 이미 없거나 권한이 없습니다.', 'NOT_FOUND');
    }
  }

  /**
   * 삭제된 비밀 노트 목록을 가져옵니다. (부관리자 이상)
   */
  static async getDeletedNotes(): Promise<SecretNote[]> {
    const { data, error } = await supabase
      .from('secret_notes')
      .select('*')
      .not('deleted_at', 'is', null)
      .order('deleted_at', { ascending: false });

    if (error) throw new AppError('삭제된 비밀 노트 목록을 불러오지 못했습니다.', 'API_ERROR', error);

    return (data ?? []).map(SecretNoteRepository.toNote);
  }

  /**
   * 삭제된 비밀 노트를 복원합니다. (부관리자 이상)
   * 바뀐 행이 없으면 (이미 없거나 RLS 로 막힘) NOT_FOUND.
   */
  static async restoreNote(id: string): Promise<void> {
    const { data, error } = await supabase
      .from('secret_notes')
      .update({ deleted_at: null })
      .eq('id', id)
      .select('id');

    if (error) throw new AppError('비밀 노트 복원에 실패했습니다.', 'API_ERROR', error);
    if (!data || data.length === 0) {
      throw new AppError('비밀 노트를 찾을 수 없습니다. 이미 없거나 권한이 없습니다.', 'NOT_FOUND');
    }
  }

  /**
   * 슬러그를 재발급합니다. 기존 URL 이 즉시 무효화됩니다.
   * slug 를 null 로 업데이트하면 DB 트리거가 새 슬러그를 채웁니다.
   */
  static async regenerateSlug(id: string): Promise<string> {
    const { data, error } = await supabase
      .from('secret_notes')
      .update({ slug: null })
      .eq('id', id)
      .select('slug')
      .single();

    if (error || !data) throw new AppError('슬러그 재발급에 실패했습니다.', 'API_ERROR', error);

    return data.slug as string;
  }

  private static toNote(row: Record<string, unknown>): SecretNote {
    return {
      id: row.id as string,
      slug: row.slug as string,
      title: row.title as string,
      noteType: (row.note_type as NoteType) ?? 'free',
      content: decodeContent((row.content as string) ?? ''),
      structuredData: (row.structured_data as unknown) ?? null,
      authorId: (row.author_id as string) || undefined,
      createdAt: row.created_at as string,
      updatedAt: row.updated_at as string,
    };
  }
}
