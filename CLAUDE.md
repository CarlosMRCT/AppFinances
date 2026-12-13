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
Direção: caderno de contas da casa, à noite. Marinho, tinta clara e carimbo. Nada de cara de template de IA.
- Tema: claro e escuro. Por padrão segue o aparelho; em Ajustes > Aparência dá para forçar Claro ou Escuro (fica no navegador, por aparelho). O index.html aplica o tema antes do primeiro desenho para não piscar.
- Cores (claro / escuro): fundo papel #F3F5F9 / #0D1322, superfície #FFFFFF / #141C2F, linha #D5DBE8 / #283454, areia (faixas e trilhos) #E7EBF3 / #1B2540, peça selecionada #FFFFFF / #2C3A60, tinta #111A2E / #E6E9F2, texto secundário #4B5571 / #A1AAC1. Azul #2346B0 / #86A8F7 (marca, botões, links, aba ativa, foco), verde #1C7048 / #63CC9D (entrada, ok), coral #B23F27 / #F2907A (saída, alerta), âmbar #915D00 / #E2B65A (previsto, atenção). Cor só com significado: nunca decorativa. Todo texto colorido passa de 4,5:1 sobre papel, superfície e areia nos dois temas (WCAG AA); ao mudar uma cor, confira o contraste.
- Pessoas: Clara = coral, Cadu = azul, Casal = tinta (anel, não círculo cheio). Sempre a mesma cor, com a inicial num círculo pequeno (duas letras quando a inicial se repete na casa), nunca emoji. No banco, profile_color ainda usa os nomes antigos (forest, terracotta); src/lib/household.ts converte.
- Tipografia: Bricolage Grotesque (@fontsource-variable/bricolage-grotesque, eixo óptico) só para o nome do app (`<Wordmark>`), títulos de tela e o valor principal de cada tela. Figtree (@fontsource-variable/figtree) para todo o resto. Valores com font-variant-numeric: tabular-nums, alinhados à direita. Sem Inter, sem fonte do Google via CDN.
- Forma: raio 10 em cards, 8 em campos e botões. Nada de pílula arredondada em tudo: chip arredondado só em filtros. Sem sombras difusas: separe com borda de 1px ou com fundo areia. Sem gradientes, sem glassmorphism, sem backdrop-blur.
- Layout: listas no estilo extrato (linha, divisor, valor à direita) em vez de card dentro de card. Alinhamento à esquerda. Espaçamento em múltiplos de 4.
- Ícones: um único set (@phosphor-icons/react, peso "regular"), poucos e só quando ajudam a ler. Nunca usar caracteres como ✓ ↗ ⇄ ≡ como ícone.
- Texto: português do dia a dia do casal, curto, sem marketing ("Importar extrato", não "Importador inteligente"; "Tudo certo com o banco", não "Batido ✓"). Sem exclamação, sem emoji.
- Movimento: só onde explica algo (gaveta abrindo, barra enchendo), 150 a 220 ms, respeitando prefers-reduced-motion.

### Como isso está no código
- Tokens Tailwind: `paper`, `surface`, `line`, `sand`, `raised`, `ink`, `ink-soft`, `blue`, `green`, `coral`, `amber`, `scrim` (fundo atrás de gaveta e diálogo). As mesmas classes valem nos dois temas: o valor de cada token muda em `:root[data-theme='dark']` em `src/styles.css`. Nunca escreva hex nem `dark:` nas telas; raios `rounded-card` (10), `rounded-field` (8), `rounded-full` (só chip e avatar); fontes `font-display` (Bricolage Grotesque) e `font-sans` (Figtree). Paleta, raios, sombras e blur padrão do Tailwind foram apagados: `shadow-*`, `rounded-3xl`, `bg-red-500`, `bg-blue-500`, `backdrop-blur-*` não existem (só `bg-blue`, o token).
- Utilitários próprios: `tabular`, `pt-safe`, `pb-safe` (safe area do iPhone). `--tabbar-h` é a altura da barra de abas de baixo (64 px no celular, 0 no desktop): use-a para reservar espaço embaixo.
- Navegação: abas Início (/), Cartão (/cartao), Importar (/importar), Morar juntos (/morar-juntos), definidas em `src/lib/tabs.ts`; Ajustes (/ajustes) pelo avatar. Abaixo de 1024 px: header com nome, Lançar e avatar, e barra de abas embaixo. A partir de 1024 px: barra lateral (`src/components/sidebar.tsx`) com nome, Lançar, abas e Ajustes. Mês e visão ficam na URL: `?mes=2026-12&visao=casal` (ou o slug da pessoa). Use `usePeriod()` para ler e trocar.
- Estado vazio: uma frase útil escrita à mão, com `<EmptyState>`, sem ilustração.
- Números das telas: RPCs do Postgres (ex.: `home_summary`, `month_entries`, `budget_by_category`), lidas pelos hooks de `src/lib/ledger.ts`. O front não soma valores; percentuais também vêm prontos. Visão: `p_person` = user_id da pessoa, nulo = Casal.
