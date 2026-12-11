import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetScrollView,
  BottomSheetView,
  type BottomSheetBackdropProps,
} from '@gorhom/bottom-sheet';
import { useCallback, useEffect, useRef, type PropsWithChildren } from 'react';
import { StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, radius, space } from '@/theme';

import { Text } from './text';

type BottomSheetProps = PropsWithChildren<{
  open: boolean;
  onClose: () => void;
  title: string;
  /** Conteúdo longo (formulário): rola dentro da folha e acompanha o teclado. */
  scrollable?: boolean;
}>;

/** Folha que sobe de baixo, com altura pelo conteúdo. Fundo escurece em tinta, sem blur. */
export function BottomSheet({ open, onClose, title, scrollable = false, children }: BottomSheetProps) {
  const ref = useRef<BottomSheetModal>(null);
  const wasOpen = useRef(false);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    // Só chama dismiss se já tinha aberto: dismiss num modal que nunca abriu trava o próximo present.
    if (open) {
      wasOpen.current = true;
      ref.current?.present();
    } else if (wasOpen.current) {
      wasOpen.current = false;
      ref.current?.dismiss();
    }
  }, [open]);

  const handleDismiss = useCallback(() => {
    wasOpen.current = false;
    onClose();
  }, [onClose]);

  const renderBackdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop
        {...props}
        appearsOnIndex={0}
        disappearsOnIndex={-1}
        opacity={0.32}
        style={[props.style, { backgroundColor: colors.ink }]}
      />
    ),
    [],
  );

  return (
    <BottomSheetModal
      ref={ref}
      onDismiss={handleDismiss}
      backdropComponent={renderBackdrop}
      backgroundStyle={styles.background}
      handleIndicatorStyle={styles.handle}
      topInset={insets.top + space[2]}
      keyboardBehavior="interactive"
      keyboardBlurBehavior="restore"
      android_keyboardInputMode="adjustResize">
      {scrollable ? (
        <BottomSheetScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + space[6] }]}>
          <Text variant="title">{title}</Text>
          {children}
        </BottomSheetScrollView>
      ) : (
        <BottomSheetView style={[styles.content, { paddingBottom: insets.bottom + space[6] }]}>
          <Text variant="title">{title}</Text>
          {children}
        </BottomSheetView>
      )}
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  background: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.card,
    borderTopRightRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.line,
  },
  handle: { backgroundColor: colors.line, width: 40 },
  content: { paddingHorizontal: space[4], paddingTop: space[2], gap: space[4] },
});
