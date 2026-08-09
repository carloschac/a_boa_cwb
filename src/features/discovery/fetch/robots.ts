import { assertSafeRemoteUrl } from "../security/ssrf";

export async function isAllowedByRobots(urlValue: string, fetchImpl: typeof fetch = fetch): Promise<boolean> {
  const target = await assertSafeRemoteUrl(urlValue);
  const robots = new URL("/robots.txt", target.origin);
  try {
    const response = await fetchImpl(robots, { signal: AbortSignal.timeout(5_000), redirect: "manual", headers: { "user-agent": "ABoaCWB-Discovery/1.0" } });
    if (!response.ok) return true;
    const text = (await response.text()).slice(0, 200_000);
    return evaluateRobots(text, target.pathname);
  } catch {
    return true;
  }
}

export function evaluateRobots(text: string, path: string): boolean {
  let applies = false;
  let allowed = true;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, "").trim();
    const [key, ...rest] = line.split(":");
    const value = rest.join(":").trim();
    if (key?.toLowerCase() === "user-agent") applies = value === "*" || value.toLowerCase().includes("aboacwb");
    if (applies && key?.toLowerCase() === "disallow" && value && path.startsWith(value)) allowed = false;
    if (applies && key?.toLowerCase() === "allow" && value && path.startsWith(value)) allowed = true;
  }
  return allowed;
}
