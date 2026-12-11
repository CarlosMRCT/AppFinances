/** Conteúdo provisório, até a funcionalidade ser implementada. */
export function Placeholder({ title, description }: { title: string; description?: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
      <h2 className="text-xl font-semibold">{title}</h2>
      <p className="text-muted">{description ?? 'Em construção.'}</p>
    </div>
  );
}
