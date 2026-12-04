import type { Metadata } from "next";

import { GlassPanel } from "@/components/glass-panel";
import { fr } from "@/lib/typography";

import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Connexion · Vex" };

export default function LoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center p-panel">
      <GlassPanel className="flex w-full max-w-sm flex-col gap-8 p-8">
        <h1 className="text-center font-serif text-greeting">Vex</h1>
        <LoginForm />
        {/* No reset by e-mail: the responder resets passwords by hand. */}
        <p className="text-center text-meta text-muted-foreground">
          {fr("Mot de passe oublié ? Contacte Aimeraud")}
        </p>
      </GlassPanel>
    </main>
  );
}
