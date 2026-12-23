"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition, type KeyboardEvent } from "react";

import { Markdown } from "@/components/markdown/markdown";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { editMessage, messageVersions, type MessageVersion } from "@/lib/conversations/actions";
import { stampTime } from "@/lib/dates";
import { fr } from "@/lib/typography";
import { cn } from "@/lib/utils";

/**
 * Edits one of the viewer's messages in place of its bubble. The server
 * applies the same rules as sending; the thread then reloads with the new
 * body (and Realtime brings it to the other participant).
 */
export function MessageEditor({
  messageId,
  body,
  onClose,
}: {
  messageId: string;
  body: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const [draft, setDraft] = useState(body);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const errorId = useId();

  function save() {
    // Nothing changed: no request, no version.
    if (draft === body) {
      onClose();
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await editMessage(messageId, draft);
      if (result.ok) {
        router.refresh();
        onClose();
      } else {
        setError(result.error);
      }
    });
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Escape") onClose();
    // The composer sends with Enter; here a message is long-lived text, so
    // Enter stays a line break and Cmd/Ctrl + Enter saves.
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      save();
    }
  }

  return (
    <div className="flex w-full max-w-4/5 flex-col items-end gap-2">
      <Textarea
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={onKeyDown}
        aria-label={fr("Modifier le message")}
        aria-invalid={error !== null}
        aria-describedby={error === null ? undefined : errorId}
        disabled={pending}
        autoFocus
        className="bg-background dark:bg-background"
      />
      {error !== null && (
        <span id={errorId} role="alert" className="text-meta text-destructive">
          {error}
        </span>
      )}
      <span className="flex gap-2">
        <Button variant="ghost" size="sm" onClick={onClose} disabled={pending}>
          {fr("Annuler")}
        </Button>
        <Button size="sm" onClick={save} disabled={pending}>
          {fr("Enregistrer")}
        </Button>
      </span>
    </div>
  );
}

type VersionsState =
  | { status: "closed" }
  | { status: "loading" }
  | { status: "open"; versions: MessageVersion[] }
  | { status: "failed"; error: string };

/**
 * « modifié · 14:32 » under an edited message. A click loads its earlier
 * versions, newest first, and shows them below. Both participants see them.
 */
export function EditedMark({
  messageId,
  editedAt,
  now,
  align = "start",
}: {
  messageId: string;
  /** ISO date, from the server. */
  editedAt: string;
  now: Date;
  align?: "start" | "end";
}) {
  const [state, setState] = useState<VersionsState>({ status: "closed" });
  const panelId = useId();
  // Each opening gets a number: a slow answer to an earlier one is dropped.
  const request = useRef(0);

  async function toggle() {
    const current = ++request.current;
    if (state.status !== "closed") {
      setState({ status: "closed" });
      return;
    }
    setState({ status: "loading" });
    // Loaded at each opening: an edit may have arrived since the last one.
    const result = await messageVersions(messageId);
    if (current !== request.current) return;
    setState(result.ok ? { status: "open", versions: result.versions } : { status: "failed", error: result.error });
  }

  return (
    <div className={cn("flex w-full flex-col", align === "end" ? "items-end" : "items-start")}>
      <button
        type="button"
        onClick={toggle}
        aria-expanded={state.status !== "closed"}
        aria-controls={panelId}
        className="px-1 text-meta text-muted-foreground underline-offset-2 hover:underline"
      >
        {fr("modifié")} · <time dateTime={editedAt}>{stampTime(new Date(editedAt), now)}</time>
      </button>
      <div id={panelId} className="w-full max-w-4/5">
        {state.status === "loading" && (
          <p role="status" className="px-1 text-meta text-muted-foreground">
            {fr("Chargement des versions…")}
          </p>
        )}
        {state.status === "failed" && (
          <p role="alert" className="px-1 text-meta text-destructive">
            {state.error}
          </p>
        )}
        {state.status === "open" && (
          <ol aria-label={fr("Versions précédentes")} className="mt-2 flex flex-col gap-3">
            {state.versions.map((version) => (
              <li key={version.id} className="border-l-2 border-border pl-3 text-muted-foreground">
                <p className="text-meta">
                  {fr("Remplacée")} · <time dateTime={version.replacedAt}>{stampTime(new Date(version.replacedAt), now)}</time>
                </p>
                <Markdown>{version.body}</Markdown>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
