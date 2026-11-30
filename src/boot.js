const loading = document.getElementById('loading');
const title = loading?.querySelector('.loadingText');
const detail = document.getElementById('loadingDetail');
const retry = document.getElementById('loadingRetry');

const isChinese = () => localStorage.getItem('as_lang') === 'zh';
const copy = {
  en: {
    slow: 'Still getting the animals ready…',
    title: 'This device cannot start the 3D game',
    webgl: '3D graphics are unavailable. Try updating your browser, turning off battery saver, or using another device.',
    other: 'Something went wrong while loading. Check your connection and try again.',
    retry: 'Try again',
  },
  zh: {
    slow: '小动物们还在准备中……',
    title: '这台设备暂时无法启动 3D 游戏',
    webgl: '浏览器无法使用 3D 图形。请尝试更新浏览器、关闭省电模式，或换一台设备。',
    other: '游戏加载时出了点问题。请检查网络后重试。',
    retry: '重新尝试',
  },
};

function showStartupError(error) {
  const c = copy[isChinese() ? 'zh' : 'en'];
  const message = String(error?.message || error || '');
  const webgl = /webgl|graphics context/i.test(message);
  if (title) title.textContent = `⚠️ ${c.title}`;
  if (detail) detail.textContent = webgl ? c.webgl : c.other;
  if (retry) {
    retry.textContent = c.retry;
    retry.classList.remove('hidden');
  }
  loading?.classList.add('loadingError');
  console.error('Game startup failed:', error);
}

retry?.addEventListener('click', () => location.reload());

const slowTimer = setTimeout(() => {
  if (!loading?.classList.contains('hidden') && detail) {
    detail.textContent = copy[isChinese() ? 'zh' : 'en'].slow;
  }
}, 8000);

import('./main.js').catch(showStartupError).finally(() => clearTimeout(slowTimer));
