import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { space, type } from '@vrticos/tokens';
import { isWebBuild } from '../lib/deviceStore';
import { demoSignInRequested, isDemo } from '../lib/env';
import { useColors } from './theme';

/**
 * Always-visible synthetic-data marker in demo builds (R-37); the web preview also says it is staging (web). With the
 * staging demo sign-in (ADR-0020) it states on every screen that identity was not verified.
 */
export function DemoBanner() {
  const { t } = useTranslation();
  const c = useColors();
  if (!isDemo) return null;
  return (
    <View accessibilityRole="text" style={[styles.bar, { backgroundColor: c.demoBg }]}>
      <Text style={[styles.text, { color: c.demoFg }]}>{t(isWebBuild && demoSignInRequested ? 'common.demoBannerDemoSignIn' : isWebBuild ? 'common.demoBannerWeb' : 'common.demoBanner')}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { paddingVertical: space[1], paddingHorizontal: space[4], alignItems: 'center' },
  text: { fontSize: type.caption.size, lineHeight: type.caption.lineHeight, fontWeight: type.caption.weight },
});
