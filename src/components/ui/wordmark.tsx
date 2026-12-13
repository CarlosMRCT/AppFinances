import { cn } from '@/lib/cn';

const SIZES = {
  md: 'text-[22px] leading-8',
  lg: 'text-[28px] leading-8',
} as const;

/** O nome do app, sempre igual: Bricolage Grotesque, minúsculo, apertado. */
export function Wordmark({ size = 'md', className }: { size?: keyof typeof SIZES; className?: string }) {
  return (
    <p className={cn('font-display font-[720] tracking-[-0.035em] text-ink', SIZES[size], className)}>nosso bolso</p>
  );
}
