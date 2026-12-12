import { useState } from 'react';
import { StyleSheet, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';

import { useTheme } from '@/hooks/use-theme';

type SliderProps = {
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  accessibilityLabel: string;
  /** Texto lido pelo leitor de tela para o valor atual. */
  accessibilityValueText?: string;
};

const THUMB = 26;

/** Slider em passos discretos: trilho areia, preenchimento e polegar verde floresta com borda branca. */
export function Slider({ value, min, max, step, onChange, accessibilityLabel, accessibilityValueText }: SliderProps) {
  const theme = useTheme();
  const [width, setWidth] = useState(0);

  // Responder nativo direto na View: os filhos têm pointerEvents="none",
  // então locationX é sempre relativo ao trilho inteiro.
  const valueAt = (x: number) => {
    const usable = Math.max(width - THUMB, 1);
    const ratioAt = Math.min(Math.max((x - THUMB / 2) / usable, 0), 1);
    const stepped = Math.round((ratioAt * (max - min)) / step) * step + min;
    return Math.min(Math.max(stepped, min), max);
  };
  const handleTouch = (event: GestureResponderEvent) => {
    const next = valueAt(event.nativeEvent.locationX);
    if (next !== value) onChange(next);
  };

  const ratio = max > min ? (value - min) / (max - min) : 0;
  const thumbLeft = ratio * Math.max(width - THUMB, 0);

  const nudge = (direction: 1 | -1) => {
    const next = Math.min(Math.max(value + direction * step, min), max);
    if (next !== value) onChange(next);
  };

  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={accessibilityValueText ? { text: accessibilityValueText } : { min, max, now: value }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(event) => nudge(event.nativeEvent.actionName === 'increment' ? 1 : -1)}
      onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)}
      style={styles.container}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderTerminationRequest={() => false}
      onResponderGrant={handleTouch}
      onResponderMove={handleTouch}>
      <View pointerEvents="none" style={[styles.track, { backgroundColor: theme.track }]}>
        <View style={[styles.fill, { width: thumbLeft + 4, backgroundColor: theme.primary }]} />
      </View>
      <View
        pointerEvents="none"
        style={[styles.thumb, { left: thumbLeft, backgroundColor: theme.primary, borderColor: '#FFFFFF' }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { height: 40, justifyContent: 'center' },
  track: { height: 8, borderRadius: 4, marginHorizontal: THUMB / 2 - 4, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 4 },
  thumb: {
    position: 'absolute',
    width: THUMB,
    height: THUMB,
    borderRadius: THUMB / 2,
    borderWidth: 3,
    boxShadow: '0 1px 3px rgba(0, 0, 0, 0.3)',
  },
});
