import { redirect } from "next/navigation";

import { SignOutButton } from "@/components/auth/sign-out-button";
import { GlassPanel } from "@/components/glass-panel";
import { currentParticipant } from "@/lib/auth/session";
import { fr } from "@/lib/typography";

// User view. Placeholder until the conversation tickets.
export default async function HomePage() {
  if ((await currentParticipant()) === null) {
    redirect("/login");
  }

  return (
    <main className="flex flex-1 items-center justify-center p-panel">
      <GlassPanel className="flex flex-col items-center gap-6 p-8">
        <h1 className="font-serif text-greeting">{fr("Bienvenue sur Vex")}</h1>
        <SignOutButton />
      </GlassPanel>
    </main>
  );
}
