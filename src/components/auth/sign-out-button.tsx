import { Button } from "@/components/ui/button";
import { signOut } from "@/lib/auth/actions";
import { fr } from "@/lib/typography";

export function SignOutButton() {
  return (
    <form action={signOut}>
      <Button type="submit" variant="outline">
        {fr("Se déconnecter")}
      </Button>
    </form>
  );
}
