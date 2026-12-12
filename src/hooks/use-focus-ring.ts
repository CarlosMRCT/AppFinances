import { useState } from 'react';
import { Platform, type ViewStyle } from 'react-native';

import { useTheme } from '@/hooks/use-theme';

type FocusTarget = { matches?: (selector: string) => boolean };

/** No web, só mostra o anel quando o foco veio do teclado (:focus-visible), não do clique. */
function isKeyboardFocus(target: unknown): boolean {
  if (Platform.OS !== 'web') return true;
  const el = target as FocusTarget | null;
  return typeof el?.matches === 'function' ? el.matches(':focus-visible') : true;
}

/**
 * Anel de foco visível para elementos interativos (navegação por teclado no desktop).
 * Espalhe `focusProps` no Pressable e aplique `ringStyle` no estilo.
 */
export function useFocusRing() {
  const theme = useTheme();
  const [visible, setVisible] = useState(false);

  const focusProps = {
    onFocus: (e: { target?: unknown }) => setVisible(isKeyboardFocus(e.target)),
    onBlur: () => setVisible(false),
  };

  const ringStyle: ViewStyle | undefined = visible
    ? { outlineColor: theme.focus, outlineStyle: 'solid', outlineWidth: 2, outlineOffset: 2 }
    : undefined;

  return { focusProps, ringStyle };
}
