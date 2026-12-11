import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { colors, type ColorName } from '@/theme';

import { Text } from './text';

/** Semáforo do % gasto: até 80% ok, até 100% atenção, acima disso alerta. */
export const SPENT_WARNING_RATIO = 0.8;

type ProgressBarProps = {
  /** Quanto já foi (centavos). */
  value: number;
  /** Teto (centavos). 0 ou menos = "sem orçamento". */
  total: number;
  /** Já comprometido, mas ainda não pago (centavos): marcador sobreposto na barra. */
  committed?: number;
  /** Força a cor da barra. Sem isso, usa o semáforo. */
  tone?: ColorName;
  accessibilityLabel?: string;
};

function semaphore(ratio: number): ColorName {
  if (ratio > 1) return 'terracotta';
  if (ratio >= SPENT_WARNING_RATIO) return 'ochre';
  return 'forest';
}

const clamp = (n: number) => Math.min(Math.max(n, 0), 1);

/**
 * Barra de consumo com marcador de "comprometido". A barra enche com animação curta,
 * porque o movimento explica que o valor cresceu.
 */
export function ProgressBar({ value, total, committed, tone, accessibilityLabel }: ProgressBarProps) {
  const ratio = total > 0 ? value / total : 0;
  const fill = useSharedValue(0);

  useEffect(() => {
    fill.value = withTiming(clamp(ratio), { duration: 400 });
  }, [fill, ratio]);

  const fillStyle = useAnimatedStyle(() => ({ width: `${fill.value * 100}%` }));

  if (total <= 0) {
    return (
      <Text variant="caption" color="inkSoft">
        sem orçamento
      </Text>
    );
  }

  const committedRatio = committed !== undefined ? clamp(committed / total) : null;
  const barColor = colors[tone ?? semaphore(ratio)];

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(ratio * 100) }}
      style={styles.wrap}>
      <View style={styles.track}>
        <Animated.View style={[styles.fill, { backgroundColor: barColor }, fillStyle]} />
      </View>
      {committedRatio !== null ? (
        <View pointerEvents="none" style={[styles.marker, { left: `${committedRatio * 100}%` }]} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { height: 16, justifyContent: 'center' },
  track: { height: 8, borderRadius: 2, backgroundColor: colors.sand, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 2 },
  marker: { position: 'absolute', top: 0, bottom: 0, width: 2, marginLeft: -1, backgroundColor: colors.ink },
});
