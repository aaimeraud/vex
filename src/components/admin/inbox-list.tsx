"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

import { TypingIndicator } from "@/components/conversations/typing-line";
import { useTyper } from "@/components/conversations/typing-provider";
import { UnreadDot } from "@/components/conversations/unread-dot";
import { Avatar } from "@/components/profile/avatar";
import { Button } from "@/components/ui/button";
import { useDeviceNow } from "@/hooks/use-device-now";
import { inboxSections, isResponder } from "@/lib/conversations/inbox";
import { listLabel } from "@/lib/dates";
import { fr } from "@/lib/typography";
import { cn } from "@/lib/utils";

import { VisibilityButton } from "./visibility-button";

export type InboxRow = {
  id: string;
  title: string;
  ownerId: string;
  /** ISO date, from the server. */
  lastMessageAt: string;
  lastMessageAuthorId: string | null;
  /** A message of the user is newer than the responder's last read. */
  unread: boolean;
  /** The last message as one line of plain text. */
  preview: string;
  /** Hidden by the responder: only in the « Masquées » list. */
  hidden: boolean;
  /** Archived by the user: labelled, but stays in its section. */
  archived: boolean;
};

/**
 * The responder's list: "À répondre" first, then "Répondues". « Masquées »
 * swaps it for the hidden conversations.
 */
export function InboxList({ rows }: { rows: InboxRow[] }) {
  const [showHidden, setShowHidden] = useState(false);
  const hidden = rows.filter((row) => row.hidden);
  const { toAnswer, answered } = inboxSections(rows.filter((row) => !row.hidden));
  // Back to the inbox on its own once the last one is shown again, and
  // forgotten: the next « Masquer » must not open this list by itself.
  if (showHidden && hidden.length === 0) setShowHidden(false);
  const filtering = showHidden && hidden.length > 0;

  return (
    <div className="flex flex-col gap-4">
      {hidden.length > 0 && (
        <Button
          variant="ghost"
          size="sm"
          aria-pressed={filtering}
          className="mx-1 justify-between rounded-xl text-meta aria-pressed:bg-sidebar-accent"
          onClick={() => setShowHidden(!filtering)}
        >
          {fr("Masquées")}
          <span className="text-muted-foreground tabular-nums">{hidden.length}</span>
        </Button>
      )}
      {filtering ? (
        <Section label={fr("Masquées")} rows={hidden} hiddenRows />
      ) : (
        <>
          <Section label={fr("À répondre")} rows={toAnswer} accent empty={fr("Rien à répondre.")} />
          <Section label={fr("Répondues")} rows={answered} />
        </>
      )}
    </div>
  );
}

function Section({
  label,
  rows,
  accent = false,
  empty,
  hiddenRows = false,
}: {
  label: string;
  rows: InboxRow[];
  accent?: boolean;
  empty?: string;
  /** Each row says « masquée » and offers « Afficher ». */
  hiddenRows?: boolean;
}) {
  const pathname = usePathname();
  const now = useDeviceNow();

  return (
    <section>
      <h2 className="flex items-center gap-2 px-3 pb-1.5 font-mono text-meta tracking-widest uppercase">
        <span className={accent ? "text-ink-accent" : "text-muted-foreground"}>{label}</span>
        <span className="text-muted-foreground tabular-nums">{rows.length}</span>
      </h2>
      {rows.length === 0 && empty !== undefined && (
        <p className="px-3 py-2 text-meta text-muted-foreground">{empty}</p>
      )}
      <ul className="flex flex-col gap-0.5">
        {rows.map((row) => {
          const href = `/admin/c/${row.id}`;
          return (
            <li key={row.id} className="flex items-center gap-1">
              <Link
                href={href}
                aria-current={pathname === href ? "page" : undefined}
                className={cn(
                  "flex min-w-0 flex-1 flex-col gap-0.5 rounded-xl px-3 py-2.5 hover:bg-sidebar-accent",
                  pathname === href && "bg-sidebar-accent shadow-glass",
                )}
              >
                <span className="flex items-center gap-2">
                  <span className={cn("truncate text-meta", row.unread ? "font-semibold" : "font-medium")}>
                    {row.title}
                  </span>
                  <RowSignal row={row} />
                  {hiddenRows && <RowLabel>{fr("masquée")}</RowLabel>}
                  {row.archived && <RowLabel>{fr("archivée")}</RowLabel>}
                  {/* The device's time zone: shown once hydrated. */}
                  {now !== null && (
                    <span className="ml-auto shrink-0 text-meta text-muted-foreground tabular-nums">
                      {listLabel(new Date(row.lastMessageAt), now)}
                    </span>
                  )}
                </span>
                <RowPreview row={row} />
              </Link>
              {/* Beside the link, never inside: a button in a link is invalid. */}
              {hiddenRows && <VisibilityButton conversationId={row.id} hidden title={row.title} />}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** While she types, her flickering grid in place of the unread dot. */
function RowSignal({ row }: { row: InboxRow }) {
  const typer = useTyper(row.id);
  if (typer !== null) return <Avatar profile={typer} size="xs" variant="grid" />;
  return row.unread ? <UnreadDot /> : null;
}

/** The last message, or "Camille écrit…" while she types. */
function RowPreview({ row }: { row: InboxRow }) {
  const typer = useTyper(row.id);
  if (typer !== null) {
    // The grid already flickers beside the title.
    return <TypingIndicator typer={typer} grid={false} className="text-meta text-ink-accent" />;
  }
  return (
    <span className="truncate text-meta text-muted-foreground">
      {isResponder(row.lastMessageAuthorId, row.ownerId) && fr("Vous : ")}
      {row.preview}
    </span>
  );
}

function RowLabel({ children }: { children: string }) {
  return (
    <span className="shrink-0 rounded-full bg-muted px-1.5 text-meta text-muted-foreground">{children}</span>
  );
}
