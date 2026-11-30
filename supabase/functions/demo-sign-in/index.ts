// POST /functions/v1/demo-sign-in — STAGING ONLY (ADR-0020, risk R-66).
//
// A tester types the e-mail of an existing synthetic seed account into the staging web preview and receives a real
// Supabase session for that account, without an e-mail code. Nothing is impersonated client-side and no session is
// forged: Auth itself issues the session through its documented server-side path (admin generateLink → verifyOtp with
// the token hash), so the custom_access_token hook (password ban, session limits — ADR-0019), RLS, grants and MFA for
// the admin app apply exactly as after a code. The session is AAL1, like a code sign-in: management still needs TOTP.
//
// Guards, each one alone sufficient to refuse (fail closed, in this order):
//   1. function secret DEMO_SIGN_IN must hold the exact flag value — otherwise 404, as if the function did not exist;
//   2. SUPABASE_URL must be the staging project (or the local stack) — a production project can never run this;
//   3. DEMO_SIGN_IN_ORIGINS: exact origin(s) of the staging web preview; any other Origin (or none) → 403;
//   4. the address must be on the allow-list generated from the seed inventory (accounts.ts);
//   5. the database gate (api.demo_sign_in_gate): synthetic domain, existing confirmed user, active role today,
//      durable rate limits and an audit row for every attempt;
//   6. the issued session must belong to the user the gate approved.
// The secret key stays inside this function: it never reaches the response, a log line or the browser.
import { createClient } from '@supabase/supabase-js';
import {
  demoClientKey,
  demoSignInEnvironment,
  isAllowedOrigin,
  isDemoAccount,
  zDemoSignInInput,
} from '../../../packages/validation/src/demoSignIn.ts';
import { serviceClient } from '../_shared/clients.ts';
import { DEMO_ACCOUNTS } from './accounts.ts';

const FN = 'demo-sign-in';

/** Codes from the central catalog (packages/validation/src/errors.ts); kept local so the function has few imports. */
type DemoErrorCode = 'PERMISSION_DENIED' | 'METHOD_NOT_ALLOWED' | 'VALIDATION_FAILED' | 'RATE_LIMITED' | 'DEMO_SIGN_IN_REFUSED' | 'INTERNAL';

/** Same rules as _shared/http.ts: caller's correlation id only in the audit format; logs carry ids and codes only. */
function correlationIdOf(req: Request): string {
  const given = req.headers.get('x-correlation-id') ?? '';
  return /^[A-Za-z0-9._-]{8,64}$/.test(given) ? given : crypto.randomUUID();
}
function log(correlationId: string, outcome: string, extra: Record<string, unknown> = {}): void {
  console.log(JSON.stringify({ fn: FN, correlationId, outcome, ...extra }));
}

function publishableKey(): string {
  const json = Deno.env.get('SUPABASE_PUBLISHABLE_KEYS');
  if (json) {
    try {
      const key = (JSON.parse(json) as Record<string, unknown>).default;
      if (typeof key === 'string' && key) return key;
    } catch {
      // fall through
    }
  }
  return Deno.env.get('SUPABASE_PUBLISHABLE_KEY') ?? Deno.env.get('SUPABASE_ANON_KEY')!;
}

Deno.serve(async (req) => {
  const correlationId = correlationIdOf(req);
  const env = demoSignInEnvironment({
    flag: Deno.env.get('DEMO_SIGN_IN'),
    supabaseUrl: Deno.env.get('SUPABASE_URL'),
    origins: Deno.env.get('DEMO_SIGN_IN_ORIGINS'),
  });
  if (!env.enabled) {
    log(correlationId, 'disabled', { reason: env.reason });
    return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }

  const origin = req.headers.get('origin');
  const originOk = isAllowedOrigin(origin, env.origins);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    Vary: 'Origin',
    ...(originOk
      ? {
          'Access-Control-Allow-Origin': origin!,
          'Access-Control-Allow-Headers': 'content-type, x-correlation-id',
          'Access-Control-Allow-Methods': 'POST, OPTIONS',
          'Access-Control-Max-Age': '600',
        }
      : {}),
  };
  const fail = (code: DemoErrorCode, status: number) =>
    new Response(JSON.stringify({ error: { code, message: `errors.${code}`, correlationId } }), { status, headers });

  if (req.method === 'OPTIONS') return new Response(null, { status: originOk ? 204 : 403, headers });
  if (!originOk) {
    log(correlationId, 'denied', { reason: 'ORIGIN' });
    return fail('PERMISSION_DENIED', 403);
  }
  if (req.method !== 'POST') return fail('METHOD_NOT_ALLOWED', 405);
  if (Number(req.headers.get('content-length') ?? '0') > 1024) return fail('VALIDATION_FAILED', 400);

  let body: unknown;
  try {
    body = JSON.parse((await req.text()).slice(0, 1024));
  } catch {
    return fail('VALIDATION_FAILED', 400);
  }
  const parsed = zDemoSignInInput.safeParse(body);
  if (!parsed.success) return fail('VALIDATION_FAILED', 400);
  const email = parsed.data.email;

  const admin = serviceClient({ correlationId });
  const client = await demoClientKey(req.headers.get('x-forwarded-for'), new Date().toISOString().slice(0, 10));
  const { data: gate, error: gateErr } = await admin
    .schema('api')
    .rpc('demo_sign_in_gate', { p_email: email, p_allowlisted: isDemoAccount(email, DEMO_ACCOUNTS), p_client: client })
    .single<{ decision: 'allowed' | 'refused' | 'rate_limited'; user_id: string | null }>();
  if (gateErr || !gate) {
    log(correlationId, 'error', { stage: 'gate', reason: gateErr?.code });
    return fail('INTERNAL', 500);
  }
  if (gate.decision === 'rate_limited') {
    log(correlationId, 'denied', { reason: 'RATE_LIMITED' });
    return fail('RATE_LIMITED', 429);
  }
  if (gate.decision !== 'allowed' || !gate.user_id) {
    log(correlationId, 'denied', { reason: 'REFUSED' });
    return fail('DEMO_SIGN_IN_REFUSED', 403);
  }

  // Auth mints a one-time token for the EXISTING user (the gate proved it exists, so nothing is created); no e-mail
  // is sent. The token never leaves this function: it is exchanged for a session right away.
  const link = await admin.auth.admin.generateLink({ type: 'magiclink', email });
  const tokenHash = link.data?.properties?.hashed_token;
  if (link.error || !tokenHash || link.data.user?.id !== gate.user_id) {
    log(correlationId, 'error', { stage: 'generate_link', reason: link.error?.code });
    return fail('INTERNAL', 500);
  }
  const auth = createClient(Deno.env.get('SUPABASE_URL')!, publishableKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: verified, error: verifyErr } = await auth.auth.verifyOtp({ token_hash: tokenHash, type: 'magiclink' });
  const session = verified?.session;
  if (verifyErr || !session || session.user.id !== gate.user_id) {
    // The hook refusing a token (e.g. session limits) lands here as well — no session is returned.
    log(correlationId, 'error', { stage: 'verify', reason: verifyErr?.code });
    return fail('INTERNAL', 500);
  }

  log(correlationId, 'success', { userId: gate.user_id });
  return new Response(
    JSON.stringify({
      access_token: session.access_token,
      refresh_token: session.refresh_token,
      expires_in: session.expires_in,
      expires_at: session.expires_at,
      token_type: session.token_type,
    }),
    { status: 200, headers },
  );
});
