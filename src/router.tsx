import { createBrowserRouter, Navigate } from 'react-router';

import { AppShell } from '@/components/app-shell';
import { GuestOnly, RequireAuth, WaitForAuth } from '@/components/route-guards';
import CardPage from '@/routes/app/card';
import MorePage from '@/routes/app/more';
import { MORE_ITEMS } from '@/routes/app/more-items';
import MorePlaceholderPage from '@/routes/app/more-placeholder';
import SettingsPage from '@/routes/app/settings';
import SummaryPage from '@/routes/app/summary';
import TransactionsPage from '@/routes/app/transactions';
import ForgotPasswordPage from '@/routes/auth/forgot-password';
import NewPasswordPage from '@/routes/auth/new-password';
import SignInPage from '@/routes/auth/sign-in';
import SignUpPage from '@/routes/auth/sign-up';

export const router = createBrowserRouter([
  {
    element: <GuestOnly />,
    children: [
      { path: '/entrar', element: <SignInPage /> },
      { path: '/cadastro', element: <SignUpPage /> },
      { path: '/esqueci-a-senha', element: <ForgotPasswordPage /> },
    ],
  },
  {
    // Acessível com ou sem sessão: o link de redefinição abre uma sessão de recuperação.
    element: <WaitForAuth />,
    children: [{ path: '/nova-senha', element: <NewPasswordPage /> }],
  },
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AppShell />,
        children: [
          { path: '/', element: <SummaryPage /> },
          { path: '/lancamentos', element: <TransactionsPage /> },
          { path: '/cartao', element: <CardPage /> },
          { path: '/mais', element: <MorePage /> },
          ...MORE_ITEMS.map((item) => ({
            path: `/mais/${item.path}`,
            element: <MorePlaceholderPage title={item.label} description={item.description} />,
          })),
          { path: '/mais/configuracoes', element: <SettingsPage /> },
        ],
      },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
]);
