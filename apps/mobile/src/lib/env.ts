/**
 * Public, non-secret configuration only (EXPO_PUBLIC_* is bundled into the app).
 * The service/secret key must never appear here (SR-SUP-04).
 */
export const env = {
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'http://127.0.0.1:54321',
  supabasePublishableKey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '',
  appEnv: process.env.EXPO_PUBLIC_APP_ENV ?? 'demo',
} as const;

// 'staging' runs on synthetic data only (Railway staging + vrticos-staging), so it carries the same marker (R-37).
export const isDemo = env.appEnv === 'demo' || env.appEnv === 'local' || env.appEnv === 'staging';

/**
 * ADR-0020 (staging only): e-mail-only sign-in of synthetic seed accounts through the `demo-sign-in` Edge Function.
 * Needs the explicit build flag AND a demo/staging/local environment; the web build only (the native pilot app always
 * signs in with an e-mail code). The server refuses on its own if it is not enabled there, so this flag only decides
 * which form is shown — it grants nothing.
 */
export const DEMO_SIGN_IN_BUILD_FLAG = 'enabled';
export const demoSignInRequested = process.env.EXPO_PUBLIC_DEMO_SIGN_IN === DEMO_SIGN_IN_BUILD_FLAG && isDemo;
