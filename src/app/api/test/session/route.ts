import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { logSecurityEvent } from "@/features/security/monitor";
import { getPrisma } from "@/lib/db/prisma";

export async function POST(request: Request) {
  const suppliedSecret = request.headers.get("x-e2e-secret") ?? "";
  const expectedSecret = process.env.E2E_SESSION_SECRET ?? "";
  const databaseUrl = process.env.DATABASE_URL;
  const testDatabaseUrl = process.env.TEST_DATABASE_URL;
  let databaseName: string | null = null;
  try {
    databaseName = databaseUrl
      ? new URL(databaseUrl).pathname.replace(/^\//, "")
      : null;
  } catch {
    databaseName = null;
  }
  const isTestDatabase = Boolean(
    databaseUrl &&
      testDatabaseUrl &&
      databaseUrl === testDatabaseUrl &&
      databaseName &&
      databaseName !== "neondb",
  );
  const validSecret =
    expectedSecret.length >= 32 &&
    suppliedSecret.length === expectedSecret.length &&
    timingSafeEqual(Buffer.from(suppliedSecret), Buffer.from(expectedSecret));
  if (
    process.env.NODE_ENV !== "development" ||
    process.env.E2E_TEST_MODE !== "1" ||
    !isTestDatabase ||
    !validSecret
  ) {
    logSecurityEvent("E2E_ENDPOINT_DENIED", {
      development: process.env.NODE_ENV === "development",
      testMode: process.env.E2E_TEST_MODE === "1",
      testDatabase: isTestDatabase,
    });
    return new NextResponse(null, { status: 404 });
  }
  const body = (await request.json()) as {
    token?: string;
    user?: {
      id: string;
      email: string;
      name: string;
      globalRole: "USER" | "ADMIN";
    };
  };
  if (!body.token || !body.user) return new NextResponse(null, { status: 400 });
  const db = getPrisma();
  await db.user.upsert({
    where: { id: body.user.id },
    create: body.user,
    update: {
      email: body.user.email,
      name: body.user.name,
      globalRole: body.user.globalRole,
    },
  });
  await db.session.upsert({
    where: { sessionToken: body.token },
    create: {
      sessionToken: body.token,
      userId: body.user.id,
      expires: new Date(Date.now() + 3_600_000),
    },
    update: { userId: body.user.id, expires: new Date(Date.now() + 3_600_000) },
  });
  const response = NextResponse.json({ ok: true });
  response.cookies.set("authjs.session-token", body.token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
  });
  return response;
}
