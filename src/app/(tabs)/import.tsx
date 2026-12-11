import { EmptyState, Screen, Section } from '@/components/ui';

export default function ImportScreen() {
  return (
    <Screen title="Importar & Dívidas">
      <Section title="Extrato do banco">
        <EmptyState>
          Nenhum extrato importado. Baixe o arquivo no app do banco e traga aqui para conferir com o que foi lançado.
        </EmptyState>
      </Section>
      <Section title="Dívidas">
        <EmptyState>Ninguém deve nada por enquanto. Empréstimos e parcelas a receber ficam anotados aqui.</EmptyState>
      </Section>
    </Screen>
  );
}
