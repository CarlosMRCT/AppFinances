import { ScreenState } from '@/components/screen-state';

/**
 * Estado vazio provisório, até a funcionalidade ser implementada.
 * O título da tela já está no cabeçalho; aqui não se repete.
 */
export function PlaceholderScreen({ description }: { description: string }) {
  return <ScreenState kind="empty" title="Em construção" message={description} />;
}
