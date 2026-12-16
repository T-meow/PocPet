import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './ui/App';
import './styles/index.css';
import { appearancePalette, readAppearance } from './ui/appearance';
import { startLocalTestSession } from './platform/saveStorage';

Object.entries(appearancePalette(readAppearance())).forEach(([key, value]) => document.documentElement.style.setProperty(key, value));

const container = document.getElementById('root')!;
const root = ReactDOM.createRoot(container);
const render = () => root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

const session = __POCPET_PLAYTEST__ && startLocalTestSession();
if (__POCPET_PLAYTEST__ && session) {
  const stop = () => {
    if (session.stopped) return;
    session.stop();
    root.unmount();
    container.textContent = '本次测试已结束，临时存档已清理。';
  };
  window.addEventListener('pagehide', stop, { once: true });
  window.addEventListener('pageshow', event => { if (event.persisted) window.location.reload(); });
  import.meta.hot?.on('vite:ws:disconnect', stop);
  void import('./platform/localTestSave')
    .then(({ prepareLocalTestSave }) => prepareLocalTestSave())
    .then(() => { if (!session.stopped) render(); })
    .catch(error => {
      if (!session.stopped) container.textContent = '全设施测试存档加载失败，请检查 docs/test-saves 下的基准文件。';
      console.error(error);
    });
} else {
  render();
}
