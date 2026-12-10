# Finanças a Dois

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
