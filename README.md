# nosso bolso

App web mobile-first, instalável como PWA, de controle financeiro pessoal e do casal (React + Vite + Supabase). Contexto e regras do projeto em [CLAUDE.md](CLAUDE.md).

## Como rodar

Requer Node.js 20.19+ (ou 22.12+).

1. Crie um projeto no [Supabase](https://supabase.com/dashboard) (plano gratuito).
2. Em **Project Settings > API**, copie a **Project URL** e a **anon/publishable key** (nunca a `service_role`).
3. Copie `.env.example` para `.env` e preencha:
   ```
   VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co
   VITE_SUPABASE_ANON_KEY=sua-anon-ou-publishable-key
   ```
4. Instale e rode:
   ```bash
   npm install
   npm run dev
   ```
5. Abra http://localhost:5173. Para testar no celular na mesma rede, rode `npm run dev -- --host` e acesse o IP do computador (o service worker do PWA só é ativado em HTTPS ou localhost, então a instalação de verdade se testa na URL da Vercel).

## Configuração do Supabase Auth

- **Authentication > Sign In / Providers > Email**: habilitado.
- **Authentication > URL Configuration**:
  - **Site URL**: a URL de produção da Vercel (ex.: `https://nosso-bolso.vercel.app`). Durante o desenvolvimento local, pode ser `http://localhost:5173`.
  - **Redirect URLs**: cadastre as duas, com curinga para cobrir `/nova-senha`:
    - `http://localhost:5173/**`
    - `https://SUA-URL.vercel.app/**`
- **Confirmação de e-mail**: com "Confirm email" ligado, o cadastro envia um link que volta para o app já logado. Para duas pessoas, desligar simplifica o uso.
- **Esqueci a senha**: o app envia um link que volta para `/nova-senha`, onde se define a nova senha. O template padrão de **Reset Password** (com `{{ .ConfirmationURL }}`) já funciona.
- O e-mail padrão do Supabase tem limite baixo de envios por hora; para uso pessoal costuma bastar.

## Deploy na Vercel

1. Importe o repositório na Vercel (framework detectado: Vite; build `npm run build`, saída `dist`).
2. Em **Settings > Environment Variables**, cadastre `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.
3. O `vercel.json` redireciona todas as rotas para `index.html` (necessário para abrir `/nova-senha` direto pelo link do e-mail).

## PWA

- Manifest e service worker gerados pelo `vite-plugin-pwa` no build. Só o app shell fica em cache; os dados vêm sempre do Supabase.
- Ícones provisórios gerados de `public/icon.svg`. Para trocar, substitua o SVG e rode o build de novo.

## Validação

```bash
npm run build
npm run typecheck
npm run lint
```
