import { cn } from '@/lib/cn';
import type { Person, PersonTone } from '@/lib/household';

/**
 * Membros e terceiros: círculo cheio na cor da pessoa. Casal (tinta): anel,
 * para que a forma, e não só a cor, diga que é dos dois.
 */
const TONES: Record<PersonTone, string> = {
  forest: 'bg-forest text-paper',
  terracotta: 'bg-terracotta text-paper',
  ink: 'border-[1.5px] border-ink bg-surface text-ink',
  ochre: 'bg-ochre text-paper',
};

const SIZES = {
  xs: 'size-4 text-[9px]',
  sm: 'size-5 text-[10px]',
  md: 'size-8 text-[13px]',
} as const;

type AvatarProps = {
  person: Pick<Person, 'name' | 'tone' | 'initials'>;
  size?: keyof typeof SIZES;
  /** true quando o nome já aparece ao lado (evita leitura dupla no leitor de tela). */
  decorative?: boolean;
  className?: string;
};

export function Avatar({ person, size = 'sm', decorative = false, className }: AvatarProps) {
  const initial = person.initials || person.name.trim().charAt(0).toUpperCase() || '?';
  return (
    <span
      className={cn(
        'inline-flex shrink-0 select-none items-center justify-center rounded-full font-semibold leading-none tracking-[-0.02em]',
        TONES[person.tone],
        SIZES[size],
        className,
      )}
      aria-hidden={decorative || undefined}
      aria-label={decorative ? undefined : person.name}
      role={decorative ? undefined : 'img'}>
      {initial}
    </span>
  );
}
