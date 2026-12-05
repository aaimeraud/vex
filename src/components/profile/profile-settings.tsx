"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";

import { useLock } from "@/components/lock/lock-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { removeLockCode, setLockCode, type LockResult } from "@/lib/lock/actions";
import { CODE_LENGTH, validateNewCode } from "@/lib/lock/lock";
import { clearLock } from "@/lib/lock/storage";
import { changePassword, removeAvatar, updateDisplayName, uploadAvatar, type ProfileResult } from "@/lib/profile/actions";
import {
  checkAvatarFile,
  DISPLAY_NAME_MAX,
  PASSWORD_MIN,
  validateDisplayName,
  validateNewPassword,
  type ParticipantProfile,
} from "@/lib/profile/profile";
import { resizeAvatar } from "@/lib/profile/resize-avatar";
import { fr } from "@/lib/typography";
import { cn } from "@/lib/utils";

import { Avatar } from "./avatar";

// Each part (photo, name, password) saves on its own and reports below
// itself: one failure never blocks or hides the other two.

type Status = { kind: "idle" } | { kind: "saving" } | { kind: "done"; message: string } | { kind: "error"; message: string };

const IDLE: Status = { kind: "idle" };

// What the file picker offers; checkAvatarFile has the last word.
const PHOTO_ACCEPT = "image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif";

/** The trigger (photo and name) and the panel it opens. */
export function ProfileSettings({ me, className }: { me: ParticipantProfile; className?: string }) {
  return (
    <Sheet>
      <SheetTrigger
        render={
          <Button variant="outline" className={cn("h-auto min-w-0 justify-start gap-2 px-1.5 py-1 text-meta", className)} />
        }
      >
        <Avatar profile={me} size="md" />
        <span className="truncate font-medium">{me.name}</span>
        <span className="sr-only">{fr("Ouvrir mes réglages")}</span>
      </SheetTrigger>
      <SheetContent side="right" className="gap-0 overflow-y-auto">
        <SheetHeader>
          <SheetTitle className="font-serif text-lg">{fr("Réglages")}</SheetTitle>
          <SheetDescription>{fr("Ta photo et ton prénom accompagnent tes messages.")}</SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-8 px-4 pb-8">
          <PhotoSection me={me} />
          <NameSection name={me.name} />
          <PasswordSection />
          <LockSection />
        </div>
      </SheetContent>
    </Sheet>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="font-mono text-meta tracking-widest text-muted-foreground uppercase">{title}</h3>
      {children}
    </section>
  );
}

function StatusLine({ status }: { status: Status }) {
  if (status.kind === "error") {
    return (
      <p role="alert" className="text-meta text-destructive">
        {status.message}
      </p>
    );
  }
  return (
    <p role="status" className="text-meta text-muted-foreground">
      {status.kind === "done" ? status.message : status.kind === "saving" ? fr("Enregistrement…") : ""}
    </p>
  );
}

/** Runs an action and reports it; a request that never answers is an error too. */
async function run(action: () => Promise<ProfileResult>, done: string, setStatus: (status: Status) => void) {
  setStatus({ kind: "saving" });
  try {
    const result = await action();
    setStatus(result.ok ? { kind: "done", message: done } : { kind: "error", message: result.error });
    return result.ok;
  } catch (cause) {
    console.error("profile action did not answer", cause);
    setStatus({ kind: "error", message: fr("La demande n'est pas passée. Vérifie ta connexion, puis réessaie.") });
    return false;
  }
}

function PhotoSection({ me }: { me: ParticipantProfile }) {
  const router = useRouter();
  const picker = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<Status>(IDLE);
  const saving = status.kind === "saving";

  async function pick(file: File) {
    const invalid = checkAvatarFile(file);
    if (invalid !== null) {
      setStatus({ kind: "error", message: invalid });
      return;
    }
    setStatus({ kind: "saving" });
    const resized = await resizeAvatar(file);
    if (!resized.ok) {
      setStatus({ kind: "error", message: resized.error });
      return;
    }
    const form = new FormData();
    form.set("photo", resized.blob);
    if (await run(() => uploadAvatar(form), fr("Photo enregistrée."), setStatus)) router.refresh();
  }

  return (
    <Section title={fr("Photo")}>
      <div className="flex items-center gap-4">
        <Avatar profile={me} size="lg" />
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" disabled={saving} onClick={() => picker.current?.click()}>
            {me.avatarUrl === null ? fr("Choisir une photo") : fr("Changer la photo")}
          </Button>
          {me.avatarUrl !== null && (
            <Button
              variant="ghost"
              size="sm"
              disabled={saving}
              onClick={async () => {
                if (await run(removeAvatar, fr("Photo retirée."), setStatus)) router.refresh();
              }}
            >
              {fr("Retirer")}
            </Button>
          )}
        </div>
        <input
          ref={picker}
          type="file"
          accept={PHOTO_ACCEPT}
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            // Picking the same file again must fire `change` again.
            event.target.value = "";
            if (file !== undefined) void pick(file);
          }}
        />
      </div>
      <p className="text-meta text-muted-foreground">{fr("JPEG, PNG, WebP ou HEIC, 5 Mo au plus.")}</p>
      <StatusLine status={status} />
    </Section>
  );
}

