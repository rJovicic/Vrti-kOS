import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { space, type } from '@vrticos/tokens';
import { zEmailInput, zOtpInput } from '@vrticos/validation';
import { CORRELATION_HEADER, newCorrelationId } from '../lib/correlation';
import { isWebBuild } from '../lib/deviceStore';
import { demoSignInRequested, env } from '../lib/env';
import { useSession } from '../lib/session';
import { supabase } from '../lib/supabase';
import { Button } from '../ui/Button';
import { Notice } from '../ui/Notice';
import { TextField } from '../ui/TextField';
import { useColors } from '../ui/theme';

type Step = 'demo' | 'email' | 'code';

type DemoSession = { access_token: string; refresh_token: string };

/**
 * E-mail one-time code sign-in (SR-AUTHN-01). Known and unknown addresses get the same next step.
 * Staging web preview only: demo sign-in first (no code; the server decides), code sign-in one tap away.
 */
export default function SignIn() {
  const { t } = useTranslation();
  const c = useColors();
  // ADR-0020: only the staging web preview may offer e-mail-only sign-in of synthetic seed accounts.
  const demoSignInAvailable = demoSignInRequested && isWebBuild;
  const [step, setStep] = useState<Step>(demoSignInAvailable ? 'demo' : 'email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { ended } = useSession();

  async function requestCode() {
    const parsed = zEmailInput.safeParse({ email });
    if (!parsed.success) return setError(t('errors.VALIDATION_FAILED'));
    setBusy(true);
    setError(null);
    try {
      // Known and unknown addresses continue identically (SR-AUTHN-03), including Auth's refusal (429): it happens only
      // for existing addresses (a code was sent less than a minute ago, or the e-mail send limit), so showing it would
      // reveal that the account exists (R-42, same rule as the admin). The person uses the code already sent.
      await supabase.auth.signInWithOtp({ email: parsed.data.email, options: { shouldCreateUser: false } });
      setEmail(parsed.data.email);
      setStep('code');
    } catch {
      setError(t(env.appEnv === 'local' || env.appEnv === 'demo' ? 'health.apiDown' : 'auth.serverUnavailable'));
    } finally {
      setBusy(false);
    }
  }

  /**
   * ADR-0020: the server checks the allow-list, the account and the rate limit and returns an ordinary Auth session
   * for that account; the app only stores it. A refusal says only that the address is not a demo account.
   */
  async function demoSignIn() {
    const parsed = zEmailInput.safeParse({ email });
    if (!parsed.success) return setError(t('errors.VALIDATION_FAILED'));
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`${env.supabaseUrl}/functions/v1/demo-sign-in`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', [CORRELATION_HEADER]: newCorrelationId() },
        body: JSON.stringify({ email: parsed.data.email }),
      });
      if (res.status === 404) {
        // Switched off on the server: fall back to the code sign-in.
        setStep('email');
        return setError(t('auth.demoSignInUnavailable'));
      }
      if (!res.ok) {
        const code = res.status === 429 ? 'RATE_LIMITED' : res.status === 403 ? 'DEMO_SIGN_IN_REFUSED' : 'VALIDATION_FAILED';
        return setError(res.status >= 500 ? t('auth.serverUnavailable') : t(`errors.${code}`));
      }
      const session = (await res.json()) as DemoSession;
      const { error: e } = await supabase.auth.setSession({ access_token: session.access_token, refresh_token: session.refresh_token });
      if (e) return setError(t('errors.AUTH_SESSION_EXPIRED'));
      router.replace('/');
    } catch {
      // Switched off on the server (its 404 carries no CORS header, so the browser reports a network error) or no
      // connection: the code sign-in is the way in.
      setStep('email');
      setError(t('auth.demoSignInUnavailable'));
    } finally {
      setBusy(false);
    }
  }

  async function verify() {
    const parsed = zOtpInput.safeParse({ email, code: code.trim() });
    if (!parsed.success) return setError(t('errors.CODE_INVALID'));
    setBusy(true);
    setError(null);
    try {
      const { data, error: e } = await supabase.auth.verifyOtp({ email: parsed.data.email, token: parsed.data.code, type: 'email' });
      if (e || !data.session) return setError(e?.status === 429 ? t('errors.RATE_LIMITED') : t('errors.CODE_INVALID'));
      // Links any pending invitation for this verified address (single use, server-side). Failure is not fatal:
      // the user simply sees no kindergarten data until it succeeds on a later sign-in.
      await fetch(`${env.supabaseUrl}/functions/v1/accept-invitations`, {
        method: 'POST',
        headers: {
          apikey: env.supabasePublishableKey,
          authorization: `Bearer ${data.session.access_token}`,
          [CORRELATION_HEADER]: newCorrelationId(),
        },
      }).catch(() => undefined);
      setCode('');
      // The root guard switches to the signed-in branch; its entry picks the landing tab for the person's role.
      router.replace('/');
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.screen} keyboardShouldPersistTaps="handled">
        <Text style={[styles.wordmark, { color: c.textAccent }]} accessibilityElementsHidden importantForAccessibility="no">
          {t('common.appName')}
        </Text>
        <Text accessibilityRole="header" style={[styles.title, { color: c.textPrimary }]}>
          {step === 'code' ? t('auth.codeTitle') : t('auth.signInTitle')}
        </Text>
        <Text style={[styles.lede, { color: c.textSecondary }]}>
          {step === 'demo' ? t('auth.demoSignInLede') : step === 'email' ? t('mobile.signInLede') : t('mobile.codeSentTo')}
        </Text>
        {step === 'demo' ? <Notice tone="warning" title={t('auth.demoSignInWarningTitle')} body={t('auth.demoSignInWarningBody')} /> : null}
        {ended === 'expired' && step !== 'code' && !error ? <Notice title={t('errors.AUTH_SESSION_EXPIRED')} /> : null}
        {error ? <Notice tone="error" title={error} /> : null}
        {step === 'demo' ? (
          <>
            <TextField
              label={t('auth.email')}
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              textContentType="emailAddress"
              maxLength={254}
              onSubmitEditing={() => void demoSignIn()}
            />
            <Button label={t('auth.demoSignIn')} onPress={() => void demoSignIn()} busy={busy} />
            <Button
              variant="text"
              label={t('auth.useCodeInstead')}
              onPress={() => {
                setStep('email');
                setError(null);
              }}
            />
          </>
        ) : step === 'email' ? (
          <>
            <TextField
              label={t('auth.email')}
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              textContentType="emailAddress"
              maxLength={254}
            />
            <Button label={t('auth.sendCode')} onPress={() => void requestCode()} busy={busy} />
            {demoSignInAvailable ? (
              <Button
                variant="text"
                label={t('auth.useDemoInstead')}
                onPress={() => {
                  setStep('demo');
                  setError(null);
                }}
              />
            ) : null}
          </>
        ) : (
          <>
            <TextField
              label={t('auth.code')}
              value={code}
              onChangeText={setCode}
              keyboardType="number-pad"
              autoComplete="one-time-code"
              textContentType="oneTimeCode"
              maxLength={6}
            />
            <Button label={t('auth.confirm')} onPress={() => void verify()} busy={busy} />
            <Button
              variant="text"
              label={t('auth.otherEmail')}
              onPress={() => {
                setStep('email');
                setCode('');
                setError(null);
              }}
            />
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  // One readable column, centred on tablets and desktop browsers.
  screen: { padding: space[6], paddingTop: space[10], gap: space[4], width: '100%', maxWidth: 480, alignSelf: 'center' },
  wordmark: { fontSize: type.title3.size, lineHeight: type.title3.lineHeight, fontWeight: '700', letterSpacing: -0.2, marginBottom: space[4] },
  title: { fontSize: type.title1.size, lineHeight: type.title1.lineHeight, fontWeight: type.title1.weight, letterSpacing: type.title1.tracking },
  lede: { fontSize: type.body.size, lineHeight: type.body.lineHeight },
});
