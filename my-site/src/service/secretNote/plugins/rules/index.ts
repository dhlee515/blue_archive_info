import { lazy } from 'react';
import type { NoteTypePlugin } from '../types';
import type { RulesData } from '@/types/secretNote';
import { rulesCodec } from './codec';
import RulesViewer from './RulesViewer';

/** 규칙 공지 플러그인 — 편집기(Tiptap)는 편집 화면에서만 받도록 지연 로딩 */
export const rulesPlugin: NoteTypePlugin<RulesData> = {
  ...rulesCodec,
  Editor: lazy(() => import('./RulesEditor')),
  Viewer: RulesViewer,
};
