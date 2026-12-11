import { EmptyState, Screen } from '@/components/ui';

export default function CategoriesScreen() {
  return (
    <Screen>
      <EmptyState>
        Nenhuma categoria ainda. Mercado, casa, transporte: o que vocês criarem aqui vale para os dois.
      </EmptyState>
    </Screen>
  );
}
