import { Outlet } from 'react-router';

import { TabBar } from '@/components/tab-bar';

/** Layout das telas logadas: conteúdo rolável + barra de abas. */
export function AppShell() {
  return (
    <div className="flex min-h-dvh flex-col pb-[calc(4rem+env(safe-area-inset-bottom))]">
      <Outlet />
      <TabBar />
    </div>
  );
}
