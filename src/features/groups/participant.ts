import "server-only";
import { cookies } from "next/headers";
import { auth } from "@/lib/auth/config";
import { getPrisma } from "@/lib/db/prisma";
import { hashParticipantToken } from "./domain";

const cookieName = (sessionId: string) => `boa_group_${sessionId}`;

export async function resolveParticipant(sessionId: string) {
  const session = await auth();
  const db = getPrisma();
  if (session?.user) {
    return db.groupParticipant.findUnique({
      where: { sessionId_userId: { sessionId, userId: session.user.id } },
    });
  }
  const token = (await cookies()).get(cookieName(sessionId))?.value;
  if (!token) return null;
  return db.groupParticipant.findFirst({
    where: { sessionId, guestTokenHash: hashParticipantToken(token) },
  });
}

export async function setParticipantCookie(sessionId: string, token: string) {
  (await cookies()).set(cookieName(sessionId), token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}
