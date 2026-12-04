import { LogOutIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { signOut } from "@/lib/auth/actions";
import { fr } from "@/lib/typography";

// An icon beside the participant's photo and name: the narrow sidebar
// leaves the name the room. The label stays for screen readers and on hover.
export function SignOutButton() {
  return (
    <form action={signOut}>
      <Button type="submit" variant="outline" size="icon" title={fr("Se déconnecter")}>
        <LogOutIcon />
        <span className="sr-only">{fr("Se déconnecter")}</span>
      </Button>
    </form>
  );
}
