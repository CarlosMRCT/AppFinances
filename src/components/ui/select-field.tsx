import { CaretDownIcon } from '@phosphor-icons/react';
import { forwardRef, useId, type ComponentPropsWithoutRef } from 'react';

import { cn } from '@/lib/cn';

type SelectFieldProps = {
  label: string;
  options: { value: string; label: string }[];
  /** Primeira opção, vazia (ex.: "Sem categoria"). */
  placeholder?: string;
  error?: string;
} & ComponentPropsWithoutRef<'select'>;

/** Select nativo com o visual do Field: no celular abre o seletor do sistema. */
export const SelectField = forwardRef<HTMLSelectElement, SelectFieldProps>(function SelectField(
  { label, options, placeholder, error, className, id, ...rest },
  ref,
) {
  const autoId = useId();
  const inputId = id ?? autoId;
  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <label htmlFor={inputId} className="text-[14px] leading-5 font-medium text-ink">
        {label}
      </label>
      <div className="relative">
        <select
          ref={ref}
          id={inputId}
          aria-invalid={error ? true : undefined}
          className={cn(
            'h-11 w-full appearance-none rounded-field border bg-surface pr-9 pl-3 text-[16px] text-ink',
            error ? 'border-terracotta' : 'border-line focus:border-forest',
          )}
          {...rest}>
          {placeholder !== undefined ? <option value="">{placeholder}</option> : null}
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <CaretDownIcon
          size={16}
          aria-hidden
          className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-ink-soft"
        />
      </div>
      {error ? <p className="text-[13px] leading-5 text-terracotta">{error}</p> : null}
    </div>
  );
});