function NameSection({ name }: { name: string }) {
  const router = useRouter();
  const id = useId();
  const [value, setValue] = useState(name);
  const [status, setStatus] = useState<Status>(IDLE);
  const unchanged = value.trim() === name;

  async function submit(event: FormEvent) {
    event.preventDefault();
    const validation = validateDisplayName(value);
    if (!validation.ok) {
      setStatus({ kind: "error", message: validation.error });
      return;
    }
    if (await run(() => updateDisplayName(validation.value), fr("Prénom enregistré."), setStatus)) router.refresh();
  }

  return (
    <Section title={fr("Prénom affiché")}>
      <form onSubmit={submit} className="flex flex-col gap-2">
        <label htmlFor={id} className="sr-only">
          {fr("Prénom affiché")}
        </label>
        <div className="flex gap-2">
          <Input
            id={id}
            value={value}
            onChange={(event) => setValue(event.target.value)}
            // maxLength counts UTF-16 units (an emoji is 2): a generous cap,
            // the 40 characters are checked on submit and by the server.
            maxLength={DISPLAY_NAME_MAX * 2}
            autoComplete="given-name"
            aria-invalid={status.kind === "error"}
          />
          <Button type="submit" size="sm" disabled={unchanged || status.kind === "saving"}>
            {fr("Enregistrer")}
          </Button>
        </div>
      </form>
      <StatusLine status={status} />
    </Section>
  );
}

function PasswordSection() {
  const currentId = useId();
  const nextId = useId();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [status, setStatus] = useState<Status>(IDLE);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const invalid = validateNewPassword(current, next);
    if (invalid !== null) {
      setStatus({ kind: "error", message: invalid });
      return;
    }
    if (await run(() => changePassword(current, next), fr("Mot de passe changé."), setStatus)) {
      setCurrent("");
      setNext("");
    }
  }

  return (
    <Section title={fr("Mot de passe")}>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={currentId} className="text-meta">
            {fr("Mot de passe actuel")}
          </label>
          <Input
            id={currentId}
            type="password"
            autoComplete="current-password"
            value={current}
            onChange={(event) => setCurrent(event.target.value)}
            required
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={nextId} className="text-meta">
            {fr("Nouveau mot de passe")}
          </label>
          <Input
            id={nextId}
            type="password"
            autoComplete="new-password"
            value={next}
            onChange={(event) => setNext(event.target.value)}
            minLength={PASSWORD_MIN}
            required
            aria-describedby={`${nextId}-hint`}
          />
          <p id={`${nextId}-hint`} className="text-meta text-muted-foreground">
            {fr(`Au moins ${PASSWORD_MIN} caractères.`)}
          </p>
        </div>
        <Button type="submit" size="sm" className="self-start" disabled={status.kind === "saving"}>
          {fr("Changer mon mot de passe")}
        </Button>
      </form>
      <StatusLine status={status} />
    </Section>
  );
}

function LockSection() {
  const router = useRouter();
  const { hasCode } = useLock();
  const ids = { code: useId(), confirmation: useId(), password: useId() };
  const [code, setCode] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState<Status>(IDLE);
  const saving = status.kind === "saving";

  function reset() {
    setCode("");
    setConfirmation("");
    setPassword("");
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const invalid = validateNewCode(code, confirmation);
    if (invalid !== null) {
      setStatus({ kind: "error", message: invalid });
      return;
    }
    const done = hasCode ? fr("Code changé.") : fr("Code défini. Le cadenas verrouille Vex.");
    if (await run(leavingIfSignedOut(() => setLockCode(code, confirmation, hasCode ? password : null)), done, setStatus)) {
      reset();
      router.refresh();
    }
  }

  async function remove() {
    if (password === "") {
      setStatus({ kind: "error", message: fr("Ton mot de passe est demandé pour retirer le code.") });
      return;
    }
    if (await run(leavingIfSignedOut(() => removeLockCode(password)), fr("Code retiré."), setStatus)) {
      reset();
      router.refresh();
    }
  }

  return (
    <Section title={fr("Verrouillage")}>
      <p className="text-meta text-muted-foreground">
        {fr(
          "Un code à 4 chiffres cache Vex aux regards : au cadenas, ou après 5 minutes sans activité. Ta session reste ouverte derrière.",
        )}
      </p>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-3">
          <CodeField id={ids.code} label={hasCode ? fr("Nouveau code") : fr("Code")} value={code} onChange={setCode} />
          <CodeField id={ids.confirmation} label={fr("Encore une fois")} value={confirmation} onChange={setConfirmation} />
        </div>
        {hasCode && (
          <div className="flex flex-col gap-1.5">
            <label htmlFor={ids.password} className="text-meta">
              {fr("Mot de passe du compte")}
            </label>
            <Input
              id={ids.password}
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              aria-describedby={`${ids.password}-hint`}
            />
            <p id={`${ids.password}-hint`} className="text-meta text-muted-foreground">
              {fr("Demandé pour changer ou retirer le code.")}
            </p>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" size="sm" disabled={saving}>
            {hasCode ? fr("Changer le code") : fr("Définir le code")}
          </Button>
          {hasCode && (
            <Button type="button" variant="ghost" size="sm" disabled={saving} onClick={remove}>
              {fr("Retirer le code")}
            </Button>
          )}
        </div>
      </form>
      <StatusLine status={status} />
    </Section>
  );
}

/**
 * Wraps a lock action: after a fifth wrong password the server has signed
 * this device out, so the app leaves for the login page.
 */
function leavingIfSignedOut(action: () => Promise<LockResult>): () => Promise<LockResult> {
  return async () => {
    const result = await action();
    if (!result.ok && result.signedOut === true) {
      clearLock(Date.now());
      // A full load: the layouts must see the session is gone.
      window.location.replace("/login");
    }
    return result;
  };
}

function CodeField({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-meta">
        {label}
      </label>
      <Input
        id={id}
        type="password"
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="off"
        maxLength={CODE_LENGTH}
        value={value}
        // Digits only: anything else would be refused at the end anyway.
        onChange={(event) => onChange(event.target.value.replace(/[^0-9]/g, ""))}
        className="font-mono tracking-widest"
      />
    </div>
  );
}
