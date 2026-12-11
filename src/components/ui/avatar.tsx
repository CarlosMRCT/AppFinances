import { cn } from '@/lib/cn';
import type { Person, PersonTone } from '@/lib/household';

const TONES: Record<PersonTone, string> = {
  forest: 'bg-forest',
  terracotta: 'bg-terracotta',
  ink: 'bg-ink',
  ochre: 'bg-ochre',
};

const SIZES = {
  xs: 'size-4 text-[9px]',
  sm: 'size-5 text-[11px]',
  md: 'size-8 text-[13px]',
} as const;

type AvatarProps = {
  person: Pick<Person, 'name' | 'tone'>;
  size?: keyof typeof SIZES;
  /** true quando o nome já aparece ao lado (evita leitura dupla no leitor de tela). */
  decorative?: boolean;
  className?: string;
};

export function Avatar({ person, size = 'sm', decorative = false, className }: AvatarProps) {
  const initial = person.name.trim().charAt(0).toUpperCase() || '?';
  return (
    <span
      className={cn(
        'inline-flex shrink-0 select-none items-center justify-center rounded-full font-semibold text-paper',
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
