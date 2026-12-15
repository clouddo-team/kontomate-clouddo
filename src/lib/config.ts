/**
 * Application configuration. The app talks only to its own local server (server/routes.ts), or in the public
 * demo to the in-browser backend (src/demo). Secrets never reach the browser.
 */

// API routes on the local server. Add one entry per new /api/* route (server/routes.ts).
export const apiRoutes = {
  finance: '/api/finance',
  assistant: '/api/assistant',
  transcribe: '/api/transcribe',
  importExtract: '/api/import-extract',
  categorize: '/api/categorize',
  dataDelete: '/api/data-delete',
  backup: '/api/backup',
  update: '/api/update',
  lock: '/api/lock',
  ai: '/api/ai',
  connections: '/api/connections',
  mcp: '/api/mcp',
};

// API Configuration — non-sensitive, safe defaults
// Uses static import.meta.env access so Vite can tree-shake unused VITE_* vars.
export const apiConfig = {
  timeout: parseInt(import.meta.env.VITE_API_TIMEOUT || '30000', 10),
  debugMode: import.meta.env.VITE_DEBUG_MODE === 'true',
};

// Voice messages need speech-to-text with the user's own key: off until that exists (VITE_VOICE_INPUT=true).
export const features = {
  voiceInput: import.meta.env.VITE_VOICE_INPUT === 'true',
};

export const config = {
  api: apiConfig,
  routes: apiRoutes,
  features,
};
