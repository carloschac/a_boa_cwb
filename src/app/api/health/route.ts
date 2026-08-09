import { NextResponse } from "next/server";
import { checkDatabaseHealth } from "@/features/health/check-database";
import { getPrisma } from "@/lib/db/prisma";

export async function GET() {
  const result = await checkDatabaseHealth(getPrisma());
  return NextResponse.json(result, {
    status: result.status === "ok" ? 200 : 503,
    headers: { "cache-control": "no-store" },
  });
}
