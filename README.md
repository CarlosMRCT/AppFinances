# Finanças a Dois

App mobile (Expo + Supabase) de controle financeiro pessoal e do casal. Contexto e regras do projeto em [CLAUDE.md](CLAUDE.md).

## Como rodar

1. Crie um projeto no [Supabase](https://supabase.com/dashboard) (plano gratuito).
2. Em **Project Settings > API**, copie a **Project URL** e a **anon/publishable key** (nunca a `service_role`).
3. Copie `.env.example` para `.env` e preencha:
   ```
   EXPO_PUBLIC_SUPABASE_URL=...
   EXPO_PUBLIC_SUPABASE_ANON_KEY=...
   ```
4. Instale e rode:
   ```bash
   npm install
   npx expo start
   ```
5. Abra no celular com o app **Expo Go** (leia o QR code).

## Banco de dados (migrations)

O schema fica versionado em `supabase/migrations`. Não altere tabelas pelo painel: crie uma migration nova.

### Aplicar as migrations no projeto do Supabase

1. Faça login no CLI (abre o navegador para autorizar):
   ```bash
   npx supabase login
   ```
2. Vincule a pasta ao seu projeto. O `project-ref` é o trecho da Project URL antes de `.supabase.co` (também aparece em **Project Settings > General**). O CLI pede a senha do banco (a que você definiu ao criar o projeto; dá para redefinir em **Project Settings > Database**):
   ```bash
   npx supabase link --project-ref SEU_PROJECT_REF
   ```
3. Confira o que será aplicado e aplique:
   ```bash
   npx supabase db push --dry-run
   npm run db:push
   ```
4. Gere os tipos de novo a partir do banco (deve dar o mesmo `src/types/database.ts`, só mudando a formatação):
   ```bash
   npm run db:types
   ```
5. Confira no painel: **Table Editor** lista as tabelas com o selo de RLS ativo, e **Database > Functions** mostra `create_household` e `join_household`.

Contas criadas antes da migration ganham um profile automaticamente na própria migration.

### O que a migration inicial cria

- Tabelas com RLS: o acesso é só para membros da casa (`is_household_member`); `monthly_reconciliations` só para o próprio dono.
- `profiles` criado por trigger no cadastro, com o nome enviado no `signUp`.
- RPCs `create_household(name)` (gera o código de convite de 6 caracteres e cria as categorias padrão) e `join_household(invite_code)` (máximo de 2 pessoas por casa).
- `household_id` e `owner_id` têm default (casa e usuário logados): o app não precisa enviá-los.
- Parcelas do cartão (`card_installments`) são geradas pelo banco a partir da compra.

## Configuração do Supabase Auth

- **Authentication > Sign In / Providers > Email**: habilitado.
- **Confirmação de e-mail**: com "Confirm email" ligado, o cadastro pede para confirmar pelo link antes de entrar. Para duas pessoas, desligar simplifica o uso.
- **Esqueci a senha**: o app usa código (OTP), não link. Em **Authentication > Emails > Reset Password**, inclua `{{ .Token }}` no corpo do e-mail, por exemplo: `Seu código para redefinir a senha: {{ .Token }}`.
- O e-mail padrão do Supabase tem limite baixo de envios por hora; para uso pessoal costuma bastar.

## Validação

```bash
npx tsc --noEmit
npx expo lint
```
