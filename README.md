# nosso bolso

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

As migrations ficam em `supabase/migrations` e são aplicadas pela Supabase CLI (nunca alterar o banco só pelo painel).

```bash
npx supabase login
npx supabase init            # só na primeira vez; não sobrescreve as migrations
npx supabase link --project-ref SEU_PROJECT_REF
npx supabase db push --remote
npx supabase gen types typescript --linked --schema public > src/types/database.ts
```

- `SEU_PROJECT_REF` é o trecho da URL do projeto (`https://SEU_PROJECT_REF.supabase.co`). O `link` pede a senha do banco (Project Settings > Database).
- Sem `--remote`, versões recentes da CLI tentam o banco local (Docker) e falham com `ECONNREFUSED 127.0.0.1:54322`.
- Depois de cada migration nova: `db push --remote` e regerar os tipos.
- A migration `20261214120000_import_attachments_debts.sql` cria o bucket privado `attachments` no Storage e as policies dele (só membros da casa leem e gravam em `household_id/AAAA/MM/arquivo`). Não precisa criar nada pelo painel.

## Importar extrato

Formatos lidos (aba Importar):

- **Nubank, conta (CSV)**: `Data,Valor,Identificador,Descrição`, data `DD/MM/AAAA`, valor com ponto e sinal.
- **Nubank, fatura (CSV)**: `date,title,amount`, data `AAAA-MM-DD`, compra positiva, pagamento negativo. "Parcela 2/4" vira compra parcelada com as parcelas que faltam.
- **OFX** (conta ou fatura) e **texto colado** do app do Nubank ou do Itaú (uma linha por lançamento ou blocos data/descrição/valor).

O layout dos CSVs foi conferido em ferramentas que importam esses arquivos, não em documentação oficial do Nubank. Se um arquivo não for reconhecido, abra-o num editor de texto e confira o cabeçalho.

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
