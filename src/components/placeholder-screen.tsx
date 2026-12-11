import { EmptyState } from '@/components/screen-state';

/**
 * Tela provisória, até a funcionalidade ser implementada.
 * O nome da tela já está no cabeçalho; aqui só o que ela vai mostrar.
 */
export function PlaceholderScreen({ description }: { description: string }) {
  return <EmptyState title="Ainda não disponível" description={description} />;
}
