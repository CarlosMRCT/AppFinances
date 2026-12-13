import { useEffect } from 'react';
import { Navigate, Outlet, useLocation, useSearchParams } from 'react-router';

import { BottomNav } from '@/components/bottom-nav';
import { Sidebar } from '@/components/sidebar';
import { Header } from '@/components/ui';
import { useHousehold } from '@/lib/household';
import { useGenerateRecurring } from '@/lib/ledger';
import { useAccount } from '@/lib/use-account';
import { formatMonth } from '@/lib/month';
import { usePeriod } from '@/lib/use-period';
import { useAuth } from '@/providers/auth-provider';
import { LaunchProvider, useLaunch } from '@/providers/launch-provider';

/** Exige sessão. Sem sessão, vai para /entrar. */
export function RequireSession() {
  const { session, loading } = useAuth();
  const location = useLocation();
  if (loading) return null;
  if (!session) return <Navigate to="/entrar" replace state={{ from: location }} />;
  return (
    <LaunchProvider>
      <Sidebar />
      <div className="lg:pl-60">
        <Outlet />
      </div>
    </LaunchProvider>
  );
}

/** Abas: header fixo em cima, conteúdo, barra de abas embaixo. */
export function TabsLayout() {
  const period = usePeriod();
  const account = useAccount();
  const { openLaunch } = useLaunch();
  const { search } = useLocation();
  const [params, setParams] = useSearchParams();
  const { householdId } = useHousehold();

  // Primeira vez que o mês abre: os fixos ativos viram previstos (o banco não duplica).
  useGenerateRecurring(period.month, Boolean(householdId));

  // Grava mês e visão na URL já na primeira visita, para o link copiado abrir no mesmo lugar.
  useEffect(() => {
    // Antes de a casa carregar, a visão da URL ainda não tem pessoa: não sobrescrever.
    if (!period.ready) return;
    if (params.get('mes') !== period.month || params.get('visao') !== period.person.slug) {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set('mes', period.month);
          next.set('visao', period.person.slug);
          return next;
        },
        { replace: true },
      );
    }
  }, [params, period.ready, period.month, period.person.slug, setParams]);

  return (
    <div className="min-h-dvh">
      <Header
        monthLabel={formatMonth(period.month)}
        monthClosed={period.closed}
        onPreviousMonth={period.previousMonth}
        onNextMonth={period.nextMonth}
        onLaunch={() => openLaunch(period.personId)}
        account={account}
        accountHref={`/ajustes${search}`}
        people={period.people}
        view={period.person.slug}
        onViewChange={period.setView}
      />
      <Outlet />
      <BottomNav />
    </div>
  );
}
