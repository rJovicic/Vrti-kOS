import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import { Platform, useWindowDimensions, type ColorValue } from 'react-native';
import { useTranslation } from 'react-i18next';
import { type } from '@vrticos/tokens';
import { useSession } from '../../lib/session';
import { ShellProvider, useShell } from '../../shell/ShellProvider';
import { GateScreen } from '../../shell/ShellScreens';
import { navigationLayout, tabAllowed, type TabName } from '../../shell/navigation';
import { useReducedMotion } from '../../ui/motion';
import { useColors } from '../../ui/theme';

/**
 * Drawn tab icons (DESIGN.md: icons are drawn, never emoji). Outline when idle, filled when selected — the selection is
 * also carried by colour and the label, never by the icon alone. Decorative for screen readers (the label is read).
 */
const TAB_ICONS: Record<TabName, keyof typeof Ionicons.glyphMap> = {
  today: 'today',
  attendance: 'checkmark-done-circle',
  home: 'home',
  notices: 'notifications',
  messages: 'chatbubbles',
  info: 'information-circle',
  profile: 'person-circle',
};
function tabIcon(name: TabName) {
  return ({ color, focused }: { color: ColorValue; focused: boolean }) => (
    <Ionicons
      name={(focused ? TAB_ICONS[name] : `${TAB_ICONS[name]}-outline`) as keyof typeof Ionicons.glyphMap}
      size={24}
      color={typeof color === 'number' ? undefined : (color ?? undefined)}
      accessibilityElementsHidden
      importantForAccessibility="no"
    />
  );
}

/** Signed-in shell: memberships → (notice) → role-based tabs. Rendered only while a session exists (root guard). */
export default function AppLayout() {
  const { session } = useSession();
  if (!session) return null;
  return (
    <ShellProvider key={session.user.id} userId={session.user.id}>
      <AppTabs />
    </ShellProvider>
  );
}

function AppTabs() {
  const { gate, mode, reload } = useShell();
  const { t } = useTranslation();
  const c = useColors();
  const { width } = useWindowDimensions();
  const reducedMotion = useReducedMotion();
  if (gate.kind !== 'ready') return <GateScreen gate={gate} onRetry={reload} />;

  const layout = navigationLayout(width, Platform.OS);
  // Tabs of the other mode are not offered (`href: null`); each role screen also guards itself (ModeGuard).
  const tab = (name: TabName, key: string) => ({
    title: t(key),
    tabBarLabel: t(key),
    tabBarAccessibilityLabel: t(key),
    tabBarIcon: tabIcon(name),
    ...(tabAllowed(name, mode) ? {} : { href: null }),
  });
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarPosition: layout.position,
        tabBarVariant: layout.variant,
        tabBarActiveTintColor: c.accent,
        tabBarInactiveTintColor: c.textSecondary,
        // Side bar on tablets: the selected item sits on soft green (the platform default is system blue).
        tabBarActiveBackgroundColor: layout.position === 'left' ? c.accentSoft : undefined,
        // The web preview has no native bar metrics: give icon + label their room (native bars size themselves).
        tabBarStyle: { backgroundColor: c.bgSurface, borderColor: c.borderSubtle, ...(Platform.OS === 'web' ? { height: 64, paddingTop: 6, paddingBottom: 8 } : {}) },
        tabBarLabelStyle: { fontSize: type.caption.size, fontWeight: '600' },
        // Switching tabs cross-fades (react-navigation's own transition); instant with Reduce Motion.
        animation: reducedMotion ? 'none' : 'fade',
        sceneStyle: { backgroundColor: c.bgCanvas },
      }}
    >
      <Tabs.Screen name="today" options={tab('today', 'nav.today')} />
      <Tabs.Screen name="attendance" options={tab('attendance', 'nav.attendance')} />
      <Tabs.Screen name="index" options={tab('home', 'nav.home')} />
      <Tabs.Screen name="notices" options={tab('notices', 'nav.notices')} />
      <Tabs.Screen name="messages" options={tab('messages', mode === 'educator' ? 'nav.conversations' : 'nav.messages')} />
      <Tabs.Screen name="info" options={tab('info', 'nav.home')} />
      <Tabs.Screen name="profile" options={tab('profile', 'nav.profile')} />
    </Tabs>
  );
}
