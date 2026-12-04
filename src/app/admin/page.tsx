import type { Metadata } from "next";

import { fr } from "@/lib/typography";

export const metadata: Metadata = { title: "Admin · Vex" };

// No conversation open: shown beside the list on desktop only (on a phone,
// the list takes the whole screen).
export default function AdminPage() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center">
      <p className="font-serif text-greeting">{fr("Boîte de réception")}</p>
      <p className="text-meta text-muted-foreground">
        {fr("Choisis une conversation dans la liste.")}
      </p>
    </div>
  );
}
