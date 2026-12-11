import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/** Toque leve ao salvar um lançamento e ao dar baixa. Só isso: sem vibração em navegação. */
export function hapticConfirm(): void {
  if (Platform.OS === 'web') return;
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
}
