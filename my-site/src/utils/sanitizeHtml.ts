// 저장된 리치 텍스트 HTML(가이드 · 비밀 노트) 을 화면에 넣기 전 정화.
//
// DOMPurify 기본 설정은 <iframe> 과 링크의 target 을 지워서, 에디터(Tiptap)로 넣은 YouTube 영상이
// 보이지 않고 "새 탭으로 열기" 링크도 같은 탭에서 열렸다. 여기서는
//  - iframe 은 src 가 YouTube embed 주소일 때만 남기고 (다른 주소면 iframe 통째로 제거)
//  - target 이 있는 링크는 target="_blank" + rel="noopener noreferrer" 로 고정한다.
// 훅은 이 모듈 전용 DOMPurify 인스턴스에만 걸어 다른 곳의 sanitize 에 영향을 주지 않는다.

import DOMPurify from 'dompurify';

/** Tiptap YouTube 확장이 만드는 주소 (nocookie 옵션 포함) */
const YOUTUBE_EMBED = /^https:\/\/(?:www\.)?(?:youtube\.com|youtube-nocookie\.com)\/embed\//;

const purify = DOMPurify(window);

purify.addHook('uponSanitizeElement', (node, data) => {
  if (data.tagName !== 'iframe') return;
  const src = (node as Element).getAttribute('src') ?? '';
  if (!YOUTUBE_EMBED.test(src)) node.parentNode?.removeChild(node);
});

purify.addHook('afterSanitizeAttributes', (node) => {
  const el = node as Element;
  if (!el.hasAttribute?.('target')) return;
  if (node.nodeName === 'A') {
    el.setAttribute('target', '_blank');
    el.setAttribute('rel', 'noopener noreferrer');
  } else {
    // target 은 링크에만 허용 (form 등에 붙은 target 은 제거)
    el.removeAttribute('target');
  }
});

const CONFIG = {
  ADD_TAGS: ['iframe'],
  ADD_ATTR: ['allow', 'allowfullscreen', 'frameborder', 'target'],
};

export function sanitizeHtml(html: string): string {
  return purify.sanitize(html, CONFIG);
}
