import { lazy } from 'react';
import type { NoteTypePlugin } from '../types';
import { freeCodec } from './codec';
import FreeViewer from './FreeViewer';

/** 자유 본문 플러그인 — 편집기(Tiptap)는 편집 화면에서만 받도록 지연 로딩 */
export const freePlugin: NoteTypePlugin<string> = {
  ...freeCodec,
  Editor: lazy(() => import('./FreeEditor')),
  Viewer: FreeViewer,
};
