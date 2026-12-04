import type { Metadata } from "next";

import { SignOutButton } from "@/components/auth/sign-out-button";
import { GlassPanel } from "@/components/glass-panel";
import { fr } from "@/lib/typography";

export const metadata: Metadata = { title: "Admin · Vex" };

// Responder view. Placeholder until the inbox tickets.
export default function AdminPage() {
  return (
    <main className="flex flex-1 items-center justify-center p-panel">
      <GlassPanel className="flex flex-col items-center gap-6 p-8">
        <h1 className="font-serif text-greeting">{fr("Boîte de réception")}</h1>
        <SignOutButton />
      </GlassPanel>
    </main>
  );
}
