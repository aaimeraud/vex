"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { landingPath } from "@/lib/auth/actions";
import { translateAuthError } from "@/lib/auth/errors";
import { clearLock } from "@/lib/lock/storage";
import { createClient } from "@/lib/supabase/client";
import { fr } from "@/lib/typography";

// Easy to see and to tap: 44 px high on a phone.
const FIELD = "h-11 bg-background px-3 md:h-9 dark:bg-background";

export function LoginForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "");
    const password = String(form.get("password") ?? "");
    // Said here: Auth would only answer that the credentials are wrong.
    if (email.trim() === "" || password === "") {
      setError(fr("Écris ton e-mail et ton mot de passe."));
      return;
    }
    setPending(true);
    setError(null);

    try {
      // Signed in from the browser: the Auth rate limit by IP then applies to
      // the real device, not to the server.
      const { error: signInError } = await createClient().auth.signInWithPassword({
        email,
        password,
      });
      if (signInError !== null) {
        setError(translateAuthError(signInError.code));
        return;
      }

      // A password sign-in opens the app: a lock left from before is lifted.
      clearLock(Date.now());
      // The server reads the role from the verified session cookie.
      router.replace(await landingPath());
      router.refresh();
    } catch (unexpected) {
      // Network failure or server error: never leave the button stuck.
      console.error("sign-in failed", unexpected);
      setError(translateAuthError(undefined));
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
      <label className="flex flex-col gap-1.5 text-meta">
        {fr("E-mail")}
        <Input name="email" type="email" autoComplete="username" required className={FIELD} />
      </label>
      <label className="flex flex-col gap-1.5 text-meta">
        {fr("Mot de passe")}
        <Input name="password" type="password" autoComplete="current-password" required className={FIELD} />
      </label>

      <p role="alert" aria-live="polite" className="min-h-5 text-meta text-destructive">
        {error}
      </p>

      <Button
        type="submit"
        size="lg"
        disabled={pending}
        className="h-11 bg-ink-accent text-on-accent hover:bg-ink-accent hover:opacity-90 md:h-9"
      >
        {pending ? fr("Connexion…") : fr("Se connecter")}
      </Button>
    </form>
  );
}
