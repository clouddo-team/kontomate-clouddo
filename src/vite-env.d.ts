/// <reference types="vite/client" />

/** Build time, Sofia, as ddmmyyyyhhmm. Set by `define` in vite.config.ts. */
declare const __BUILD_ID__: string;

interface ImportMetaEnv {
  readonly VITE_API_TIMEOUT?: string;
  readonly VITE_DEBUG_MODE?: string;
  /** "true" shows the voice-message button (needs speech-to-text, not available yet). */
  readonly VITE_VOICE_INPUT?: string;
}

/** True only in the public demo build (vite --mode demo, npm run build:demo): /api is answered in the browser. */
declare const __DEMO__: boolean;
declare const __APP_VERSION__: string;
