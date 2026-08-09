import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { getPrisma } from "@/lib/db/prisma";
import { logSecurityEvent } from "@/features/security/monitor";

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(getPrisma()),
  providers: [Google],
  session: { strategy: "database" },
  pages: { signIn: "/entrar" },
  cookies: {
    sessionToken: {
      name:
        process.env.NODE_ENV === "production"
          ? "__Secure-authjs.session-token"
          : "authjs.session-token",
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: process.env.NODE_ENV === "production",
      },
    },
  },
  callbacks: {
    session({ session, user }) {
      session.user.id = user.id;
      session.user.globalRole = user.globalRole;
      return session;
    },
  },
  events: {
    async signIn({ user }) {
      if (user.id)
        await getPrisma().user.update({
          where: { id: user.id },
          data: { lastSeenAt: new Date() },
        });
      logSecurityEvent("SIGN_IN", { userId: user.id ?? "unknown" });
    },
  },
});
