import type { Metadata } from "next";

import { FramedBouquet } from "@/components/dither/bouquet";
import { fr } from "@/lib/typography";

import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Connexion · Vex" };

export default function LoginPage() {
  return (
    // Phone: the bouquet on top. Wider: the form left, the bouquet right.
    <main className="flex min-h-svh flex-col gap-panel p-panel md:flex-row">
      <FramedBouquet className="h-(--bouquet-top-height) shrink-0 md:order-last md:h-auto md:flex-1" />
      <div className="flex flex-1 flex-col items-center justify-center px-4 py-6">
        <div className="flex w-full max-w-xs flex-col gap-6">
          <h1 className="font-serif text-greeting">vex</h1>
          <LoginForm />
          {/* No reset by e-mail: the responder resets passwords by hand. */}
          <p className="text-meta text-muted-foreground">{fr("Mot de passe oublié ? Contacte Aimeraud")}</p>
        </div>
      </div>
    </main>
  );
}
