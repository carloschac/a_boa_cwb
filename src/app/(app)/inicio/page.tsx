import Link from "next/link";
import { auth, signOut } from "@/lib/auth/config";

export default async function StartPage() {
  const session = await auth();
  return (
    <section className="mx-auto max-w-2xl space-y-6">
      <div>
        <p className="text-sm font-medium text-orange-400">Sessão ativa</p>
        <h1 className="mt-2 text-3xl font-bold">
          Olá, {session?.user?.name ?? "usuário"}
        </h1>
        <p className="text-muted mt-2">
          Você está conectado como {session?.user?.email}.
        </p>
      </div>
      <div className="flex flex-wrap gap-3">
        <Link
          className="interactive-button rounded-lg px-5 py-3 font-semibold"
          href="/seguranca"
        >
          Segurança
        </Link>
        <Link
          className="interactive-button rounded-lg px-5 py-3 font-semibold"
          href="/preferencias"
        >
          Preferências
        </Link>
        <Link
          className="interactive-button rounded-lg px-5 py-3 font-semibold"
          href="/para-voce"
        >
          Para você
        </Link>
        <Link
          className="interactive-button rounded-lg px-5 py-3 font-semibold"
          href="/favoritos"
        >
          Favoritos
        </Link>
        <Link
          className="interactive-button rounded-lg px-5 py-3 font-semibold"
          href="/grupos"
        >
          Sessões em grupo
        </Link>
        <Link
          className="primary-action rounded-lg px-5 py-3 font-semibold"
          href="/"
        >
          Explorar Curitiba
        </Link>
        {session?.user?.globalRole === "ADMIN" && (
          <Link
            className="interactive-button rounded-lg px-5 py-3 font-semibold"
            href="/admin"
          >
            Abrir administração
          </Link>
        )}
        <form
          action={async () => {
            "use server";
            await signOut({ redirectTo: "/" });
          }}
        >
          <button
            className="interactive-button rounded-lg px-5 py-3 font-semibold"
            type="submit"
          >
            Desconectar
          </button>
        </form>
      </div>
    </section>
  );
}
