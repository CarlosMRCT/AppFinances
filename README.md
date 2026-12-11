# nosso bolso

App web, pensado primeiro para o celular (Vite + React + Supabase), de controle financeiro pessoal e do casal. Contexto e regras do projeto em [CLAUDE.md](CLAUDE.md).

## Como rodar

1. Crie um projeto no [Supabase](https://supabase.com/dashboard) (plano gratuito).
2. Em **Project Settings > API**, copie a **Project URL** e a **anon/publishable key** (nunca a `service_role`).
3. Copie `.env.example` para `.env` e preencha:
   ```
   VITE_SUPABASE_URL=...
   VITE_SUPABASE_ANON_KEY=...
   ```
4. Instale e rode:
   ```bash
   npm install
   npm run dev
   ```
5. Abra `http://localhost:5173`. Para testar no celular na mesma rede, rode `npm run dev -- --host` e abra o endereço de rede que aparecer.

A vitrine dos componentes base fica em `http://localhost:5173/componentes` (só em desenvolvimento, funciona sem Supabase).

## Banco de dados (migrations)

O schema fica versionado em `supabase/migrations`. Não altere tabelas pelo painel: crie uma migration nova.

1. Faça login no CLI e vincule a pasta ao projeto (o `project-ref` é o trecho da Project URL antes de `.supabase.co`; o CLI pede a senha do banco):
   ```bash
   npx supabase login
   npx supabase link --project-ref SEU_PROJECT_REF
   ```
2. Confira e aplique:
   ```bash
   npx supabase db push --dry-run
   npx supabase db push
   ```
3. Gere os tipos de novo a partir do banco:
   ```bash
   npx supabase gen types typescript --linked > src/types/database.ts
   ```

Migrations atuais:
- `20261211120000_initial_schema.sql`: tabelas com RLS por casa, profiles, RPCs `create_household` e `join_household`.
- `20261211190000_home.sql`: números da aba Início (`home_summary`, `month_entries`, `budget_by_category`), orçamento (`set_budget`, `copy_budgets_from_previous_month`) e o autocompletar do Lançar (`description_suggestions`).

## Configuração do Supabase Auth

- **Authentication > Sign In / Providers > Email**: habilitado.
- **Confirmação de e-mail**: com "Confirm email" ligado, o cadastro pede para confirmar pelo link antes de entrar. Para duas pessoas, desligar simplifica o uso.
- **Esqueci a senha**: o app usa código (OTP), não link. Em **Authentication > Emails > Reset Password**, inclua `{{ .Token }}` no corpo do e-mail, por exemplo: `Seu código para redefinir a senha: {{ .Token }}`.
- O e-mail padrão do Supabase tem limite baixo de envios por hora; para uso pessoal costuma bastar.

## Validação

```bash
npm run build
npx tsc --noEmit
npm run lint
```
