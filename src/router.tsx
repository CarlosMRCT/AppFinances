import { createBrowserRouter, Navigate, type RouteObject } from 'react-router';

import { RequireSession, TabsLayout } from '@/routes/app-layout';
import { AuthLayout, ForgotPasswordScreen, SignInScreen, SignUpScreen } from '@/screens/auth';
import { CardScreen } from '@/screens/card';
import { ComponentsShowcase } from '@/screens/components-showcase';
import { HomeScreen } from '@/screens/home';
import { ImportScreen } from '@/screens/import';
import { LivingTogetherScreen } from '@/screens/living-together';
import { RouteError } from '@/screens/route-error';
import { SettingsLayout, SettingsScreen, SettingsSectionScreen } from '@/screens/settings';
import { BudgetSettingsScreen } from '@/screens/settings-budget';
import { DocumentsSettingsScreen } from '@/screens/settings-documents';
import { FixedSettingsScreen } from '@/screens/settings-fixed';
import { SavingsSettingsScreen } from '@/screens/settings-savings';

const routes: RouteObject[] = [
  {
    element: <AuthLayout />,
    errorElement: <RouteError />,
    children: [
      { path: '/entrar', element: <SignInScreen /> },
      { path: '/criar-conta', element: <SignUpScreen /> },
      { path: '/esqueci-a-senha', element: <ForgotPasswordScreen /> },
    ],
  },
  {
    element: <RequireSession />,
    errorElement: <RouteError />,
    children: [
      {
        element: <TabsLayout />,
        children: [
          { path: '/', element: <HomeScreen /> },
          { path: '/cartao', element: <CardScreen /> },
          { path: '/importar', element: <ImportScreen /> },
          { path: '/morar-juntos', element: <LivingTogetherScreen /> },
        ],
      },
      {
        path: '/ajustes',
        element: <SettingsLayout />,
        children: [
          { index: true, element: <SettingsScreen /> },
          { path: 'orcamento', element: <BudgetSettingsScreen /> },
          { path: 'fixos', element: <FixedSettingsScreen /> },
          { path: 'caixinha', element: <SavingsSettingsScreen /> },
          { path: 'documentos', element: <DocumentsSettingsScreen /> },
          { path: ':secao', element: <SettingsSectionScreen /> },
        ],
      },
    ],
  },
  ...(import.meta.env.DEV ? [{ path: '/componentes', element: <ComponentsShowcase /> }] : []),
  { path: '*', element: <Navigate to="/" replace /> },
];

export const router = createBrowserRouter(routes);
