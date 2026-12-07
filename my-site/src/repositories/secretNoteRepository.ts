import type { NoteType, SecretNote, SecretNoteFormData } from '@/types/secretNote';
import { supabase } from '@/lib/supabase';
import { AppError } from '@/utils/AppError';
import { encodeContent, decodeContent } from '@/utils/contentCodec';
import { getPlugin } from '@/service/secretNote/plugins/registry';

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
   * 비밀 노트 목록을 가져옵니다. (admin 전용)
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
   * 특정 비밀 노트를 가져옵니다. (편집 화면용, admin 전용)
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
   * 새 비밀 노트를 작성합니다. (admin 전용)
   * 플러그인이 pluginData → (content, structuredData) 로 직렬화합니다.
   * customSlug 가 비어있으면 DB 트리거가 자동으로 12자 랜덤 슬러그를 채웁니다.
   */
  static async createNote(formData: SecretNoteFormData, userId: string): Promise<SecretNote> {
    const plugin = getPlugin(formData.noteType);
    const { content, structuredData } = plugin.serialize(formData.pluginData);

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
   * 비밀 노트를 수정합니다. (admin 전용)
   * customSlug 는 바꿀 때만 넘긴다 — 불러온 슬러그를 그대로 다시 보내면, 그 사이 다른 탭에서 재발급한
   * 링크를 옛 슬러그로 되돌려 폐기한 URL 이 되살아났다.
   */
  static async updateNote(id: string, formData: SecretNoteFormData, _userId: string): Promise<SecretNote> {
    const plugin = getPlugin(formData.noteType);
    const { content, structuredData } = plugin.serialize(formData.pluginData);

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
      .select()
      .single();

    if (error) throw SecretNoteRepository.writeError(error, '비밀 노트 수정에 실패했습니다.');

    return SecretNoteRepository.toNote(data);
  }

  /**
   * 비밀 노트를 삭제합니다. (soft delete, admin 전용)
   */
  static async deleteNote(id: string): Promise<void> {
    const { error } = await supabase
      .from('secret_notes')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', id);

    if (error) throw new AppError('비밀 노트 삭제에 실패했습니다.', 'API_ERROR', error);
  }

  /**
   * 삭제된 비밀 노트 목록을 가져옵니다. (admin 전용)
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
   * 삭제된 비밀 노트를 복원합니다. (admin 전용)
   */
  static async restoreNote(id: string): Promise<void> {
    const { error } = await supabase
      .from('secret_notes')
      .update({ deleted_at: null })
      .eq('id', id);

    if (error) throw new AppError('비밀 노트 복원에 실패했습니다.', 'API_ERROR', error);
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
