const LEGACY_SSL_MODES = new Set(["prefer", "require", "verify-ca"]);

export function normalizeDatabaseUrl(value: string) {
  try {
    const url = new URL(value);
    if (
      (url.protocol === "postgresql:" || url.protocol === "postgres:") &&
      LEGACY_SSL_MODES.has(url.searchParams.get("sslmode") ?? "")
    )
      url.searchParams.set("sslmode", "verify-full");
    return url.toString();
  } catch {
    return value;
  }
}
