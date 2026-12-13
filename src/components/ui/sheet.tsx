import * as Dialog from '@radix-ui/react-dialog';
import { XIcon } from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import { Drawer } from 'vaul';

import { useMediaQuery } from '@/lib/use-media-query';

type SheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
};

/**
 * Gaveta que sobe de baixo no celular; diálogo centralizado acima de 640 px.
 */
export function Sheet({ open, onOpenChange, title, description, children }: SheetProps) {
  const desktop = useMediaQuery('(min-width: 640px)');

  if (desktop) {
    return (
      <Dialog.Root open={open} onOpenChange={onOpenChange}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-scrim data-[state=open]:animate-[fade-in_180ms_ease-out]" />
          <Dialog.Content
            className="fixed top-1/2 left-1/2 z-50 w-[min(480px,calc(100%-32px))] -translate-x-1/2 -translate-y-1/2 rounded-card border border-line bg-surface p-6 data-[state=open]:animate-[fade-in_180ms_ease-out]">
            <div className="flex items-start justify-between gap-4">
              <Dialog.Title className="font-display text-[22px] leading-7 font-[640] tracking-[-0.02em] text-ink">{title}</Dialog.Title>
              <Dialog.Close className="-mt-1 -mr-2 inline-flex size-9 items-center justify-center rounded-field text-ink-soft hover:bg-sand hover:text-ink">
                <XIcon size={20} aria-hidden />
                <span className="sr-only">Fechar</span>
              </Dialog.Close>
            </div>
            {description ? (
              <Dialog.Description className="mt-1 text-[15px] leading-6 text-ink-soft">{description}</Dialog.Description>
            ) : (
              <Dialog.Description className="sr-only">{title}</Dialog.Description>
            )}
            <div className="mt-4">{children}</div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    );
  }

  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange}>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-40 bg-scrim" />
        <Drawer.Content className="fixed inset-x-0 bottom-0 z-50 flex max-h-[90dvh] flex-col rounded-t-card border-t border-line bg-surface pb-safe outline-none">
          <div aria-hidden className="mx-auto mt-2 h-1 w-10 shrink-0 bg-line" />
          <div className="overflow-y-auto px-4 pt-4 pb-6">
            <Drawer.Title className="font-display text-[22px] leading-7 font-[640] tracking-[-0.02em] text-ink">{title}</Drawer.Title>
            {description ? (
              <Drawer.Description className="mt-1 text-[15px] leading-6 text-ink-soft">{description}</Drawer.Description>
            ) : (
              <Drawer.Description className="sr-only">{title}</Drawer.Description>
            )}
            <div className="mt-4">{children}</div>
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
