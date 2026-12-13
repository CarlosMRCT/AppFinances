# nosso bolso

App web (mobile first) de controle financeiro pessoal e do casal, para duas pessoas (Carlos e Clara). Substitui uma planilha do Excel que tinha: controle mensal de entradas, fixos, cartão de crédito com parcelas, gastos do dia a dia, caixinha, saldo e % gasto com semáforo, orçamento por categoria, gastos por forma de pagamento, lançamentos previstos x realizados, conferência com o extrato do banco, divisão da fatura por responsável (ex.: parte da mãe, reembolsada) e uma simulação de custos de morar juntos.

## Stack
- Vite + React + TypeScript (strict) + React Router. Tailwind CSS v4 só com os tokens de `src/styles.css`.
- Supabase (plano gratuito): Postgres, Auth (e-mail e senha) e Row Level Security. Cliente: @supabase/supabase-js.
- Estado de servidor: TanStack Query. Formulários: react-hook-form + zod.
- Componentes base em `src/components/ui` (índice em `src/components/ui/index.ts`). Telas novas usam esses componentes; não criar estilos soltos que dupliquem o que já existe lá. Vitrine em `/componentes` (só em desenvolvimento).
- Sem testes automatizados neste projeto. Validação: `npm run build`, `npx tsc --noEmit` e `npm run lint` sem erros, e teste manual no navegador do celular (390 px) e no desktop.

## Regras de domínio (não negociáveis)
- Dinheiro sempre em centavos (integer). Nunca float. Formatação em pt-BR (R$ 1.234,56).
- Datas no fuso America/Sao_Paulo. Mês de competência no formato YYYY-MM.
- Totais e resumos são calculados a partir dos lançamentos (query/view), nunca digitados. Na planilha, intervalos de fórmula errados faziam gastos sumirem dos totais: o app não pode ter esse tipo de erro.
- Divisão por zero (orçamento 0) mostra "sem orçamento", nunca erro.
- Categorias vêm do banco, editáveis pelo usuário, iguais para os dois membros da casa.

## Convenções
- Interface em português brasileiro. Código e nomes de tabelas em inglês.
- Migrations SQL versionadas em supabase/migrations. Nunca alterar o banco só pelo painel.
- Chaves: só a anon/publishable key no app, via .env (VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY). .env fica no .gitignore; manter .env.example. Nunca usar a service_role key no app.
- Commits pequenos e descritivos.

## Design
Direção: caderno de contas da casa. Papel, tinta e carimbo. Nada de cara de template de IA.
- Cores: fundo papel #F8F7F4, superfície #FFFFFF, linha #E5E1D8, areia #EFECE6, tinta #1C1917, texto secundário #57534E. Verde floresta #1B4332 (marca, entrada, ok), terracota #A8482A (saída, alerta), ocre #876412 (previsto, atenção). Cor só com significado: nunca decorativa. Todo texto colorido passa de 4,5:1 sobre papel, superfície e areia (WCAG AA); ao mudar uma cor, confira o contraste.
- Pessoas: Clara = terracota, Cadu = verde floresta, Casal = tinta. Sempre a mesma cor, com a inicial num círculo pequeno, nunca emoji.
- Tipografia: Fraunces (@fontsource-variable/fraunces) só para o nome do app, títulos de tela e o valor principal de cada tela. IBM Plex Sans (@fontsource/ibm-plex-sans) para todo o resto. Valores com font-variant-numeric: tabular-nums, alinhados à direita. Sem Inter, sem fonte do Google via CDN.
- Forma: raio 10 em cards, 8 em campos e botões. Nada de pílula arredondada em tudo: chip arredondado só em filtros. Sem sombras difusas: separe com borda de 1px ou com fundo areia. Sem gradientes, sem glassmorphism, sem backdrop-blur.
- Layout: listas no estilo extrato (linha, divisor, valor à direita) em vez de card dentro de card. Alinhamento à esquerda. Espaçamento em múltiplos de 4.
- Ícones: um único set (@phosphor-icons/react, peso "regular"), poucos e só quando ajudam a ler. Nunca usar caracteres como ✓ ↗ ⇄ ≡ como ícone.
- Texto: português do dia a dia do casal, curto, sem marketing ("Importar extrato", não "Importador inteligente"; "Tudo certo com o banco", não "Batido ✓"). Sem exclamação, sem emoji.
- Movimento: só onde explica algo (gaveta abrindo, barra enchendo), 150 a 220 ms, respeitando prefers-reduced-motion.
- Tema claro apenas por enquanto.

### Como isso está no código
- Tokens Tailwind: `paper`, `surface`, `line`, `sand`, `ink`, `ink-soft`, `forest`, `terracotta`, `ochre`; raios `rounded-card` (10), `rounded-field` (8), `rounded-full` (só chip e avatar); fontes `font-display` (Fraunces) e `font-sans` (Plex). Paleta, raios, sombras e blur padrão do Tailwind foram apagados: `shadow-*`, `rounded-3xl`, `bg-blue-500`, `backdrop-blur-*` não existem.
- Utilitários próprios: `tabular`, `pt-safe`, `pb-safe` (safe area do iPhone).
- Navegação: abas Início (/), Cartão (/cartao), Importar (/importar), Morar juntos (/morar-juntos); Ajustes (/ajustes) pelo avatar. Mês e visão ficam na URL: `?mes=2026-12&visao=casal` (ou o slug da pessoa). Use `usePeriod()` para ler e trocar.
- Estado vazio: uma frase útil escrita à mão, com `<EmptyState>`, sem ilustração.
- Números das telas: RPCs do Postgres (ex.: `home_summary`, `month_entries`, `budget_by_category`), lidas pelos hooks de `src/lib/ledger.ts`. O front não soma valores; percentuais também vêm prontos. Visão: `p_person` = user_id da pessoa, nulo = Casal.
