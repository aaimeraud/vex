"use client";

import { PencilIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition, type FormEvent, type KeyboardEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { renameConversation } from "@/lib/conversations/actions";
import { fr } from "@/lib/typography";

/**
 * The title of a conversation in its header, with a pencil to rename it.
 * Both participants rename; the server checks the rules again.
 */
export function ConversationTitle({ conversationId, title }: { conversationId: string; title: string }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(title);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const pencil = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(false);
  const errorId = useId();

  // Back to the pencil when the field closes, instead of the page.
  useEffect(() => {
    if (wasEditing.current && !editing) pencil.current?.focus();
    wasEditing.current = editing;
  }, [editing]);

  function open() {
    setDraft(title);
    setError(null);
    setEditing(true);
  }

  function save(event: FormEvent) {
    event.preventDefault();
    if (draft.trim() === title) {
      setEditing(false);
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await renameConversation(conversationId, draft);
      if (result.ok) {
        // The header and the lists show the new title.
        router.refresh();
        setEditing(false);
      } else {
        setError(result.error);
      }
    });
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") setEditing(false);
  }

  if (editing) {
    return (
      <form onSubmit={save} className="flex min-w-0 flex-1 items-center gap-2">
        {/* The page keeps its heading while the field replaces it. */}
        <h1 className="sr-only">{title}</h1>
        <Input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={onKeyDown}
          aria-label={fr("Titre de la conversation")}
          aria-invalid={error !== null}
          aria-describedby={error === null ? undefined : errorId}
          disabled={pending}
          autoFocus
          className="h-8 min-w-0 text-meta"
        />
        {error !== null && (
          <span id={errorId} role="alert" className="min-w-0 truncate text-meta text-destructive">
            {error}
          </span>
        )}
        <Button type="button" variant="ghost" size="sm" onClick={() => setEditing(false)} disabled={pending}>
          {fr("Annuler")}
        </Button>
        <Button type="submit" size="sm" disabled={pending}>
          {fr("Enregistrer")}
        </Button>
      </form>
    );
  }

  return (
    <span className="flex min-w-0 items-center gap-1">
      <h1 className="truncate text-meta font-medium">{title}</h1>
      <Button
        ref={pencil}
        variant="ghost"
        size="icon-xs"
        className="shrink-0 text-muted-foreground"
        aria-label={fr("Renommer la conversation")}
        onClick={open}
      >
        <PencilIcon />
      </Button>
    </span>
  );
}
