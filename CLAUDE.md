# nosso bolso

App mobile de controle financeiro pessoal e do casal, para duas pessoas (Carlos e Clara). Substitui uma planilha do Excel que tinha: controle mensal de entradas, fixos, cartão de crédito com parcelas, gastos do dia a dia, caixinha, saldo e % gasto com semáforo, orçamento por categoria, gastos por forma de pagamento, lançamentos previstos x realizados, conferência com o extrato do banco, divisão da fatura por responsável (ex.: parte da mãe, reembolsada) e uma simulação de custos de morar juntos.

## Stack
- Expo (SDK estável mais recente) + React Native + TypeScript (strict) + Expo Router.
- Supabase (plano gratuito): Postgres, Auth (e-mail e senha) e Row Level Security. Cliente: @supabase/supabase-js.
- Estado de servidor: TanStack Query. Formulários: react-hook-form + zod.
- Sem testes automatizados neste projeto. Validação: `npx tsc --noEmit` e `npx expo lint` sem erros, e teste manual no Expo Go.

## Regras de domínio (não negociáveis)
- Dinheiro sempre em centavos (integer). Nunca float. Formatação em pt-BR (R$ 1.234,56).
- Datas no fuso America/Sao_Paulo. Mês de competência no formato YYYY-MM.
- Totais e resumos são calculados a partir dos lançamentos (query/view), nunca digitados. Na planilha, intervalos de fórmula errados faziam gastos sumirem dos totais: o app não pode ter esse tipo de erro.
- Divisão por zero (orçamento 0) mostra "sem orçamento", nunca erro.
- Categorias vêm do banco, editáveis pelo usuário, iguais para os dois membros da casa.

## Convenções
- Interface em português brasileiro. Código e nomes de tabelas em inglês.
- Migrations SQL versionadas em supabase/migrations. Nunca alterar o banco só pelo painel.
- Chaves: só a anon/publishable key no app, via .env (EXPO_PUBLIC_SUPABASE_URL, EXPO_PUBLIC_SUPABASE_ANON_KEY). .env fica no .gitignore; manter .env.example. Nunca usar a service_role key no app.
- Commits pequenos e descritivos.

## Design
Direção: caderno de contas da casa. Papel, tinta e carimbo. Nada de cara de template de IA. Vale para todas as telas. Tokens em `src/theme`, componentes base em `src/components/ui`: use-os em vez de estilos soltos.
- Cores: fundo papel #F8F7F4, superfície #FFFFFF, linha #E5E1D8, areia #EFECE6, tinta #1C1917, texto secundário #57534E. Verde floresta #1B4332 (marca, entrada, ok), terracota #B8522E (saída, alerta), ocre #9A7218 (previsto, atenção). Cor só com significado: nunca decorativa.
- Pessoas: Clara = terracota, Cadu = verde floresta, Casal = tinta. Sempre a mesma cor, com a inicial num círculo pequeno, nunca emoji.
- Tipografia: Fraunces (@expo-google-fonts/fraunces) só para o nome do app, títulos de tela e o valor principal de cada tela. IBM Plex Sans (@expo-google-fonts/ibm-plex-sans) para todo o resto. Valores com algarismos tabulares, alinhados à direita. Sem Inter.
- Forma: raio 10 em cards, 8 em campos e botões. Nada de pílula arredondada em tudo: chip arredondado só em filtros. Sem sombras difusas: separe com borda de 1px ou com fundo areia. Sem gradientes, sem glassmorphism, sem blur.
- Layout: listas no estilo extrato (linha, divisor, valor à direita) em vez de card dentro de card. Alinhamento à esquerda. Espaçamento em múltiplos de 4.
- Ícones: um único set (phosphor-react-native, peso "regular"), poucos e só quando ajudam a ler. Nunca usar caracteres como ✓ ↗ ⇄ ≡ como ícone.
- Texto: português do dia a dia do casal, curto, sem marketing ("Importar extrato", não "Importador inteligente"; "Tudo certo com o banco", não "Batido ✓"). Sem exclamação, sem emoji.
- Movimento: só onde explica algo (bottom sheet abrindo, barra enchendo). Haptics leve (expo-haptics) ao salvar e ao dar baixa.
- Tema claro apenas por enquanto.
- Telas vazias: uma frase útil escrita à mão (componente `EmptyState`), sem ilustração genérica.
