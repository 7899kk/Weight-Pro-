// =============================================================================
// Built-in AI keys — injected at APK build time (no key lives in the source)
// =============================================================================
// The APK is a static export: there is no server, so the app calls the AI
// providers directly from the device. To make AI work out of the box, a key
// can be baked into the bundle at build time with GitHub Actions secrets:
//
//   Repo secret BUILTIN_GROQ_API_KEY        -> NEXT_PUBLIC_BUILTIN_GROQ_API_KEY
//   Repo secret BUILTIN_GEMINI_API_KEY      -> NEXT_PUBLIC_BUILTIN_GEMINI_API_KEY
//   Repo secret BUILTIN_OPENROUTER_API_KEY  -> NEXT_PUBLIC_BUILTIN_OPENROUTER_API_KEY
//
// The APK build also bakes the keys into public/wp-ai-bridge.js (see
// android/make-export.sh). Keys entered by the user in Settings -> AI Keys
// always take priority over the built-in ones.
// =============================================================================

export const BUILTIN_GROQ_API_KEY = (process.env.NEXT_PUBLIC_BUILTIN_GROQ_API_KEY || '').trim();
export const BUILTIN_GEMINI_API_KEY = (process.env.NEXT_PUBLIC_BUILTIN_GEMINI_API_KEY || '').trim();
export const BUILTIN_OPENROUTER_API_KEY = (process.env.NEXT_PUBLIC_BUILTIN_OPENROUTER_API_KEY || '').trim();

export const BUILTIN_API_KEYS = {
  groqApiKey: BUILTIN_GROQ_API_KEY,
  geminiApiKey: BUILTIN_GEMINI_API_KEY,
  openRouterApiKey: BUILTIN_OPENROUTER_API_KEY,
};

export function hasBuiltinKey(): boolean {
  return Boolean(BUILTIN_GROQ_API_KEY || BUILTIN_GEMINI_API_KEY || BUILTIN_OPENROUTER_API_KEY);
}

export function builtinKeyFor(provider: 'groq' | 'gemini' | 'openrouter'): string {
  if (provider === 'groq') return BUILTIN_GROQ_API_KEY;
  if (provider === 'gemini') return BUILTIN_GEMINI_API_KEY;
  return BUILTIN_OPENROUTER_API_KEY;
}

/** Short masked form for showing in the UI (never show a full key). */
export function maskKey(key: string): string {
  if (!key) return '';
  if (key.length <= 10) return '\u2022'.repeat(key.length);
  return `${key.slice(0, 4)}\u2026${key.slice(-4)}`;
}
