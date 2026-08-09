export type GlobalRole = "USER" | "ADMIN";

export function isAdmin(role: GlobalRole | null | undefined): boolean {
  return role === "ADMIN";
}

export function canAccessAdmin(role: GlobalRole | null | undefined): boolean {
  return isAdmin(role);
}

export function adminEmailAllowlist() {
  return new Set(
    (process.env.ADMIN_EMAIL_ALLOWLIST ?? "")
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean),
  );
}

export function isAdminEmailAllowed(email: string | null | undefined) {
  const allowlist = adminEmailAllowlist();
  if (!allowlist.size) return process.env.NODE_ENV !== "production";
  return Boolean(email && allowlist.has(email.trim().toLowerCase()));
}

export function canAccessAdminIdentity(
  role: GlobalRole | null | undefined,
  email: string | null | undefined,
) {
  return isAdmin(role) && isAdminEmailAllowed(email);
}
