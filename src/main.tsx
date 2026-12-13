import './styles.css';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router/dom';

import { ToastProvider } from '@/components/ui';
import { supabaseConfigured } from '@/lib/supabase';
import { startTheme } from '@/lib/theme';
import { AuthProvider } from '@/providers/auth-provider';
import { router } from '@/router';
import { SetupNotice } from '@/screens/setup-notice';

startTheme();

const queryClient = new QueryClient();
const root = document.getElementById('root');
if (!root) throw new Error('Elemento #root não encontrado');

// A vitrine de componentes funciona mesmo sem Supabase configurado.
const showSetup = !supabaseConfigured && !(import.meta.env.DEV && location.pathname === '/componentes');

createRoot(root).render(
  <StrictMode>
    {showSetup ? (
      <SetupNotice />
    ) : (
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <ToastProvider>
            <RouterProvider router={router} />
          </ToastProvider>
        </AuthProvider>
      </QueryClientProvider>
    )}
  </StrictMode>,
);
