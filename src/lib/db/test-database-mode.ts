type DatabaseEnvironment = Record<string, string | undefined>;

export function databaseNameFromUrl(value: string, label = "DATABASE_URL") {
  let url: URL;
  try { url = new URL(value); } catch { throw new Error(`${label} inválida`); }
  if (!/^postgres(?:ql)?:$/i.test(url.protocol)) throw new Error(`${label} deve usar PostgreSQL`);
  const databaseName = decodeURIComponent(url.pathname.replace(/^\//, "")).trim();
  if (!databaseName) throw new Error(`${label} não informa o banco`);
  return databaseName;
}

export function safeTestDatabaseInfo(value: string) {
  const databaseName = databaseNameFromUrl(value, "TEST_DATABASE_URL");
  if (databaseName.toLocaleLowerCase("en-US") !== "testdb") {
    throw new Error(`TEST_DATABASE_URL deve apontar para testdb; recebido ${databaseName}`);
  }
  return { databaseName, environment: "development-test" as const, testMode: true as const };
}

export function guardedTestDatabaseEnvironment(environment: DatabaseEnvironment) {
  const testDatabaseUrl = environment.TEST_DATABASE_URL?.trim();
  if (!testDatabaseUrl) throw new Error("TEST_DATABASE_URL é obrigatória para testes com banco");
  const info = safeTestDatabaseInfo(testDatabaseUrl);
  const originalDatabaseName = environment.DATABASE_URL
    ? databaseNameFromUrl(environment.DATABASE_URL)
    : null;
  return {
    info,
    originalDatabaseName,
    environment: {
      ...environment,
      DATABASE_URL: testDatabaseUrl,
      TEST_DATABASE_URL: testDatabaseUrl,
      USE_TEST_DATABASE: "1",
      DEV_TEST_MODE: "1",
      ALLOW_REAL_ANTHROPIC: "0",
      CONFIRM_SINGLE_ANTHROPIC_CALL: "0",
    },
  };
}
