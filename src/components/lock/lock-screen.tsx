"use client";

import { DeleteIcon } from "lucide-react";
import { unstable_rethrow } from "next/navigation";
import { useCallback, useEffect, useEffectEvent, useState, type ReactNode } from "react";

import { PanelBouquet } from "@/components/dither/bouquet";
import { Panel } from "@/components/panel";
import { Avatar } from "@/components/profile/avatar";
import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { signOut } from "@/lib/auth/actions";
import { verifyLockCode } from "@/lib/lock/actions";
import { CODE_LENGTH } from "@/lib/lock/lock";
import type { ParticipantProfile } from "@/lib/profile/profile";
import { fr } from "@/lib/typography";
import { cn } from "@/lib/utils";

const DIGITS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"] as const;

/**
 * The whole screen while the app is locked: the participant's photo and
 * name, four dots, and a keypad on touch screens (a keyboard is enough on a
 * computer). Nothing of the conversations is in the page.
 */
export function LockScreen({ me, onUnlock }: { me: ParticipantProfile; onUnlock: () => void }) {
  const [code, setCode] = useState("");
  const [checking, setChecking] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  // Bumped at each wrong code: a new key replays the shake.
  const [shakes, setShakes] = useState(0);
  const [forgetting, setForgetting] = useState(false);

  const leave = useCallback(() => {
    // The lock is not lifted here: only a password sign-in does it.
    // A full load, not router.push: the signed-out session must reach the
    // proxy and the layouts afresh.
    window.location.replace("/login");
  }, []);

  const check = useCallback(
    async (full: string) => {
      setChecking(true);
      try {
        const result = await verifyLockCode(full);
        switch (result.status) {
          case "ok":
            onUnlock();
            return;
          case "signed_out":
            leave();
            return;
          case "wrong":
            setShakes((count) => count + 1);
            setMessage(result.message);
            break;
          default:
            setMessage(result.message);
        }
      } catch (error) {
        console.error("lock check did not answer", error);
        setMessage(fr("Le code n'a pas pu être vérifié. Vérifie ta connexion, puis réessaie."));
      } finally {
        setCode("");
        setChecking(false);
      }
    },
    [onUnlock, leave],
  );

  const type = (digit: string) => {
    if (checking || code.length >= CODE_LENGTH) return;
    const next = code + digit;
    setCode(next);
    // Checked at the fourth digit, without a button.
    if (next.length === CODE_LENGTH) void check(next);
  };

  const erase = () => {
    if (!checking) setCode(code.slice(0, -1));
  };

  // A computer's keyboard: digits and backspace, anywhere on the screen,
  // except while the « Code oublié ? » dialog is open.
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (forgetting || event.metaKey || event.ctrlKey || event.altKey) return;
    if (/^[0-9]$/.test(event.key)) type(event.key);
    else if (event.key === "Backspace") erase();
  });
  useEffect(() => {
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="fixed inset-0 isolate flex justify-center overflow-y-auto bg-ink p-panel">
      <PanelBouquet veiled />
      {/* Sideways phone: the keypad goes beside the name to stay on screen. */}
      <Panel className="my-auto flex h-fit w-full max-w-sm flex-col items-center gap-6 px-6 py-10 short:gap-2 short:py-3 short:pointer-coarse:grid short:pointer-coarse:max-w-2xl short:pointer-coarse:grid-cols-2 short:pointer-coarse:justify-items-center short:pointer-coarse:gap-x-6">
        <Avatar profile={me} size="lg" />
        <div className="flex flex-col items-center gap-1 text-center">
          <h1 className="font-serif text-greeting leading-none">{me.name}</h1>
          <p className="text-meta text-muted-foreground">{fr("Vex est verrouillé. Tape ton code.")}</p>
        </div>

        <div
          key={shakes}
          role="img"
          aria-label={fr(`${code.length} chiffre${code.length > 1 ? "s" : ""} sur ${CODE_LENGTH}`)}
          className={cn("flex gap-4", shakes > 0 && "motion-safe:animate-lock-shake")}
        >
          {Array.from({ length: CODE_LENGTH }, (_, index) => (
            <span
              key={index}
              className={cn(
                "size-3 rounded-full border border-foreground transition-colors",
                index < code.length && "bg-foreground",
              )}
            />
          ))}
        </div>

        {/* Only the attempts are announced, never anything of the conversations. */}
        <p role="status" className="min-h-5 text-center text-meta text-destructive">
          {message}
        </p>

        <div className="hidden w-full grid-cols-3 gap-3 pointer-coarse:grid short:gap-2 short:pointer-coarse:col-start-2 short:pointer-coarse:row-span-5 short:pointer-coarse:row-start-1">
          {DIGITS.map((digit) => (
            <KeypadKey key={digit} onPress={() => type(digit)} disabled={checking}>
              {digit}
            </KeypadKey>
          ))}
          <span />
          <KeypadKey onPress={() => type("0")} disabled={checking}>
            0
          </KeypadKey>
          <KeypadKey onPress={erase} disabled={checking || code.length === 0} label={fr("Effacer")}>
            <DeleteIcon />
          </KeypadKey>
        </div>

        <Button variant="link" size="sm" onClick={() => setForgetting(true)}>
          {fr("Code oublié ?")}
        </Button>
      </Panel>

      <AlertDialog open={forgetting} onOpenChange={setForgetting}>
        <AlertDialogContent>
          <AlertDialogTitle>{fr("Se déconnecter ?")}</AlertDialogTitle>
          <AlertDialogDescription>
            {fr("Sans le code, il faut te reconnecter avec ton mot de passe. Tu pourras ensuite changer le code dans tes réglages.")}
          </AlertDialogDescription>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="ghost" />}>{fr("Annuler")}</AlertDialogClose>
            <Button
              variant="destructive"
              onClick={async () => {
                // Still locked: offline or slow, the session is still open.
                try {
                  await signOut();
                } catch (error) {
                  // signOut() ends with a redirect, which Next.js may throw on
                  // purpose: let it through, report anything else.
                  unstable_rethrow(error);
                  console.error("sign-out did not answer", error);
                  setMessage(fr("La déconnexion n'est pas passée. Vérifie ta connexion, puis réessaie."));
                  setForgetting(false);
                }
              }}
            >
              {fr("Se déconnecter")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function KeypadKey({
  onPress,
  disabled,
  label,
  children,
}: {
  onPress: () => void;
  disabled: boolean;
  label?: string;
  children: ReactNode;
}) {
  return (
    <Button
      variant="outline"
      className="h-14 rounded-2xl font-serif text-greeting short:h-11"
      disabled={disabled}
      onClick={onPress}
      aria-label={label}
    >
      {children}
    </Button>
  );
}
