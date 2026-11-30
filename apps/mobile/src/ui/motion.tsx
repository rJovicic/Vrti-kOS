import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, type StyleProp, type ViewStyle } from 'react-native';

/**
 * Motion rules (DESIGN.md, Motion best practices): every movement shows a change of state or answers an action; short
 * (150–320 ms), exponential ease-out, transform and opacity only, no overshoot. With the system's Reduce Motion
 * (iOS/Android) or `prefers-reduced-motion` (web) every change is instant.
 */
export const motion = {
  quick: 160,
  standard: 220,
  fill: 320,
  easeOut: Easing.out(Easing.exp),
  /** The web has no native animation driver; asking for it only logs a warning there. */
  nativeDriver: Platform.OS !== 'web',
} as const;

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => alive && setReduced(v))
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (v: boolean) => setReduced(v));
    return () => {
      alive = false;
      sub?.remove();
    };
  }, []);
  return reduced;
}

/**
 * Brings a panel, notice or snackbar in from 8 px below with a fade — the "this just appeared because of what you did"
 * cue. Content is laid out and readable from the first frame (screen readers are not delayed).
 */
export function Appear({ children, style, from = 8 }: { children: ReactNode; style?: StyleProp<ViewStyle>; from?: number }) {
  const reduced = useReducedMotion();
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduced) {
      t.setValue(1);
      return;
    }
    const a = Animated.timing(t, { toValue: 1, duration: motion.standard, easing: motion.easeOut, useNativeDriver: motion.nativeDriver });
    a.start();
    return () => a.stop();
  }, [reduced, t]);
  return (
    <Animated.View
      style={[
        style,
        reduced ? null : { opacity: t.interpolate({ inputRange: [0, 1], outputRange: [0.35, 1] }), transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [from, 0] }) }] },
      ]}
    >
      {children}
    </Animated.View>
  );
}
