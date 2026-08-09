import { createHash } from "node:crypto";

export type SecurityEventType =
  | "ADMIN_ACCESS_DENIED"
  | "ADMIN_ROLE_CHANGED"
  | "E2E_ENDPOINT_DENIED"
  | "INVALID_PUBLIC_TOKEN"
  | "RATE_LIMITED"
  | "SESSION_REVOKED"
  | "SIGN_IN";

export function securityHash(value: string) {
  return createHash("sha256")
    .update(`${process.env.AUTH_SECRET ?? "local-security-salt"}:${value}`)
    .digest("hex");
}

export function logSecurityEvent(
  type: SecurityEventType,
  details: Record<string, unknown> = {},
) {
  const entry = {
    level: "security",
    type,
    timestamp: new Date().toISOString(),
    ...details,
  };
  if (type === "RATE_LIMITED" || type.endsWith("DENIED"))
    console.warn(JSON.stringify(entry));
  else console.info(JSON.stringify(entry));
}
