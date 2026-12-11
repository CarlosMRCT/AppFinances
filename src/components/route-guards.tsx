import { Navigate, Outlet, useLocation } from 'react-router';

import { Spinner } from '@/components/ui';
import { useAuth } from '@/providers/auth-provider';

function FullScreenLoading() {
  return (
    <div className="flex min-h-dvh items-center justify-center text-primary">
      <Spinner />
    </div>
  );
}

/** Rotas logadas: sem sessão, vai para /entrar (guardando de onde veio). */
export function RequireAuth() {
  const { session, loading } = useAuth();
  const location = useLocation();
  if (loading) return <FullScreenLoading />;
  if (!session) return <Navigate to="/entrar" replace state={{ from: location.pathname }} />;
  return <Outlet />;
}

/** Rotas de visitante (login, cadastro, esqueci a senha): com sessão, vai para o app. */
export function GuestOnly() {
  const { session, loading } = useAuth();
  const location = useLocation();
  if (loading) return <FullScreenLoading />;
  if (session) {
    const from = (location.state as { from?: string } | null)?.from;
    return <Navigate to={from && from !== '/entrar' ? from : '/'} replace />;
  }
  return <Outlet />;
}

/** Espera a sessão carregar sem redirecionar (usado em /nova-senha). */
export function WaitForAuth() {
  const { loading } = useAuth();
  if (loading) return <FullScreenLoading />;
  return <Outlet />;
}
