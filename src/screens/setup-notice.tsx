import { Text } from '@/components/ui';

/** Aparece quando o .env não foi preenchido. */
export function SetupNotice() {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col justify-center gap-4 px-4">
      <p className="font-display text-[28px] leading-8 font-[520] text-ink">nosso bolso</p>
      <Text>Falta ligar o app ao Supabase.</Text>
      <Text tone="soft">
        Copie <code className="tabular">.env.example</code> para <code className="tabular">.env</code>, preencha a URL e a
        anon key do projeto e rode <code className="tabular">npm run dev</code> de novo.
      </Text>
    </main>
  );
}
