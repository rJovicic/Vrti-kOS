import { describe, expect, it } from 'vitest';
import {
  DEMO_SIGN_IN_FLAG,
  DEMO_SIGN_IN_STAGING_REF,
  demoClientKey,
  demoSignInEnvironment,
  isAllowedOrigin,
  isDemoAccount,
  isDemoSignInProject,
  parseOrigins,
  zDemoSignInInput,
} from './demoSignIn.ts';

const STAGING = `https://${DEMO_SIGN_IN_STAGING_REF}.supabase.co`;
const WEB = 'https://mobile-web-staging-ba0c5e13.up.railway.app';

describe('demo sign-in environment guard (ADR-0020) — disabled outside staging', () => {
  it('is on only with the exact flag, the staging project and an origin', () => {
    expect(demoSignInEnvironment({ flag: DEMO_SIGN_IN_FLAG, supabaseUrl: STAGING, origins: WEB })).toEqual({ enabled: true, origins: [WEB] });
  });

  it('is off without the flag or with a look-alike value', () => {
    for (const flag of [undefined, null, '', 'true', '1', 'enabled', `${DEMO_SIGN_IN_FLAG} `, DEMO_SIGN_IN_FLAG.toUpperCase()]) {
      expect(demoSignInEnvironment({ flag, supabaseUrl: STAGING, origins: WEB })).toEqual({ enabled: false, reason: 'FLAG_OFF' });
    }
  });

  it('is off on any hosted project other than staging, even with the flag (a production project can never run it)', () => {
    for (const supabaseUrl of [
      'https://abcdefghijklmnopqrst.supabase.co',
      `https://${DEMO_SIGN_IN_STAGING_REF}.supabase.co.evil.example`,
      `https://evil.example/${DEMO_SIGN_IN_STAGING_REF}.supabase.co`,
      `http://${DEMO_SIGN_IN_STAGING_REF}.supabase.co`,
      `https://${DEMO_SIGN_IN_STAGING_REF}.supabase.co:8443`,
      `https://x${DEMO_SIGN_IN_STAGING_REF}.supabase.co`,
      'https://api.vrticos.hr',
      'not a url',
      '',
      undefined,
    ]) {
      expect(demoSignInEnvironment({ flag: DEMO_SIGN_IN_FLAG, supabaseUrl, origins: WEB }), String(supabaseUrl)).toEqual({ enabled: false, reason: 'PROJECT_NOT_ALLOWED' });
    }
  });

  it('accepts the local stack (tests, CI) over plain HTTP only for local hosts', () => {
    expect(isDemoSignInProject('http://kong:8000')).toBe(true);
    expect(isDemoSignInProject('http://127.0.0.1:54321')).toBe(true);
    expect(isDemoSignInProject('http://localhost:54321')).toBe(true);
    expect(isDemoSignInProject('http://kong.evil.example:8000')).toBe(false);
    expect(isDemoSignInProject('https://kong:8000')).toBe(false);
  });

  it('is off without a valid origin', () => {
    expect(demoSignInEnvironment({ flag: DEMO_SIGN_IN_FLAG, supabaseUrl: STAGING, origins: '' })).toEqual({ enabled: false, reason: 'NO_ORIGINS' });
    expect(demoSignInEnvironment({ flag: DEMO_SIGN_IN_FLAG, supabaseUrl: STAGING, origins: '*' })).toEqual({ enabled: false, reason: 'NO_ORIGINS' });
  });
});

describe('origin allow-list', () => {
  it('keeps exact HTTPS origins and local HTTP only', () => {
    expect(parseOrigins(`${WEB}, http://localhost:8090 ,https://*.up.railway.app,http://evil.example,${WEB}/path,https://user@x.example`)).toEqual([
      WEB,
      'http://localhost:8090',
    ]);
  });

  it('tolerates how a value is pasted into a dashboard (quotes, one trailing slash, spaces), not what it means', () => {
    expect(parseOrigins(`"${WEB}/"`)).toEqual([WEB]);
    expect(parseOrigins(` '${WEB}' `)).toEqual([WEB]);
    expect(parseOrigins(`${WEB}/ http://localhost:8090`)).toEqual([WEB, 'http://localhost:8090']);
    expect(parseOrigins(`${WEB}//`)).toEqual([]);
    expect(parseOrigins(`${WEB}/x/`)).toEqual([]);
    expect(parseOrigins(`http://mobile-web-staging-ba0c5e13.up.railway.app/`)).toEqual([]);
  });

  it('matches the Origin header exactly', () => {
    const allowed = [WEB];
    expect(isAllowedOrigin(WEB, allowed)).toBe(true);
    for (const o of [null, undefined, '', 'null', `${WEB}/`, WEB.toUpperCase(), 'https://mobile-web-staging-ba0c5e13.up.railway.app.evil.example', 'https://admin-staging-7d208881.up.railway.app']) {
      expect(isAllowedOrigin(o, allowed), String(o)).toBe(false);
    }
  });
});

describe('request body and allow-list', () => {
  it('normalises the address and refuses anything else', () => {
    expect(zDemoSignInInput.parse({ email: '  Odgojitelj.Alfa.1@Demo.Vrtic.Test ' })).toEqual({ email: 'odgojitelj.alfa.1@demo.vrtic.test' });
    for (const body of [{}, { email: '' }, { email: 'x' }, { email: 'a@b.c', role: 'org_admin' }, { email: `${'a'.repeat(250)}@demo.vrtic.test` }, { email: ['a@b.co'] }, null, 'a@b.co']) {
      expect(zDemoSignInInput.safeParse(body).success, JSON.stringify(body)).toBe(false);
    }
  });

  it('uses the exact allow-list — the synthetic domain alone is not enough', () => {
    const accounts = ['odgojitelj.alfa.1@demo.vrtic.test'];
    expect(isDemoAccount('odgojitelj.alfa.1@demo.vrtic.test', accounts)).toBe(true);
    expect(isDemoAccount('smoke.uprava@demo.vrtic.test', accounts)).toBe(false);
    expect(isDemoAccount('odgojitelj.alfa.1@demo.vrtic.test.evil.example', accounts)).toBe(false);
  });
});

describe('client key', () => {
  it('is a 32-hex hash of the first forwarded address and the day — never the address itself', async () => {
    const a = await demoClientKey('203.0.113.7, 10.0.0.1', '2026-11-30');
    expect(a).toMatch(/^[0-9a-f]{32}$/);
    expect(a).not.toContain('203');
    expect(await demoClientKey('203.0.113.7', '2026-11-30')).toBe(a);
    expect(await demoClientKey('203.0.113.7', '2026-12-01')).not.toBe(a);
    expect(await demoClientKey(null, '2026-11-30')).toMatch(/^[0-9a-f]{32}$/);
  });
});
