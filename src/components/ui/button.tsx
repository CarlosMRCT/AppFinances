import type { ComponentPropsWithoutRef, ReactNode } from 'react';

import { cn } from '@/lib/cn';

export type ButtonVariant = 'primary' | 'secondary' | 'text';

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-forest text-paper hover:bg-forest/90 active:bg-forest/80 px-4',
  secondary: 'border border-line bg-surface text-ink hover:bg-sand active:bg-line px-4',
  text: 'text-forest hover:underline underline-offset-4 px-1',
};

const SIZES = {
  md: 'h-11 text-[15px] gap-2',
  sm: 'h-9 text-[14px] gap-1.5',
} as const;

export type ButtonProps = {
  variant?: ButtonVariant;
  size?: keyof typeof SIZES;
  icon?: ReactNode;
  loading?: boolean;
  block?: boolean;
} & ComponentPropsWithoutRef<'button'>;

export function buttonClasses({
  variant = 'primary',
  size = 'md',
  block = false,
  className,
}: Pick<ButtonProps, 'variant' | 'size' | 'block' | 'className'>) {
  return cn(
    'inline-flex items-center justify-center rounded-field font-medium transition-colors duration-150',
    'disabled:cursor-not-allowed disabled:opacity-50',
    VARIANTS[variant],
    SIZES[size],
    block && 'w-full',
    className,
  );
}

export function Button({
  variant,
  size,
  icon,
  loading = false,
  block,
  className,
  children,
  disabled,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClasses({ variant, size, block, className })}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}>
      {icon}
      <span className={cn(loading && 'opacity-60')}>{loading ? 'Aguarde…' : children}</span>
    </button>
  );
}
