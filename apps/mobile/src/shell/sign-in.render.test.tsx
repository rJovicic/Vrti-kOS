// ADR-0020: the staging web preview's demo sign-in form. The server decides (allow-list, account, rate limit); the app
// only shows the form in a web build with the explicit flag, stores the session Auth issued, and says why it refused.
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { hr } from '@vrticos/i18n';
import '../lib/i18n';
import SignIn from '../app/sign-in';

const mockSetSession = jest.fn<(s: { access_token: string; refresh_token: string }) => Promise<{ error: null | Error }>>();
const mockSignInWithOtp = jest.fn(async () => ({ error: null }));
const mockReplace = jest.fn();
let mockDemo = true;

jest.mock('../lib/supabase', () => ({
  supabase: { auth: { setSession: (s: never) => mockSetSession(s), signInWithOtp: () => mockSignInWithOtp(), verifyOtp: jest.fn() } },
}));
jest.mock('../lib/deviceStore', () => ({ isWebBuild: true }));
jest.mock('../lib/env', () => ({
  env: { supabaseUrl: 'https://hfwlfdgzgulbutnjttnq.supabase.co', supabasePublishableKey: 'sb_publishable_test', appEnv: 'staging' },
  isDemo: true,
  get demoSignInRequested() {
    return mockDemo;
  },
}));
jest.mock('../lib/session', () => ({ useSession: () => ({ ended: null }) }));
jest.mock('expo-router', () => ({ router: { replace: (p: string) => mockReplace(p) } }));

const fetchMock = jest.fn<typeof fetch>();
globalThis.fetch = fetchMock as unknown as typeof fetch;
const reply = (status: number, body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status }));

async function renderSignIn() {
  await render(<SignIn />);
}

beforeEach(() => {
  jest.clearAllMocks();
  mockDemo = true;
  mockSetSession.mockResolvedValue({ error: null });
});

describe('demo sign-in (staging web preview only)', () => {
  it('shows a persistent warning that identity is not verified, and a way to the code sign-in', async () => {
    await renderSignIn();
    expect(screen.getByText(hr.auth.demoSignInWarningTitle)).toBeTruthy();
    expect(screen.getByText(hr.auth.demoSignInWarningBody)).toBeTruthy();
    expect(screen.getByRole('button', { name: hr.auth.demoSignIn })).toBeTruthy();
    expect(screen.getByRole('button', { name: hr.auth.useCodeInstead })).toBeTruthy();
    expect(screen.queryByText(hr.auth.sendCode)).toBeNull();
  });

  it('posts only the e-mail to the function, stores the issued session and opens the app', async () => {
    fetchMock.mockReturnValueOnce(reply(200, { access_token: 'a.b.c', refresh_token: 'r1', expires_in: 900, expires_at: 1, token_type: 'bearer' }));
    await renderSignIn();
    await fireEvent.changeText(screen.getByLabelText(hr.auth.email), '  Odgojitelj.Alfa.1@demo.vrtic.test ');
    await fireEvent.press(screen.getByRole('button', { name: hr.auth.demoSignIn }));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/'));
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://hfwlfdgzgulbutnjttnq.supabase.co/functions/v1/demo-sign-in');
    expect(JSON.parse(String(init!.body))).toEqual({ email: 'odgojitelj.alfa.1@demo.vrtic.test' });
    expect(JSON.stringify(init!.headers)).not.toMatch(/authorization|apikey|sb_secret/i);
    expect(mockSetSession).toHaveBeenCalledWith({ access_token: 'a.b.c', refresh_token: 'r1' });
    expect(mockSignInWithOtp).not.toHaveBeenCalled();
  });

  it('a refused address gets a calm explanation and no session', async () => {
    fetchMock.mockReturnValueOnce(reply(403, { error: { code: 'DEMO_SIGN_IN_REFUSED' } }));
    await renderSignIn();
    await fireEvent.changeText(screen.getByLabelText(hr.auth.email), 'netko@gmail.com');
    await fireEvent.press(screen.getByRole('button', { name: hr.auth.demoSignIn }));
    expect(await screen.findByText(hr.errors.DEMO_SIGN_IN_REFUSED)).toBeTruthy();
    expect(mockSetSession).not.toHaveBeenCalled();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('rate limiting is explained', async () => {
    fetchMock.mockReturnValueOnce(reply(429, { error: { code: 'RATE_LIMITED' } }));
    await renderSignIn();
    await fireEvent.changeText(screen.getByLabelText(hr.auth.email), 'roditelj.alfa.1@demo.vrtic.test');
    await fireEvent.press(screen.getByRole('button', { name: hr.auth.demoSignIn }));
    expect(await screen.findByText(hr.errors.RATE_LIMITED)).toBeTruthy();
  });

  it('when the server has it switched off (404), the code sign-in takes over', async () => {
    fetchMock.mockReturnValueOnce(Promise.resolve(new Response(null, { status: 404 })));
    await renderSignIn();
    await fireEvent.changeText(screen.getByLabelText(hr.auth.email), 'roditelj.alfa.1@demo.vrtic.test');
    await fireEvent.press(screen.getByRole('button', { name: hr.auth.demoSignIn }));
    expect(await screen.findByRole('button', { name: hr.auth.sendCode })).toBeTruthy();
    expect(screen.getByText(hr.auth.demoSignInUnavailable)).toBeTruthy();
    expect(mockSetSession).not.toHaveBeenCalled();
  });

  it('a network failure (e.g. the switched-off function has no CORS) leads to the code sign-in, not a dev-only message', async () => {
    fetchMock.mockReturnValueOnce(Promise.reject(new TypeError('Failed to fetch')));
    await renderSignIn();
    await fireEvent.changeText(screen.getByLabelText(hr.auth.email), 'roditelj.alfa.1@demo.vrtic.test');
    await fireEvent.press(screen.getByRole('button', { name: hr.auth.demoSignIn }));
    expect(await screen.findByText(hr.auth.demoSignInUnavailable)).toBeTruthy();
    expect(screen.getByRole('button', { name: hr.auth.sendCode })).toBeTruthy();
    expect(screen.queryByText(hr.health.apiDown)).toBeNull();
  });

  it('an invalid address is refused before any request', async () => {
    await renderSignIn();
    await fireEvent.changeText(screen.getByLabelText(hr.auth.email), 'nije-adresa');
    await fireEvent.press(screen.getByRole('button', { name: hr.auth.demoSignIn }));
    expect(await screen.findByText(hr.errors.VALIDATION_FAILED)).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('without the build flag only the e-mail code sign-in exists', async () => {
    mockDemo = false;
    await renderSignIn();
    expect(screen.getByRole('button', { name: hr.auth.sendCode })).toBeTruthy();
    expect(screen.queryByText(hr.auth.demoSignInWarningTitle)).toBeNull();
    expect(screen.queryByRole('button', { name: hr.auth.useDemoInstead })).toBeNull();
  });
});
