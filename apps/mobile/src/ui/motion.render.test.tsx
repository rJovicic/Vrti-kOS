// Micro-interactions (UI refinement 2026-11-30): content is readable from the first frame, Reduce Motion makes every
// change instant, and pressing a button gives an immediate, non-animated answer.
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Text } from 'react-native';
import { Button } from './Button';
import { Appear, useReducedMotion } from './motion';

afterEach(() => {
  jest.restoreAllMocks();
});

function Probe() {
  return <Text>{useReducedMotion() ? 'reduced' : 'full'}</Text>;
}

describe('motion', () => {
  it('Appear renders its content immediately (screen readers are not delayed)', async () => {
    await render(
      <Appear>
        <Text>Dolazak je spremljen</Text>
      </Appear>,
    );
    expect(screen.getByText('Dolazak je spremljen')).toBeTruthy();
  });

  it('follows the system Reduce Motion setting, also when it changes while the app is open', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    let listener: ((v: boolean) => void) | undefined;
    jest.spyOn(AccessibilityInfo, 'addEventListener').mockImplementation(((_e: string, fn: (v: boolean) => void) => {
      listener = fn;
      return { remove: () => undefined };
    }) as never);
    await render(<Probe />);
    expect(await screen.findByText('reduced')).toBeTruthy();
    await act(async () => listener?.(false));
    expect(screen.getByText('full')).toBeTruthy();
  });

  it('with Reduce Motion, Appear applies no transform or fade', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    await render(
      <Appear>
        <Text testID="inside">x</Text>
      </Appear>,
    );
    await act(async () => undefined);
    const wrapper = screen.getByTestId('inside').parent?.parent;
    expect(JSON.stringify(wrapper?.props.style ?? null)).not.toMatch(/translateY|opacity/);
  });

  it('a pressed button answers at once (scale), and a disabled one does not', async () => {
    const onPress = jest.fn();
    await render(<Button label="Prijavi izostanak" onPress={onPress} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Prijavi izostanak' }));
    expect(onPress).toHaveBeenCalledTimes(1);
    await render(<Button label="Pošalji" onPress={onPress} disabled />);
    await fireEvent.press(screen.getByRole('button', { name: 'Pošalji' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
