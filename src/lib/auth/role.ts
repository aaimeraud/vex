// The role lives in `app_metadata`, which only the service_role key can
// write (admin script). `user_metadata` is editable by the user, so it is
// never trusted.

export type Role = "responder" | "user";

type ClaimsLike = {
  app_metadata?: Record<string, unknown> | undefined;
  [key: string]: unknown;
};

export function roleFromClaims(claims: ClaimsLike): Role {
  return claims.app_metadata?.role === "responder" ? "responder" : "user";
}

export function homePathFor(role: Role): "/admin" | "/" {
  return role === "responder" ? "/admin" : "/";
}
