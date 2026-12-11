import { useId, type ComponentPropsWithoutRef } from 'react';

import { cn } from '@/lib/cn';
import { formatBRL } from '@/lib/money';

type MoneyFieldProps = {
  label: string;
  /** Valor em centavos (inteiro). */
  value: number;
  onChange: (cents: number) => void;
  error?: string;
  hint?: string;
  /** Esconde o rótulo visualmente (fica só para leitor de tela). */
  hideLabel?: boolean;
} & Omit<ComponentPropsWithoutRef<'input'>, 'value' | 'onChange' | 'type'>;

/** Até R$ 999.999.999,99: mais que isso não é lançamento do casal. */
const MAX_DIGITS = 11;

/**
 * Valor digitado em centavos, como no app do banco: digitar 1, 2, 3, 4 mostra
 * R$ 12,34. Nunca passa por float.
 */
export function MoneyField({
  label,
  value,
  onChange,
  error,
  hint,
  hideLabel = false,
  className,
  id,
  ...rest
}: MoneyFieldProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const messageId = `${inputId}-msg`;

  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <label htmlFor={inputId} className={cn('text-[14px] leading-5 font-medium text-ink', hideLabel && 'sr-only')}>
        {label}
      </label>
      <input
        id={inputId}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={formatBRL(value)}
        onChange={(e) => {
          const digits = e.target.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, MAX_DIGITS);
          onChange(digits === '' ? 0 : Number(digits));
        }}
        onFocus={(e) => {
          // Cursor sempre no fim: os dígitos entram pela direita.
          const el = e.currentTarget;
          requestAnimationFrame(() => el.setSelectionRange(el.value.length, el.value.length));
        }}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? messageId : undefined}
        className={cn(
          'tabular h-11 rounded-field border bg-surface px-3 text-right text-[16px] text-ink',
          error ? 'border-terracotta' : 'border-line focus:border-forest',
        )}
        {...rest}
      />
      {error ? (
        <p id={messageId} className="text-[13px] leading-5 text-terracotta">
          {error}
        </p>
      ) : hint ? (
        <p id={messageId} className="text-[13px] leading-5 text-ink-soft">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
