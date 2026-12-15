import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import { ThemeProvider } from './lib/theme'
import { PrivacyProvider } from './lib/privacy'
import { initI18n } from './i18n'
import { LanguageProvider } from './i18n/provider'
// IBM Plex, self-hosted (no font CDN). Latin, Latin Extended and Cyrillic cover all 8 UI languages.
import '@fontsource/ibm-plex-sans/latin-400.css'
import '@fontsource/ibm-plex-sans/latin-500.css'
import '@fontsource/ibm-plex-sans/latin-600.css'
import '@fontsource/ibm-plex-sans/latin-700.css'
import '@fontsource/ibm-plex-mono/latin-400.css'
import '@fontsource/ibm-plex-mono/latin-500.css'
import '@fontsource/ibm-plex-sans/latin-ext-400.css'
import '@fontsource/ibm-plex-sans/latin-ext-500.css'
import '@fontsource/ibm-plex-sans/latin-ext-600.css'
import '@fontsource/ibm-plex-sans/latin-ext-700.css'
import '@fontsource/ibm-plex-mono/latin-ext-400.css'
import '@fontsource/ibm-plex-mono/latin-ext-500.css'
import '@fontsource/ibm-plex-sans/cyrillic-400.css'
import '@fontsource/ibm-plex-sans/cyrillic-500.css'
import '@fontsource/ibm-plex-sans/cyrillic-600.css'
import '@fontsource/ibm-plex-sans/cyrillic-700.css'
import '@fontsource/ibm-plex-mono/cyrillic-400.css'
import '@fontsource/ibm-plex-mono/cyrillic-500.css'
import './index.css'

async function boot() {
  // Public demo build only (npm run build:demo): /api answered in the browser by PGlite. Dropped from the normal build.
  const demo = __DEMO__ ? await import('./demo') : null;
  demo?.installDemoApi();

  // The UI language must be loaded before the first render (one chunk per language).
  await initI18n();
  createRoot(document.getElementById("root")!).render(
    <ThemeProvider>
      <LanguageProvider>
        <PrivacyProvider>
          {demo && <demo.DemoBanner />}
          <App />
        </PrivacyProvider>
      </LanguageProvider>
    </ThemeProvider>,
  );
}
boot();

