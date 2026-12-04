"use client";

import { BrainIcon, XIcon } from "lucide-react";
import { createContext, use, useEffect, useState, type ReactNode } from "react";

import { GlassPanel } from "@/components/glass-panel";
import { Markdown } from "@/components/markdown/markdown";
import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { useMediaQuery } from "@/hooks/use-media-query";
import { messageTime } from "@/lib/dates";
import { saveMemory } from "@/lib/memory/actions";
import { formatCount, MEMORY_MAX_LENGTH, memoryLength } from "@/lib/memory/memory";
import { fr } from "@/lib/typography";
import { cn } from "@/lib/utils";

// The responder's memory: one private note per user, beside any of her
// conversations. Wide screens: a third panel, open by default. Phone and
// tablet: a sheet rising from the bottom, closed by default.
//
// The notes live in MemoryProvider, which the admin layout keeps across
// navigation: a draft survives a switch to another conversation, and a
// saved note never falls back to the layout's older copy.

export type StoredMemory = { content: string; updatedAt: string | null };

type Note = { saved: string; savedAt: string | null; draft: string };

// Tailwind's lg breakpoint (--breakpoint-lg): the side panel's lg:flex and
// this switch to the sheet must agree.
const WIDE_SCREEN = "(min-width: 64rem)";

type MemoryState = {
  /** The notes could not be loaded: nothing may be edited. */
  unavailable: boolean;
  wide: boolean;
  panelOpen: boolean;
  sheetOpen: boolean;
  noteOf: (userId: string) => Note;
  setDraft: (userId: string, draft: string) => void;
  markSaved: (userId: string, content: string, savedAt: string) => void;
  toggle: () => void;
  requestClose: () => void;
};
const MemoryContext = createContext<MemoryState | null>(null);

function useMemory(): MemoryState {
  const state = use(MemoryContext);
  if (state === null) throw new Error("useMemory must be used inside MemoryProvider");
  return state;
}

const EMPTY: StoredMemory = { content: "", updatedAt: null };

