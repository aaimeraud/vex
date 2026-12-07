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

export function LoginForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setError(null);

    try {
      // Signed in from the browser: the Auth rate limit by IP then applies to
      // the real device, not to the server.
      const { error: signInError } = await createClient().auth.signInWithPassword({
        email: String(form.get("email") ?? ""),
        password: String(form.get("password") ?? ""),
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
        <Input name="email" type="email" autoComplete="username" required />
      </label>
      <label className="flex flex-col gap-1.5 text-meta">
        {fr("Mot de passe")}
        <Input name="password" type="password" autoComplete="current-password" required />
      </label>

      <p role="alert" aria-live="polite" className="min-h-5 text-meta text-destructive">
        {error}
      </p>

      <Button
        type="submit"
        size="lg"
        disabled={pending}
        className="bg-ink-accent text-on-accent hover:bg-ink-accent hover:opacity-90"
      >
        {pending ? fr("Connexion…") : fr("Se connecter")}
      </Button>
    </form>
  );
}
