import { z } from "zod";

export interface CompleteZodIssue {
  path: string;
  code: string;
  expected: unknown;
  receivedType: string;
  receivedValue: unknown;
  message: string;
  issue: z.core.$ZodIssue;
}

export function completeZodIssues(
  error: z.ZodError,
  received: unknown,
): CompleteZodIssue[] {
  return error.issues.map((issue) => {
    const value = valueAtPath(received, issue.path);
    return {
      path: issue.path.length ? issue.path.map(String).join(".") : "<root>",
      code: issue.code,
      expected: expectedFromIssue(issue),
      receivedType: value === null ? "null" : Array.isArray(value) ? "array" : typeof value,
      receivedValue: printableValue(value),
      message: issue.message,
      issue,
    };
  });
}

export function parseWithCompleteZodDiagnostics<T>(
  label: string,
  schema: z.ZodType<T>,
  received: unknown,
): T {
  const parsed = schema.safeParse(received);
  if (parsed.success) {
    console.log(`${label}: VALID`);
    console.log(`${label}_ZOD_ISSUES=[]`);
    return parsed.data;
  }
  const issues = completeZodIssues(parsed.error, received);
  console.error(`${label}: INVALID`);
  console.error(`${label}_ZOD_ISSUES=${JSON.stringify(issues, null, 2)}`);
  throw new Error(`${label} incompatível com o schema atual (${issues.length} issue(s))`);
}

function valueAtPath(value: unknown, path: PropertyKey[]) {
  let current = value;
  for (const segment of path) {
    if (current === null || typeof current !== "object") return undefined;
    current = (current as Record<PropertyKey, unknown>)[segment];
  }
  return current;
}

function expectedFromIssue(issue: z.core.$ZodIssue) {
  if ("expected" in issue) return issue.expected;
  if ("values" in issue) return issue.values;
  if ("minimum" in issue) return { minimum: issue.minimum };
  if ("maximum" in issue) return { maximum: issue.maximum };
  if (issue.code === "unrecognized_keys") return "objeto sem chaves adicionais";
  return issue.code;
}

function printableValue(value: unknown) {
  if (typeof value === "string" && value.length > 200) return `${value.slice(0, 200)}…`;
  try {
    const serialized = JSON.stringify(value);
    return serialized && serialized.length > 500 ? `${serialized.slice(0, 500)}…` : value;
  } catch {
    return String(value);
  }
}
