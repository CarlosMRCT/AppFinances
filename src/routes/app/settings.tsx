import { useState } from 'react';

import { Page } from '@/components/page';
import { Button } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth-provider';

export default function SettingsPage() {
  const { session } = useAuth();
  const [signingOut, setSigningOut] = useState(false);

  const signOut = async () => {
    if (!window.confirm('Deseja sair da sua conta?')) return;
    setSigningOut(true);
    await supabase.auth.signOut();
    setSigningOut(false);
  };

  return (
    <Page title="Configurações" backTo="/mais">
      <div className="flex flex-col gap-4 p-4">
        <section className="flex flex-col gap-1 rounded-xl border border-line bg-surface p-4">
          <h2 className="text-sm text-muted">Conta</h2>
          <p>{session?.user.email}</p>
        </section>
        <section className="flex flex-col gap-1 rounded-xl border border-line bg-surface p-4">
          <h2 className="text-sm text-muted">Código de convite da casa</h2>
          <p className="text-muted">Disponível depois de criar a casa.</p>
        </section>
        <Button loading={signingOut} onClick={signOut}>
          Sair
        </Button>
      </div>
    </Page>
  );
}
