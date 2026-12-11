import { useId, type ComponentPropsWithoutRef } from 'react';

import { cn } from '@/lib/cn';

type FieldProps = {
  label: string;
  error?: string;
  hint?: string;
} & ComponentPropsWithoutRef<'input'>;

export function Field({ label, error, hint, className, id, ...rest }: FieldProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const messageId = `${inputId}-msg`;
  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <label htmlFor={inputId} className="text-[14px] leading-5 font-medium text-ink">
        {label}
      </label>
      <input
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? messageId : undefined}
        className={cn(
          'h-11 rounded-field border bg-surface px-3 text-[16px] text-ink placeholder:text-ink-soft/70',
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
