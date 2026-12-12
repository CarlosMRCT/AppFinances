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

## Banco de dados

O schema fica versionado em `supabase/migrations`. Para aplicar no projeto do Supabase:

- **Pelo painel**: abra **SQL Editor**, cole o conteúdo de cada arquivo de `supabase/migrations` em ordem e rode.
- **Pela CLI**: `npx supabase link --project-ref <ref-do-projeto>` e depois `npx supabase db push`.

No primeiro acesso, o app chama `ensure_household()`, que cria a casa do usuário com as categorias padrão (Mercado, Comida fora, Casa etc.).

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
