import { useRouteError } from 'react-router';

import { Button, EmptyState, Wordmark } from '@/components/ui';

/** Erro inesperado numa tela: frase curta e um jeito de voltar, em vez da tela técnica do React Router. */
export function RouteError() {
  const error = useRouteError();
  console.error(error);
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col justify-center gap-4 px-4">
      <Wordmark size="lg" />
      <EmptyState
        action={
          <div className="flex gap-2">
            <Button size="sm" onClick={() => window.location.reload()}>
              Recarregar
            </Button>
            <Button size="sm" variant="secondary" onClick={() => window.location.assign('/')}>
              Ir para o Início
            </Button>
          </div>
        }>
        Algo deu errado nesta tela. O que já estava salvo continua lá.
      </EmptyState>
    </main>
  );
}
