import { supabase } from "@/integrations/supabase/client";

/**
 * Usuário logado lido da sessão local (sem round-trip ao servidor).
 * Preferir ao `supabase.auth.getUser()`, que faz uma chamada de rede a cada uso.
 * A autorização real continua sendo feita pelo RLS no banco.
 * Use `supabase.auth.getUser()` apenas quando a validação no servidor for necessária (ex.: MFA).
 */
export async function getCurrentUser() {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return session?.user ?? null;
}

export async function getCurrentUserId(): Promise<string | null> {
  return (await getCurrentUser())?.id ?? null;
}
