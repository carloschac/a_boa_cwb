import { handlers } from "@/lib/auth/config";
import { NextResponse, type NextRequest } from "next/server";
import {
  checkRateLimit,
  requestIdentifierFromHeaders,
} from "@/features/security/rate-limit";
import { logSecurityEvent } from "@/features/security/monitor";

async function applyAuthRateLimit(request: NextRequest) {
  try {
    const rate = await checkRateLimit(
      "auth",
      requestIdentifierFromHeaders(request.headers, "auth"),
    );
    if (!rate.success) {
      logSecurityEvent("RATE_LIMITED", { scope: "auth" });
      return new NextResponse("Muitas requisições", {
        status: 429,
        headers: {
          "retry-after": String(
            Math.max(1, Math.ceil((rate.reset - Date.now()) / 1000)),
          ),
        },
      });
    }
  } catch {
    return new NextResponse("Proteção temporariamente indisponível", {
      status: 503,
    });
  }

  return null;
}

export async function GET(request: NextRequest) {
  return (await applyAuthRateLimit(request)) ?? handlers.GET(request);
}

export async function POST(request: NextRequest) {
  return (await applyAuthRateLimit(request)) ?? handlers.POST(request);
}
