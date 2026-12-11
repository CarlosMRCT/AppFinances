import { createBrowserRouter, Navigate, type RouteObject } from 'react-router';

import { RequireSession, TabsLayout } from '@/routes/app-layout';
import { AuthLayout, ForgotPasswordScreen, SignInScreen, SignUpScreen } from '@/screens/auth';
import { CardScreen } from '@/screens/card';
import { ComponentsShowcase } from '@/screens/components-showcase';
import { HomeScreen } from '@/screens/home';
import { ImportScreen } from '@/screens/import';
import { LivingTogetherScreen } from '@/screens/living-together';
import { SettingsLayout, SettingsScreen, SettingsSectionScreen } from '@/screens/settings';

const routes: RouteObject[] = [
  {
    element: <AuthLayout />,
    children: [
      { path: '/entrar', element: <SignInScreen /> },
      { path: '/criar-conta', element: <SignUpScreen /> },
      { path: '/esqueci-a-senha', element: <ForgotPasswordScreen /> },
    ],
  },
  {
    element: <RequireSession />,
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
          { path: ':secao', element: <SettingsSectionScreen /> },
        ],
      },
    ],
  },
  ...(import.meta.env.DEV ? [{ path: '/componentes', element: <ComponentsShowcase /> }] : []),
  { path: '*', element: <Navigate to="/" replace /> },
];

export const router = createBrowserRouter(routes);
