// design-template code, don't change this file.
import './app';
import * as React from 'react';
import { createRoot } from 'react-dom/client';

// Keep ownership on the container, including when this helper is bundled twice.
const pageRootKey = Symbol.for('irise.prototype.page-root');
type PageRootElement = HTMLElement & {
  [pageRootKey]?: { root: ReturnType<typeof createRoot> };
};

export function initPage(PageComponent: any) {
  const renderPage = () => {
    const rootElement = document.getElementById('root') as PageRootElement | null;
    if (!rootElement) {
      console.error('Root element not found');
      return;
    }
    const mounted = rootElement[pageRootKey] ??= {
      root: createRoot(rootElement),
    };
    mounted.root.render(React.createElement(PageComponent));
  };

  if (typeof window !== 'undefined' && window.App) {
    window.App.renderCurrentPage = renderPage;
    window.App.initPage();
  } else {
    console.error('window.App is not available');
  }
}
