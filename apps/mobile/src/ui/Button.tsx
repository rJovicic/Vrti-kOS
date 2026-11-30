import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';
import { radius, space, touchTarget, type } from '@vrticos/tokens';
import { useColors } from './theme';

export function Button({ label, onPress, variant = 'primary', busy = false, disabled = false, accessibilityHint }: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'text';
  busy?: boolean;
  disabled?: boolean;
  accessibilityHint?: string;
}) {
  const c = useColors();
  const off = disabled || busy;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: off, busy }}
      accessibilityHint={accessibilityHint}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        variant === 'primary' && { backgroundColor: off ? c.bgSunken : pressed ? c.accentPressed : c.accent },
        variant === 'secondary' && { backgroundColor: off ? c.bgSunken : c.bgSurface, borderWidth: 1.5, borderColor: off ? c.borderSubtle : c.borderControl },
        variant === 'text' && { minHeight: touchTarget.ios, paddingHorizontal: space[2] },
        // Immediate, subtle answer to the touch (no animation needed; identical with Reduce Motion).
        pressed && !off && styles.pressed,
        pressed && !off && variant !== 'primary' && { backgroundColor: c.bgSunken },
      ]}
    >
      {busy ? (
        <ActivityIndicator color={variant === 'primary' ? c.textOnAccent : c.accent} />
      ) : (
        <Text style={[styles.label, { color: off ? c.textTertiary : variant === 'primary' ? c.textOnAccent : variant === 'text' ? c.textAccent : c.textPrimary }]}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { minHeight: touchTarget.android, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[5] },
  pressed: { transform: [{ scale: 0.98 }] },
  label: { fontSize: type.label.size, lineHeight: type.label.lineHeight, fontWeight: type.label.weight },
});
