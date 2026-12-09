import { supabase } from "@/integrations/supabase/client";
import type { Factor } from "@supabase/supabase-js";

export type MfaFactor = Factor;

export async function listMfaFactors() {
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error) throw error;
  return data;
}

export async function enrollTotp(friendlyName = "Autenticador") {
  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    friendlyName,
  });
  if (error) throw error;
  return data;
}

export async function verifyTotpEnrollment(factorId: string, code: string) {
  const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({
    factorId,
  });
  if (challengeError) throw challengeError;

  const { data, error } = await supabase.auth.mfa.verify({
    factorId,
    challengeId: challenge.id,
    code,
  });
  if (error) throw error;
  return data;
}

export async function unenrollFactor(factorId: string) {
  const { data, error } = await supabase.auth.mfa.unenroll({ factorId });
  if (error) throw error;
  return data;
}

export async function getMfaAssuranceLevel() {
  const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (error) throw error;
  return data;
}

export async function challengeAndVerifyMfa(factorId: string, code: string) {
  const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({
    factorId,
  });
  if (challengeError) throw challengeError;

  const { data, error } = await supabase.auth.mfa.verify({
    factorId,
    challengeId: challenge.id,
    code,
  });
  if (error) throw error;
  return data;
}

export async function getVerifiedTotpFactor() {
  const factors = await listMfaFactors();
  return factors.totp.find((f) => f.status === "verified") ?? null;
}

export async function needsMfaChallenge() {
  // Caminho rápido: AAL calculado localmente (sessão/JWT, sem chamada ao Auth). Só decide quando
  // já é aal2 (false) ou quando precisa de desafio (true). Não dispensa o desafio com base no cache
  // local de fatores (aal1/aal1): esse caso e qualquer dado ambíguo caem no fallback abaixo.
  try {
    const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (!error && data) {
      const { currentLevel, nextLevel } = data;
      if (nextLevel === "aal2" && currentLevel !== "aal2") return true;
      if (currentLevel === "aal2") return false;
    }
  } catch {
    // erro/exceção: usa o caminho completo abaixo
  }

  // Fallback (comportamento original): consulta os fatores no Auth.
  const factor = await getVerifiedTotpFactor();
  if (!factor) return false;

  const aal = await getMfaAssuranceLevel();
  return aal?.nextLevel === "aal2" && aal.currentLevel !== "aal2";
}
