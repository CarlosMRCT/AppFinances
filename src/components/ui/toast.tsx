import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, radius, space } from '@/theme';

import { Text } from './text';

type ToastApi = { show: (message: string) => void };

const ToastContext = createContext<ToastApi | null>(null);

const DURATION_MS = 2400;
/** Altura aproximada da barra de abas, para o aviso não ficar por cima dela. */
const TAB_BAR_OFFSET = 64;

/** Aviso discreto: fundo tinta, texto papel, some sozinho. */
export function ToastProvider({ children }: PropsWithChildren) {
  const [toast, setToast] = useState<{ id: number; message: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const insets = useSafeAreaInsets();

  const show = useCallback((message: string) => {
    if (timer.current) clearTimeout(timer.current);
    setToast({ id: Date.now(), message });
    timer.current = setTimeout(() => setToast(null), DURATION_MS);
  }, []);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const api = useMemo(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <View pointerEvents="none" style={[styles.layer, { bottom: insets.bottom + TAB_BAR_OFFSET + space[3] }]}>
        {toast ? (
          <Animated.View
            key={toast.id}
            entering={FadeInDown.duration(160)}
            exiting={FadeOutDown.duration(160)}
            accessibilityLiveRegion="polite"
            accessibilityRole="alert"
            style={styles.toast}>
            <Text variant="label" color="paper">
              {toast.message}
            </Text>
          </Animated.View>
        ) : null}
      </View>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast precisa estar dentro de <ToastProvider>');
  return ctx;
}

const styles = StyleSheet.create({
  layer: { position: 'absolute', left: space[4], right: space[4], alignItems: 'flex-start' },
  toast: {
    backgroundColor: colors.ink,
    borderRadius: radius.control,
    paddingVertical: space[3],
    paddingHorizontal: space[4],
  },
});
