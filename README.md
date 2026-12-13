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

## Rodar no VS Code

1. Instale o [Node.js LTS](https://nodejs.org) e o [Git](https://git-scm.com).
2. Clone e abra a pasta:
   ```bash
   git clone https://github.com/CarlosMRCT/AppFinances.git
   cd AppFinances
   code .
   ```
3. Aceite as extensões recomendadas (Tailwind CSS IntelliSense, ESLint).
4. Crie o `.env` (passo 3 acima) e rode `npm install` e `npm run dev` no terminal do VS Code (Ctrl+`).
5. Para conferir o build de produção, como o Vercel vai gerar:
   ```bash
   npm run build
   npm run preview
   ```
   e abra `http://localhost:4173`.

## Publicar no Vercel (plano Hobby, gratuito)

O `vercel.json` já define o build (`npm run build`), a pasta `dist` e o redirecionamento de todas as rotas para `index.html` (sem isso, recarregar `/cartao` dá 404).

1. Em [vercel.com](https://vercel.com), entre com o GitHub e clique em **Add New > Project**.
2. Importe o repositório `AppFinances` (autorize o acesso ao repositório se pedir).
3. Em **Environment Variables**, cadastre `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` com os mesmos valores do `.env`. Elas entram no código na hora do build: se mudar alguma, faça **Redeploy**.
4. Clique em **Deploy**. Cada push na branch de produção publica de novo; as outras branches geram links de preview.
5. No Supabase, em **Authentication > URL Configuration**, coloque a URL do Vercel (ex.: `https://seu-app.vercel.app`) em **Site URL** e em **Redirect URLs**. É para onde aponta o link de confirmação de cadastro.

## Banco de dados (migrations)

O schema fica versionado em `supabase/migrations`. Não altere tabelas pelo painel: crie uma migration nova.

1. Faça login no CLI e vincule a pasta ao projeto (o `project-ref` é o trecho da Project URL antes de `.supabase.co`; o CLI pede a senha do banco):
   ```bash
   npx supabase login
   npx supabase link --project-ref SEU_PROJECT_REF
   ```
2. Confira e aplique (o `--remote` manda para o projeto na nuvem; sem ele, versões recentes do CLI tentam o banco local no Docker):
   ```bash
   npx supabase db push --remote --dry-run
   npx supabase db push --remote
   ```
3. Gere os tipos de novo a partir do banco:
   ```bash
   npx supabase gen types typescript --linked > src/types/database.ts
   ```

Migrations atuais:
- `20261211120000_initial_schema.sql`: tabelas com RLS por casa, profiles, RPCs `create_household` e `join_household`.
- `20261211190000_home.sql`: números da aba Início (`home_summary`, `month_entries`, `budget_by_category`), orçamento (`set_budget`, `copy_budgets_from_previous_month`) e o autocompletar do Lançar (`description_suggestions`).
- `20261212140000_import_attachments_debts.sql`: bucket privado `attachments` do Storage com policies por casa (caminho `household_id/AAAA/MM/arquivo`), importação de extrato (`import_category_history`, `import_existing`, `import_card_bill`) e dívidas (`debts_overview`). O bucket é criado pela própria migration; não precisa criar pelo painel.

## Importar extrato

Aba Importar: colar texto do app do Nubank ou do Itaú, arquivo CSV ou OFX exportado pelo Nubank (extrato da conta ou fatura) ou "Testar com exemplo". Nada é gravado antes da revisão. No Nubank, o CSV da conta tem o cabeçalho `Data,Valor,Identificador,Descrição` e o da fatura `date,title,amount`; se o app mudar o formato, o parser fica em `src/lib/import/parse.ts`.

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
