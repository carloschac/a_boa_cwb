import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center p-6 text-center">
      <div className="space-y-4">
        <h1 className="text-3xl font-bold">Pagina nao encontrada</h1>
        <Link href="/" className={buttonVariants({ variant: "outline" })}>
          Voltar ao inicio
        </Link>
      </div>
    </main>
  );
}
