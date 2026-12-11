import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { colors, type ColorName } from '@/theme';

type ProgressBarProps = {
  /** Parte já realizada, em pontos-base (10000 = 100%), calculada no banco. */
  valueBp: number;
  /** Realizado + previsto, em pontos-base. Desenhado atrás, em ocre claro. */
  committedBp?: number | null;
  /** Cor da parte realizada (semáforo escolhido por quem chama). */
  tone: ColorName;
  accessibilityLabel?: string;
};

const clamp = (bp: number) => Math.min(Math.max(bp, 0), 10000) / 10000;

/**
 * Barra de consumo em duas camadas: realizado na frente, comprometido atrás.
 * Enche com animação curta, porque o movimento explica que o valor cresceu.
 * Quem chama trata o caso sem base (ex.: orçamento 0), sem dividir por zero.
 */
export function ProgressBar({ valueBp, committedBp, tone, accessibilityLabel }: ProgressBarProps) {
  const fill = useSharedValue(0);
  const committed = useSharedValue(0);

  useEffect(() => {
    fill.value = withTiming(clamp(valueBp), { duration: 400 });
    committed.value = withTiming(clamp(committedBp ?? 0), { duration: 400 });
  }, [fill, committed, valueBp, committedBp]);

  const fillStyle = useAnimatedStyle(() => ({ width: `${fill.value * 100}%` }));
  const committedStyle = useAnimatedStyle(() => ({ width: `${committed.value * 100}%` }));

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: Math.floor(valueBp / 100) }}
      style={styles.track}>
      {committedBp != null ? <Animated.View style={[styles.layer, styles.committed, committedStyle]} /> : null}
      <Animated.View style={[styles.layer, { backgroundColor: colors[tone] }, fillStyle]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 8, borderRadius: 2, backgroundColor: colors.sand, overflow: 'hidden' },
  layer: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: 2 },
  committed: { backgroundColor: colors.ochre, opacity: 0.35 },
});
