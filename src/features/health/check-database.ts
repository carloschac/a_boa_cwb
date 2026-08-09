export interface DatabaseProbe {
  $queryRaw(query: TemplateStringsArray): Promise<unknown>;
}

export interface HealthResult {
  status: "ok" | "error";
  database: "up" | "down";
  timestamp: string;
}

export async function checkDatabaseHealth(
  database: DatabaseProbe,
): Promise<HealthResult> {
  const timestamp = new Date().toISOString();
  try {
    await database.$queryRaw`SELECT 1`;
    return { status: "ok", database: "up", timestamp };
  } catch {
    return { status: "error", database: "down", timestamp };
  }
}
