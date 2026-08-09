import { NextResponse, type NextRequest } from "next/server";
import { getPrisma } from "@/lib/db/prisma";
import {
  checkRateLimit,
  requestIdentifierFromHeaders,
  type RateLimitScope,
} from "@/features/security/rate-limit";
import { logSecurityEvent } from "@/features/security/monitor";

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const scope: RateLimitScope = pathname.startsWith("/sair")
      ? "external-click"
      : pathname.startsWith("/api/health")
        ? "health"
        : "public-session";
  try {
    const rate = await checkRateLimit(
      scope,
      requestIdentifierFromHeaders(request.headers, scope),
    );
    if (!rate.success) {
      logSecurityEvent("RATE_LIMITED", { scope });
      return new NextResponse("Muitas requisições", {
        status: 429,
        headers: {
          "retry-after": String(Math.max(1, Math.ceil((rate.reset - Date.now()) / 1000))),
        },
      });
    }
  } catch {
    return new NextResponse("Proteção temporariamente indisponível", {
      status: 503,
    });
  }
  if (!pathname.startsWith("/s/")) return NextResponse.next();
  const token = request.nextUrl.pathname.split("/")[2];
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
    logSecurityEvent("INVALID_PUBLIC_TOKEN", {
      reason: "invalid-format",
      tokenLength: token?.length ?? 0,
    });
    return new NextResponse("Página não encontrada", {
      status: 404,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }
  const session = await getPrisma().groupSession.findUnique({
    where: { publicToken: token },
    select: { status: true },
  });
  if (!session || session.status === "ARCHIVED") {
    logSecurityEvent("INVALID_PUBLIC_TOKEN", { tokenLength: token.length });
    return new NextResponse("Página não encontrada", {
      status: 404,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/s/:token", "/api/health", "/sair/:path*"],
};
