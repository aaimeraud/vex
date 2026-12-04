import { fr } from "@/lib/typography";

// Supabase Auth error codes: https://supabase.com/docs/guides/auth/debugging/error-codes
// Translated from `error.code`, never from `error.message`, which is English
// and may change between versions.
const MESSAGES: Record<string, string> = {
  invalid_credentials: "E-mail ou mot de passe incorrect.",
  over_request_rate_limit: "Trop de tentatives. Réessaie dans quelques minutes.",
  over_email_send_rate_limit: "Trop de tentatives. Réessaie dans quelques minutes.",
  user_banned: "Ce compte est suspendu. Contacte Aimeraud.",
  user_not_found: "E-mail ou mot de passe incorrect.",
  email_not_confirmed: "Ce compte n'est pas encore activé. Contacte Aimeraud.",
  weak_password: "Ce mot de passe est trop faible : 12 caractères au minimum.",
  same_password: "Le nouveau mot de passe doit être différent de l'ancien.",
  session_expired: "Ta session a expiré. Reconnecte-toi.",
  request_timeout: "Le serveur met trop de temps à répondre. Réessaie.",
};

export const GENERIC_AUTH_ERROR = fr("Une erreur est survenue. Réessaie dans un instant.");

export function translateAuthError(code: string | undefined): string {
  const message = code === undefined ? undefined : MESSAGES[code];
  return message === undefined ? GENERIC_AUTH_ERROR : fr(message);
}
