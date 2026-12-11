import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    'Faltam VITE_SUPABASE_URL e/ou VITE_SUPABASE_ANON_KEY. Copie .env.example para .env e preencha.',
  );
}

/**
 * Sessão salva no localStorage (padrão do supabase-js no navegador).
 * detectSessionInUrl lê o token que volta nos links de confirmação de e-mail e de redefinição de senha.
 * Fluxo implícito: o link funciona mesmo se aberto em outro aparelho/navegador.
 */
export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    flowType: 'implicit',
  },
});
