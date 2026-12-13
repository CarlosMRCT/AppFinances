import type { ComponentPropsWithoutRef, ElementType, ReactNode } from 'react';

import { cn } from '@/lib/cn';

export type TextVariant = 'display' | 'title' | 'body' | 'caption';
export type TextTone = 'ink' | 'soft' | 'green' | 'coral' | 'amber';

const VARIANTS: Record<TextVariant, string> = {
  // Bricolage Grotesque: só nome do app, título de tela e valor principal.
  display: 'font-display text-[40px] leading-[44px] font-[640] tracking-[-0.03em]',
  title: 'font-display text-[28px] leading-8 font-[660] tracking-[-0.025em]',
  body: 'text-[15px] leading-6',
  caption: 'text-[13px] leading-5',
};

const TONES: Record<TextTone, string> = {
  ink: 'text-ink',
  soft: 'text-ink-soft',
  green: 'text-green',
  coral: 'text-coral',
  amber: 'text-amber',
};

const DEFAULT_TAG: Record<TextVariant, ElementType> = {
  display: 'p',
  title: 'h1',
  body: 'p',
  caption: 'p',
};

type TextProps = {
  variant?: TextVariant;
  tone?: TextTone;
  as?: ElementType;
  className?: string;
  children: ReactNode;
} & Omit<ComponentPropsWithoutRef<'p'>, 'className' | 'children'>;

export function Text({ variant = 'body', tone, as, className, children, ...rest }: TextProps) {
  const Tag = as ?? DEFAULT_TAG[variant];
  const defaultTone: TextTone = variant === 'caption' ? 'soft' : 'ink';
  return (
    <Tag className={cn(VARIANTS[variant], TONES[tone ?? defaultTone], className)} {...rest}>
      {children}
    </Tag>
  );
}
