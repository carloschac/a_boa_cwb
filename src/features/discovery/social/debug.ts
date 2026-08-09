import { sanitizeAuditValue } from "./audit-report";

export function isSocialDebugEnabled(environment: NodeJS.ProcessEnv = process.env) {
  if (environment.NODE_ENV === "production") return false;
  return environment.NODE_ENV === "development"
    || environment.NODE_ENV === "test"
    || environment.DEV_TEST_MODE === "1"
    || environment.E2E_TEST_MODE === "1";
}

export function buildSocialDebugText(value: unknown) {
  return JSON.stringify(sanitizeAuditValue(value), null, 2);
}
