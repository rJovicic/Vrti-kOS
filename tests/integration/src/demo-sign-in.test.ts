// ADR-0020 / R-66: staging-only demo sign-in through the `demo-sign-in` Edge Function, against the local stack (real
// GoTrue, PostgREST with RLS, the custom_access_token hook). The function runs locally because the local stack counts
// as an allowed project (packages/validation/src/demoSignIn.ts); "disabled outside staging" is proven by the unit
// tests of that guard. Each request carries its own X-Forwarded-For so the per-client limit does not couple the tests.
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import { anonClient, claims, service, stack } from './helpers.ts';

const FN = `${stack.API_URL}/functions/v1/demo-sign-in`;
const ORIGIN = 'http://localhost:8090';
const DB_URL = process.env.DB_URL ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const sql = (text: string) => spawnSync('psql', [DB_URL, '-v', 'ON_ERROR_STOP=1', '-qAt', '-c', text], { encoding: 'utf8' }).stdout.trim();
const ip = () => `198.51.100.${Math.floor(Math.random() * 250) + 1}, 10.0.0.${Math.floor(Math.random() * 250)}`;

type Tokens = { access_token: string; refresh_token: string; expires_in: number; expires_at: number; token_type: string };

async function call(body: unknown, init: { origin?: string | null; method?: string; raw?: string } = {}): Promise<Response> {
  const headers: Record<string, string> = { 'content-type': 'application/json', 'x-forwarded-for': ip() };
  const origin = init.origin === undefined ? ORIGIN : init.origin;
  if (origin) headers.origin = origin;
  return fetch(FN, { method: init.method ?? 'POST', headers, body: init.method === 'GET' || init.method === 'OPTIONS' ? undefined : (init.raw ?? JSON.stringify(body)) });
}

