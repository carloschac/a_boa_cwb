import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { safeExternalUrl } from "@/features/external-links/safe-url";
import { auth } from "@/lib/auth/config";
import { getPrisma } from "@/lib/db/prisma";
const COOKIE = "aboa_visitor";
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function validVisitorId(encodedValue: string | undefined) {
  if (!encodedValue || encodedValue.length > 64) return null;
  try {
    const value = decodeURIComponent(encodedValue);
    return UUID_PATTERN.test(value) ? value : null;
  } catch {
    return null;
  }
}
export async function GET(
  request: Request,
  { params }: { params: Promise<{ type: string; id: string }> },
) {
  const { type, id } = await params;
  if (type !== "event" && type !== "venue")
    return new NextResponse("Link inválido", { status: 404 });
  const db = getPrisma();
  const entity =
    type === "event"
      ? await db.event.findFirst({
          where: { id, status: "PUBLISHED", venue: { status: "PUBLISHED" } },
          select: { externalUrl: true },
        })
      : await db.venue.findFirst({
          where: { id, status: "PUBLISHED" },
          select: { externalUrl: true },
        });
  const destination = safeExternalUrl(entity?.externalUrl);
  if (!destination)
    return new NextResponse("Destino indisponível", { status: 404 });
  const session = await auth();
  const previous = (request.headers.get("cookie") ?? "").match(
    /(?:^|;\s*)aboa_visitor=([^;]+)/,
  )?.[1];
  const previousVisitorId = validVisitorId(previous);
  const anonymousId = previousVisitorId ?? randomUUID();
  await db.externalClick.create({
    data: {
      destination: destination.toString(),
      linkType: "OFFICIAL",
      anonymousId,
      userId: session?.user?.id ?? null,
      ...(type === "event" ? { eventId: id } : { venueId: id }),
    },
  });
  const response = NextResponse.redirect(destination);
  if (!previousVisitorId)
    response.cookies.set(COOKIE, anonymousId, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 31_536_000,
      path: "/",
    });
  return response;
}
