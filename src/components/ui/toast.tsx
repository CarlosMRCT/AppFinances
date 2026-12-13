import { createContext, useCallback, useContext, useEffect, useRef, useState, type PropsWithChildren } from 'react';

import { cn } from '@/lib/cn';

type ToastContextValue = { toast: (message: string) => void };

const ToastContext = createContext<ToastContextValue | null>(null);

const DURATION_MS = 3200;

/** Aviso discreto: fundo tinta, texto no tom do fundo (inverte no escuro), some sozinho. Um por vez. */
export function ToastProvider({ children }: PropsWithChildren) {
  const [message, setMessage] = useState<string | null>(null);
  const [visible, setVisible] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  const toast = useCallback((next: string) => {
    window.clearTimeout(timer.current);
    setMessage(next);
    setVisible(true);
    timer.current = window.setTimeout(() => setVisible(false), DURATION_MS);
  }, []);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 z-50 flex justify-center px-4"
        style={{ bottom: 'calc(var(--tabbar-h) + env(safe-area-inset-bottom) + 12px)' }}>
        {message ? (
          <div
            className={cn(
              'max-w-sm rounded-field bg-ink px-4 py-3 text-[14px] leading-5 text-paper transition-[opacity,translate] duration-200 ease-out',
              visible ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0',
            )}>
            {message}
          </div>
        ) : null}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast precisa estar dentro de <ToastProvider>');
  return ctx;
}