async function demoSignIn(email: string): Promise<{ client: SupabaseClient; tokens: Tokens }> {
  const res = await call({ email });
  expect(res.status, `demo sign-in of ${email}`).toBe(200);
  const tokens = (await res.json()) as Tokens;
  const client = createClient(stack.API_URL, stack.PUBLISHABLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await client.auth.setSession({ access_token: tokens.access_token, refresh_token: tokens.refresh_token });
  expect(error).toBeNull();
  return { client, tokens };
}

const orgId = async (slug: string) => (await service.from('organizations').select('id').eq('slug', slug).single().throwOnError()).data!.id as string;
const userCount = (email: string) => Number(sql(`select count(*) from auth.users where lower(email) = lower('${email.replaceAll("'", "''")}')`));
const refreshWorks = async (refreshToken: string) => !(await anonClient().auth.refreshSession({ refresh_token: refreshToken })).error;

describe('demo sign-in (staging only): allowed account', () => {
  it('returns a real Auth session for that seed account only — RLS limits it to its own kindergarten', async () => {
    const email = 'roditelj.beta.3@demo.vrtic.test';
    const { client, tokens } = await demoSignIn(email);
    const c = claims(tokens.access_token);
    expect(c.aal).toBe('aal1'); // same assurance as an e-mail code — never AAL2
    expect(c.session_id).toBeTruthy();
    const { data: user } = await client.auth.getUser();
    expect(user.user?.email).toBe(email);
    expect(Object.keys(tokens).sort()).toEqual(['access_token', 'expires_at', 'expires_in', 'refresh_token', 'token_type']);

    const alfa = await orgId('alfa-demo');
    const beta = await orgId('beta-demo');
    const { data: own } = await client.from('children').select('id, organization_id');
    expect(own!.length).toBeGreaterThan(0);
    expect(own!.every((ch) => ch.organization_id === beta)).toBe(true);
    const { data: other } = await client.from('children').select('id').eq('organization_id', alfa);
    expect(other).toEqual([]); // another kindergarten is invisible (RLS)
    const { data: groups } = await client.from('groups').select('id').eq('organization_id', alfa);
    expect(groups).toEqual([]);
  }, 60_000);

  it('session limits apply: the hook froze the guardian limits (30 days / 14 days) for this session', async () => {
    const { tokens } = await demoSignIn('roditelj.beta.4@demo.vrtic.test');
    const sid = claims(tokens.access_token).session_id as string;
    expect(sql(`select role_class || ' ' || max_age || ' ' || idle_timeout from auth_hooks.session_limits where session_id = '${sid}'`)).toBe('guardian 30 days 14 days');
  }, 60_000);

  it('educator of Alfa: cannot record attendance for a Beta child (cross-kindergarten write refused)', async () => {
    const { client } = await demoSignIn('odgojitelj.alfa.2@demo.vrtic.test');
    const beta = await orgId('beta-demo');
    const { data: betaChild } = await service.from('children').select('id').eq('organization_id', beta).limit(1).single().throwOnError();
    const { error } = await client.schema('api').rpc('record_attendance', { p_child_id: betaChild!.id, p_kind: 'check_in', p_idempotency_key: randomUUID() });
    expect(error).not.toBeNull();
    const { data: seen } = await client.from('children').select('id').eq('organization_id', beta);
    expect(seen).toEqual([]);
  }, 60_000);

  it('manager: demo sign-in gives AAL1 only — writes that need MFA are still refused (MFA not bypassed)', async () => {
    const { client, tokens } = await demoSignIn('uprava.beta@demo.vrtic.test');
    expect(claims(tokens.access_token).aal).toBe('aal1');
    const beta = await orgId('beta-demo');
    const { data: group } = await service.from('groups').select('id').eq('organization_id', beta).limit(1).single().throwOnError();
    const { data: m } = await service.from('memberships').select('id').eq('organization_id', beta).eq('role', 'educator').limit(1).single().throwOnError();
    const { error } = await client.from('staff_assignments').insert({ organization_id: beta, membership_id: m!.id, group_id: group!.id, valid_during: '[2030-01-01,)' });
    expect(error).not.toBeNull();
  }, 60_000);

  it('sign-out ends that session only; sign-out on all devices ends every session of the account', async () => {
    const email = 'roditelj.beta.5@demo.vrtic.test';
    const a = await demoSignIn(email);
    const b = await demoSignIn(email);
    const bRefresh = b.tokens.refresh_token;
    await a.client.auth.signOut({ scope: 'local' });
    expect(await refreshWorks(a.tokens.refresh_token)).toBe(false);
    const { data: bNow } = await b.client.auth.refreshSession({ refresh_token: bRefresh });
    expect(bNow.session).not.toBeNull();
    const c = await demoSignIn(email);
    await c.client.auth.signOut({ scope: 'global' });
    expect(await refreshWorks(bNow.session!.refresh_token)).toBe(false);
    expect(await refreshWorks(c.tokens.refresh_token)).toBe(false);
  }, 60_000);

  it('audits every sign-in without the typed address', async () => {
    const rows = Number(sql(`select count(*) from audit.audit_events where action = 'auth.demo_sign_in' and outcome = 'success'`));
    expect(rows).toBeGreaterThanOrEqual(5);
    expect(Number(sql(`select count(*) from audit.audit_events where action = 'auth.demo_sign_in' and details::text like '%@%'`))).toBe(0);
  });
});

describe('demo sign-in: refusals (no account is created, nothing is revealed)', () => {
  it('an address that does not exist is refused and not created', async () => {
    const email = `nepostoji.${randomUUID().slice(0, 6)}@demo.vrtic.test`;
    const res = await call({ email });
    expect(res.status).toBe(403);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe('DEMO_SIGN_IN_REFUSED');
    expect(userCount(email)).toBe(0);
  });

  it('an existing synthetic account outside the seed allow-list is refused (domain alone is not enough)', async () => {
    const email = `izvan.liste.${randomUUID().slice(0, 6)}@demo.vrtic.test`;
    const created = await service.auth.admin.createUser({ email, email_confirm: true });
    const id = created.data.user!.id;
    await service.from('profiles').insert({ id, first_name: 'Izvan', last_name: 'Liste' }).throwOnError();
    await service.from('memberships').insert({ organization_id: await orgId('alfa-demo'), profile_id: id, role: 'educator', valid_during: '[2026-01-01,)' }).throwOnError();
    const res = await call({ email });
    expect(res.status).toBe(403);
    expect(Number(sql(`select count(*) from auth.sessions where user_id = '${id}'`))).toBe(0);
  });

  it('the platform admin (no kindergarten role) and real-looking domains are refused', async () => {
    for (const email of ['platforma@demo.vrtic.test', 'ravnateljica@vrtic-primjer.hr', 'roditelj.alfa.1@demo.vrtic.test.evil.example']) {
      expect((await call({ email })).status, email).toBe(403);
    }
    expect(userCount('ravnateljica@vrtic-primjer.hr')).toBe(0);
  });

  it('refusals and successes have the same shape apart from the code (no account details)', async () => {
    const res = await call({ email: 'nepostoji@demo.vrtic.test' });
    const body = (await res.json()) as Record<string, unknown>;
    expect(Object.keys(body)).toEqual(['error']);
    expect(Object.keys(body.error as object).sort()).toEqual(['code', 'correlationId', 'message']);
    expect(JSON.stringify(body)).not.toMatch(/user_?id|"id"|@/i);
  });
});

describe('demo sign-in: abuse', () => {
  it('only the exact staging web origin may call it (CORS and server-side check)', async () => {
    expect((await call({ email: 'roditelj.beta.6@demo.vrtic.test' }, { origin: null })).status).toBe(403);
    for (const origin of ['https://evil.example', 'http://localhost:3000', 'http://localhost:8090.evil.example', 'null']) {
      const res = await call({ email: 'roditelj.beta.6@demo.vrtic.test' }, { origin });
      expect(res.status, origin).toBe(403);
      // The function never reflects a foreign origin. (The LOCAL gateway adds `*` to every function response; the hosted
      // check is in docs/architecture/mobile-web-staging.md §7. The server-side 403 is the guard, not CORS.)
      expect(res.headers.get('access-control-allow-origin'), origin).not.toBe(origin);
    }
    const pre = await call(null, { method: 'OPTIONS' });
    expect(pre.status).toBe(204);
    expect([ORIGIN, '*']).toContain(pre.headers.get('access-control-allow-origin')); // local gateway rewrites it to *
    expect(pre.headers.get('access-control-allow-methods')).toBe('POST, OPTIONS');
    const evilPre = await call(null, { method: 'OPTIONS', origin: 'https://evil.example' });
    expect(evilPre.status).toBe(403);
    expect(evilPre.headers.get('access-control-allow-origin')).not.toBe('https://evil.example');
  });

  it('refuses other methods, malformed and oversized bodies, extra fields (no role can be chosen)', async () => {
    expect((await call(null, { method: 'GET' })).status).toBe(405);
    expect((await call(null, { raw: '{not json' })).status).toBe(400);
    expect((await call({ email: 'roditelj.beta.6@demo.vrtic.test', role: 'org_admin' })).status).toBe(400);
    expect((await call({ email: 'roditelj.beta.6@demo.vrtic.test', user_id: randomUUID() })).status).toBe(400);
    expect((await call(null, { raw: JSON.stringify({ email: `${'a'.repeat(2000)}@demo.vrtic.test` }) })).status).toBe(400);
    expect((await call({ email: "x'; drop table auth.users; --@demo.vrtic.test" })).status).toBe(400);
  });

  it('the response never carries a secret key, a reusable sign-in token or another user', async () => {
    const res = await call({ email: 'roditelj.beta.6@demo.vrtic.test' });
    const text = await res.text();
    expect(text).not.toMatch(/sb_secret_|service_role|hashed_token|email_otp|action_link/);
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it('rate limit: one account gets at most 10 demo sign-ins per 10 minutes', async () => {
    // Repeatable within one window: earlier runs' sign-ins of this account count too.
    const email = 'odgojitelj.beta.2@demo.vrtic.test';
    const successes = () =>
      Number(sql(`select count(*) from audit.audit_events a join auth.users u on u.id = a.target_id
                  where a.action = 'auth.demo_sign_in' and a.outcome = 'success' and u.email = '${email}'
                    and a.occurred_at > now() - interval '10 minutes'`));
    const statuses: number[] = [];
    for (let i = successes(); i <= 10; i++) statuses.push((await call({ email })).status);
    expect(statuses.slice(0, -1).every((s) => s === 200)).toBe(true);
    expect(statuses.at(-1)).toBe(429);
    expect(successes()).toBe(10);
  }, 90_000);
});
