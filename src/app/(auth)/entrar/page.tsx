import { signIn } from "@/lib/auth/config";
import { AppShell } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

export default function SignInPage() {
  return (
    <AppShell>
      <div className="grid min-h-[75vh] place-items-center">
        <Card className="w-full max-w-md">
          <CardHeader>
            <h1 className="text-xl font-semibold tracking-tight">
              Entrar na A Boa CWB
            </h1>
          </CardHeader>
          <CardContent>
            <form
              action={async () => {
                "use server";
                await signIn("google", { redirectTo: "/inicio" });
              }}
            >
              <Button className="w-full" type="submit">
                Continuar com Google
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
