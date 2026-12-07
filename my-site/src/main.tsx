import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@/styles/global.css';
import App from '@/App';
import { reloadOnceForNewVersion } from '@/utils/chunkReload';

// 지연 로딩 페이지가 함께 받는 파일(공통 청크 · CSS)을 못 받았을 때 — 주로 새 배포 직후의 옛 탭.
// 한 번 새로고침하고, 방금 새로고침했는데 또 실패하면 그대로 두어 RouteErrorPage 가 안내한다.
window.addEventListener('vite:preloadError', (event) => {
  if (reloadOnceForNewVersion()) event.preventDefault();
});

const rootElement = document.getElementById('app');
if (!rootElement) throw new Error('Failed to find the root element');

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>
);
