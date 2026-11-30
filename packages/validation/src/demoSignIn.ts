import { z } from 'zod';

/**
 * Staging-only demo sign-in (ADR-0020, risk R-66): pure guards shared by the `demo-sign-in` Edge Function and its
 * unit tests. Every guard fails closed. None of this is authorization: the session the function obtains is an ordinary
 * Auth session, so RLS, grants and the session-limit hook decide what the person can do, exactly as after a code.
 */

/** The only hosted Supabase project on which demo sign-in may ever run. Public (it is the staging API host). */
export const DEMO_SIGN_IN_STAGING_REF = 'hfwlfdgzgulbutnjttnq';

/** Hosts of the local stack (CLI Edge Runtime sees `kong`; tools see 127.0.0.1/localhost). */
const LOCAL_HOSTS = new Set(['kong', '127.0.0.1', 'localhost', 'host.docker.internal']);

/** The value the `DEMO_SIGN_IN` function secret must hold. Anything else (unset, "true", "1") keeps it off. */
export const DEMO_SIGN_IN_FLAG = 'enabled-staging-synthetic-only';

export type DemoSignInRefusal = 'FLAG_OFF' | 'PROJECT_NOT_ALLOWED' | 'NO_ORIGINS';

/**
 * Is demo sign-in switched on for this deployment? Requires the exact flag value AND a Supabase URL that is either the
 * staging project or the local stack. A production project can therefore never run it, even if the flag were copied.
 */
export function demoSignInEnvironment(env: { flag?: string | null; supabaseUrl?: string | null; origins?: string | null }):
  { enabled: true; origins: string[] } | { enabled: false; reason: DemoSignInRefusal } {
  if (env.flag !== DEMO_SIGN_IN_FLAG) return { enabled: false, reason: 'FLAG_OFF' };
  if (!isDemoSignInProject(env.supabaseUrl)) return { enabled: false, reason: 'PROJECT_NOT_ALLOWED' };
  const origins = parseOrigins(env.origins);
  if (origins.length === 0) return { enabled: false, reason: 'NO_ORIGINS' };
  return { enabled: true, origins };
}

export function isDemoSignInProject(supabaseUrl: string | null | undefined): boolean {
  if (!supabaseUrl) return false;
  let url: URL;
  try {
    url = new URL(supabaseUrl);
  } catch {
    return false;
  }
  if (url.protocol === 'https:' && url.hostname === `${DEMO_SIGN_IN_STAGING_REF}.supabase.co` && url.port === '') return true;
  return url.protocol === 'http:' && LOCAL_HOSTS.has(url.hostname);
}

/**
 * Exact origins only (scheme + host + port), no wildcards, no paths. A hosted origin must be HTTPS; plain HTTP is
 * accepted only for localhost (local stack and CI).
 */
export function parseOrigins(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const out: string[] = [];
  for (const part of raw.split(/[,\s]+/)) {
    // Forgiving about how the value was typed in a dashboard (quotes, one trailing slash), strict about what it means.
    const value = part.trim().replace(/^["']+|["']+$/g, '').replace(/\/$/, '');
    if (!value || value.includes('*')) continue;
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      continue;
    }
    if (url.origin !== value) continue; // path, credentials, query or fragment → refused
    const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
    if (url.protocol === 'https:' || (url.protocol === 'http:' && local)) out.push(value);
  }
  return out;
}

export function isAllowedOrigin(origin: string | null | undefined, allowed: readonly string[]): boolean {
  return !!origin && allowed.includes(origin);
}

/** Request body. The address is normalised the way Auth stores it (trimmed, lower case). */
export const zDemoSignInInput = z.strictObject({
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
});

/** Is this normalised address on the seed allow-list? (The database checks the synthetic domain again.) */
export function isDemoAccount(email: string, accounts: readonly string[]): boolean {
  return accounts.includes(email);
}

/**
 * Client key for the rate limit: the first address of X-Forwarded-For (Supabase's edge sets it), hashed with the day,
 * so the audit log never holds a network address. Best effort: the per-account and global limits do not depend on it.
 */
export async function demoClientKey(forwardedFor: string | null | undefined, day: string): Promise<string> {
  const ip = (forwardedFor ?? '').split(',')[0]?.trim() || 'unknown';
  const bytes = new TextEncoder().encode(`vrticos-demo-sign-in|${day}|${ip}`);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest).slice(0, 16), (b) => b.toString(16).padStart(2, '0')).join('');
}
