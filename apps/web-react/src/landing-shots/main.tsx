// Dev-only entry for landing-shots.html (see scripts/landing-shots.mjs).
import { createRoot } from 'react-dom/client';
import { Toaster } from 'sonner';
import { initTheme } from '@/lib/theme';
import { lang, t } from '@/i18n';
import '@/index.css';
import { Scene } from './scenes';

initTheme();
document.documentElement.lang = lang === 'en' ? 'en' : 'pt-PT';

const scene = location.hash.replace(/^#/, '') || 'hero';
const rootEl = document.getElementById('root');
if (!rootEl) throw new Error('Root element #root not found');

createRoot(rootEl).render(
  <>
    <Scene name={scene} />
    {/* Same toaster config as App.tsx so captured toasts look identical. */}
    <Toaster
      richColors
      position="top-center"
      closeButton
      toastOptions={{ closeButtonAriaLabel: t('common.close') }}
    />
  </>,
);
