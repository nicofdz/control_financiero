import type { SupabaseClient } from "@supabase/supabase-js";

export interface VerifiedAuthUser {
  id: string;
  email: string;
}

/**
 * Verifica la sesión JWT localmente con getClaims() (JWKS cacheado, ~1 ms)
 * evitando un round-trip de red a Supabase Auth en cada navegación o Server Action.
 */
export async function getVerifiedAuthUser(
  supabase: SupabaseClient,
): Promise<VerifiedAuthUser | null> {
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) {
    return null;
  }

  return {
    id: String(data.claims.sub),
    email: typeof data.claims.email === "string" ? data.claims.email : "",
  };
}
