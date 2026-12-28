import '@fontsource/andika/400.css';
import '@fontsource/andika/700.css';
import '@fontsource/shantell-sans/500.css';
import '@fontsource/shantell-sans/700.css';
import '@fontsource/shantell-sans/800.css';
import './styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { I18nProvider } from './i18n.tsx';

const root = document.getElementById('root');
if (!root) throw new Error('index.html has no #root element.');

createRoot(root).render(
  <StrictMode>
    <I18nProvider>
      <App />
    </I18nProvider>
  </StrictMode>,
);
