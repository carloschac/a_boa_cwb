import "server-only";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/config";

export async function requireUser() {
  const session = await auth();
  if (!session?.user) redirect("/entrar");
  return session.user;
}
