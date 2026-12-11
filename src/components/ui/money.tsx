import { cn } from '@/lib/cn';
import { formatBRL } from '@/lib/money';

type MoneyProps = {
  /** Valor em centavos (inteiro). */
  cents: number;
  /**
   * auto: verde se positivo, terracota se negativo, tinta se zero.
   * planned: ocre (lançamento previsto). neutral: sempre tinta.
   */
  tone?: 'auto' | 'planned' | 'neutral';
  size?: 'display' | 'body' | 'caption';
  /** Mostra "+" em valores positivos (entradas no extrato). */
  signed?: boolean;
  className?: string;
};

const SIZES = {
  display: 'font-display text-[40px] leading-[44px] font-[420] tracking-[-0.01em]',
  body: 'text-[15px] leading-6 font-medium',
  caption: 'text-[13px] leading-5',
} as const;

export function Money({ cents, tone = 'auto', size = 'body', signed = false, className }: MoneyProps) {
  const color =
    tone === 'planned'
      ? 'text-ochre'
      : tone === 'neutral' || cents === 0
        ? 'text-ink'
        : cents > 0
          ? 'text-forest'
          : 'text-terracotta';
  const text = `${signed && cents > 0 ? '+' : ''}${formatBRL(cents)}`;
  return <span className={cn('tabular whitespace-nowrap text-right', SIZES[size], color, className)}>{text}</span>;
}
