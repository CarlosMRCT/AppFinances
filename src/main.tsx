import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';

import { AuthProvider } from '@/providers/auth-provider';
import { PeriodProvider } from '@/providers/period-provider';
import { router } from '@/router';
import '@/styles/index.css';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 1 },
  },
});

const root = document.getElementById('root');
if (!root) throw new Error('Elemento #root não encontrado');

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <PeriodProvider>
          {/* Coluna central de até 480 px; no desktop, centralizada com borda nas laterais. */}
          <div className="mx-auto min-h-dvh w-full max-w-[480px] bg-bg min-[481px]:border-x min-[481px]:border-line">
            <RouterProvider router={router} />
          </div>
        </PeriodProvider>
      </AuthProvider>
    </QueryClientProvider>
  </StrictMode>,
);