export function MemoryProvider({
  memories,
  subjectId,
  children,
}: {
  /** The responder's notes by user id, or null when loading them failed. */
  memories: Readonly<Record<string, StoredMemory>> | null;
  /** The owner of the open conversation, if any: whose note is shown. */
  subjectId: string | undefined;
  children: ReactNode;
}) {
  const wide = useMediaQuery(WIDE_SCREEN);
  // null until the button is used: each screen size keeps its default.
  const [chosenOpen, setChosenOpen] = useState<boolean | null>(null);
  const [confirmingClose, setConfirmingClose] = useState(false);
  // Only the notes touched in this visit; the others read `memories`.
  const [edited, setEdited] = useState<Readonly<Record<string, Note>>>({});

  const panelOpen = chosenOpen ?? true;
  const sheetOpen = !wide && (chosenOpen ?? false);

  function noteOf(userId: string): Note {
    const stored = memories?.[userId] ?? EMPTY;
    return edited[userId] ?? { saved: stored.content, savedAt: stored.updatedAt, draft: stored.content };
  }
  const isDirty = (note: Note) => note.draft !== note.saved;
  const anyDirty = Object.values(edited).some(isDirty);

  function update(userId: string, change: Partial<Note>) {
    setEdited((notes) => ({ ...notes, [userId]: { ...noteOf(userId), ...notes[userId], ...change } }));
  }

  // Closing with unsaved changes asks first.
  function requestClose() {
    if (subjectId !== undefined && isDirty(noteOf(subjectId))) setConfirmingClose(true);
    else setChosenOpen(false);
  }

  function discardAndClose() {
    if (subjectId !== undefined) update(subjectId, { draft: noteOf(subjectId).saved });
    setConfirmingClose(false);
    setChosenOpen(false);
  }

  // Leaving the page (reload, closing the tab) with any unsaved note: the
  // browser asks with its own dialog.
  useEffect(() => {
    if (!anyDirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [anyDirty]);

  const value: MemoryState = {
    unavailable: memories === null,
    wide,
    panelOpen,
    sheetOpen,
    noteOf,
    setDraft: (userId, draft) => update(userId, { draft }),
    // The draft stays as typed: it may have changed while saving.
    markSaved: (userId, content, savedAt) => update(userId, { saved: content, savedAt }),
    toggle: () => ((wide ? panelOpen : sheetOpen) ? requestClose() : setChosenOpen(true)),
    requestClose,
  };

  return (
    <MemoryContext value={value}>
      {children}
      <AlertDialog open={confirmingClose} onOpenChange={setConfirmingClose}>
        <AlertDialogContent>
          <AlertDialogTitle>{fr("Fermer sans enregistrer ?")}</AlertDialogTitle>
          <AlertDialogDescription>{fr("Tes changements dans la mémoire seront perdus.")}</AlertDialogDescription>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="ghost" />}>{fr("Continuer")}</AlertDialogClose>
            <Button variant="destructive" onClick={discardAndClose}>
              {fr("Fermer")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </MemoryContext>
  );
}

/** The « Mémoire » button of a conversation's header. */
export function MemoryToggle() {
  const { wide, panelOpen, sheetOpen, toggle } = useMemory();
  const open = wide ? panelOpen : sheetOpen;
  return (
    <Button variant={open ? "secondary" : "ghost"} size="sm" aria-pressed={open} onClick={toggle}>
      <BrainIcon />
      {fr("Mémoire")}
    </Button>
  );
}

/** Whose note: the owner of the open conversation. */
export type MemorySubject = { userId: string; userName: string | undefined };

/**
 * The note, as a side panel (shown by CSS from lg, so the first paint
 * already has it) or as a bottom sheet below that.
 */
export function MemoryPanel({ subject, className }: { subject: MemorySubject; className?: string }) {
  const { wide, panelOpen, sheetOpen, requestClose } = useMemory();
  return (
    <>
      {panelOpen && (
        <GlassPanel className={cn(className, "hidden lg:flex")}>
          <aside aria-label={fr("Mémoire")} className="flex min-h-0 flex-1 flex-col">
            <MemoryEditor subject={subject} inSheet={false} />
          </aside>
        </GlassPanel>
      )}
      {!wide && (
        <Sheet open={sheetOpen} onOpenChange={(next) => (next ? undefined : requestClose())}>
          <SheetContent
            side="bottom"
            showCloseButton={false}
            className="rounded-t-4xl pb-[env(safe-area-inset-bottom)] data-[side=bottom]:h-(--memory-sheet-height)"
          >
            <MemoryEditor subject={subject} inSheet />
          </SheetContent>
        </Sheet>
      )}
    </>
  );
}

type Mode = "read" | "edit";
const MODES: readonly Mode[] = ["read", "edit"];

function MemoryEditor({ subject, inSheet }: { subject: MemorySubject; inSheet: boolean }) {
  const { unavailable, noteOf, setDraft, markSaved, requestClose } = useMemory();
  const [mode, setMode] = useState<Mode>("read");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { saved, savedAt, draft } = noteOf(subject.userId);
  const dirty = draft !== saved;
  const length = memoryLength(draft);
  const tooLong = length > MEMORY_MAX_LENGTH;
  const canSave = dirty && !tooLong && !saving && !unavailable;

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const result = await saveMemory(subject.userId, draft);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      markSaved(subject.userId, draft, result.savedAt);
    } catch (cause) {
      // The action never throws on its own: the request did not get through.
      console.error("saveMemory did not answer", cause);
      setError(fr("La mémoire n'a pas pu être enregistrée. Vérifie ta connexion, puis réessaie."));
    } finally {
      setSaving(false);
    }
  }

  const Title = inSheet ? SheetTitle : "h2";

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 p-4">
      <header className="flex items-center gap-2">
        <Title className="font-serif text-lg">{fr("Mémoire")}</Title>
        <div role="group" aria-label={fr("Mode")} className="ml-auto flex rounded-full bg-muted p-0.5 text-meta">
          {MODES.map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={mode === value}
              onClick={() => setMode(value)}
              disabled={unavailable}
              className={cn(
                "rounded-full px-3 py-1",
                mode === value ? "bg-background shadow-glass" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {value === "read" ? fr("Lire") : fr("Modifier")}
            </button>
          ))}
        </div>
        <Button variant="ghost" size="icon-sm" onClick={requestClose}>
          <XIcon />
          <span className="sr-only">{fr("Fermer la mémoire")}</span>
        </Button>
      </header>
      <p className="text-meta text-muted-foreground">
        {subject.userName === undefined
          ? fr("Cette note est privée : l'utilisatrice ne la voit jamais.")
          : `${fr("Cette note est privée :")} ${subject.userName} ${fr("ne la voit jamais.")}`}
      </p>

      {unavailable ? (
        <p role="alert" className="flex-1 text-sm text-destructive">
          {fr("La mémoire n'a pas pu être chargée. Recharge la page pour la retrouver.")}
        </p>
      ) : mode === "read" ? (
        <div className="min-h-0 flex-1 overflow-y-auto rounded-xl border border-border bg-background p-3 text-sm">
          {draft.trim() === "" ? (
            <p className="text-muted-foreground">{fr("Rien pour l'instant. Passe en mode « Modifier » pour écrire.")}</p>
          ) : (
            <Markdown>{draft}</Markdown>
          )}
        </div>
      ) : (
        <Textarea
          value={draft}
          onChange={(event) => setDraft(subject.userId, event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.metaKey || event.ctrlKey) && canSave) {
              event.preventDefault();
              void save();
            }
          }}
          aria-label={fr("Texte de la mémoire, en Markdown")}
          aria-invalid={tooLong}
          className="min-h-40 flex-1 resize-none font-mono text-base md:text-sm"
        />
      )}

      <footer className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className={cn("text-meta tabular-nums", tooLong ? "text-destructive" : "text-muted-foreground")}>
          {formatCount(length)} / {formatCount(MEMORY_MAX_LENGTH)}
        </span>
        <span role="status" className="text-meta text-muted-foreground">
          {dirty
            ? fr("Non enregistrée")
            : savedAt !== null && `${fr("Enregistrée à")} ${messageTime(new Date(savedAt))}`}
        </span>
        <Button size="sm" className="ml-auto" onClick={() => void save()} disabled={!canSave}>
          {saving ? fr("Enregistrement…") : fr("Enregistrer")}
        </Button>
        {error !== null && (
          <p role="alert" className="w-full text-meta text-destructive">
            {error}
          </p>
        )}
      </footer>
    </div>
  );
}
