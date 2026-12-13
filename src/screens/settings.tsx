import { ArrowLeftIcon, CaretRightIcon } from '@phosphor-icons/react';
import { Link, Navigate, Outlet, useLocation, useParams } from 'react-router';

import { Avatar, EmptyState, Row, RowList, Section, Segmented, Text, useToast } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { useTheme, type ThemePreference } from '@/lib/theme';
import { useAccount } from '@/lib/use-account';

const SETTINGS_SECTIONS = [
  {
    slug: 'categorias',
    label: 'Categorias',
    empty: 'Nenhuma categoria cadastrada. As categorias valem para os dois e podem ser trocadas quando quiserem.',
  },
  {
    slug: 'orcamento',
    label: 'Orçamento',
    empty: 'Sem orçamento. Defina um limite por categoria para acompanhar quanto do mês já foi.',
  },
  {
    slug: 'fixos',
    label: 'Fixos',
    empty: 'Nenhum fixo cadastrado. Coloque o que se repete todo mês, como aluguel, internet e academia.',
  },
  {
    slug: 'caixinha',
    label: 'Caixinha',
    empty: 'A caixinha está vazia. Registre aqui o que foi guardado e o que saiu dela.',
  },
  {
    slug: 'documentos',
    label: 'Documentos',
    empty: 'Nenhum documento guardado. Contratos e comprovantes importantes podem ficar aqui.',
  },
  {
    slug: 'convite',
    label: 'Código de convite',
    empty: 'Ainda não há código de convite. Ele aparece aqui quando a casa for criada, para a outra pessoa entrar.',
  },
] as const;

/** Ajustes ficam fora das abas: barra simples com voltar. */
export function SettingsLayout() {
  const { pathname, search } = useLocation();
  const back = pathname === '/ajustes' ? `/${search}` : `/ajustes${search}`;
  return (
    <div className="min-h-dvh">
      {/* No desktop, a raiz de Ajustes não precisa de voltar: a barra lateral está ali. */}
      <header
        className={`sticky top-0 z-30 border-b border-line bg-paper pt-safe ${pathname === '/ajustes' ? 'lg:hidden' : ''}`}>
        <div className="mx-auto flex h-14 w-full max-w-[720px] items-center px-2">
          <Link
            to={back}
            className="inline-flex h-10 items-center gap-2 rounded-field px-2 text-[15px] text-ink hover:bg-sand">
            <ArrowLeftIcon size={20} aria-hidden />
            Voltar
          </Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-[720px] px-4 pt-6 pb-[calc(env(safe-area-inset-bottom)+32px)]">
        <Outlet />
      </main>
    </div>
  );
}

const THEME_OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'Do aparelho' },
  { value: 'light', label: 'Claro' },
  { value: 'dark', label: 'Escuro' },
];

export function SettingsScreen() {
  const account = useAccount();
  const [theme, setTheme] = useTheme();
  const { search } = useLocation();
  const { toast } = useToast();

  const signOut = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) toast('Não deu para sair. Tente de novo.');
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-3">
        <Avatar person={account} size="md" decorative />
        <div>
          <Text variant="title">Ajustes</Text>
          <Text variant="caption">{account.name}</Text>
        </div>
      </div>
      <RowList>
        {SETTINGS_SECTIONS.map((s) => (
          <Row
            key={s.slug}
            to={`/ajustes/${s.slug}${search}`}
            title={s.label}
            trailing={<CaretRightIcon size={16} className="text-ink-soft" aria-hidden />}
          />
        ))}
      </RowList>
      <Section label="Aparência">
        <Segmented label="Tema" value={theme} onChange={setTheme} options={THEME_OPTIONS} />
        <Text variant="caption">
          {theme === 'system'
            ? 'Segue o tema do celular ou do computador. Vale só para este aparelho.'
            : 'Vale só para este aparelho.'}
        </Text>
      </Section>
      <RowList>
        <Row onClick={() => void signOut()} title={<span className="text-coral">Sair</span>} />
      </RowList>
    </div>
  );
}

export function SettingsSectionScreen() {
  const { secao } = useParams();
  const section = SETTINGS_SECTIONS.find((s) => s.slug === secao);
  if (!section) return <Navigate to="/ajustes" replace />;
  return (
    <div className="flex flex-col gap-6">
      <Text variant="title">{section.label}</Text>
      <EmptyState>{section.empty}</EmptyState>
    </div>
  );
}
