"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { useDeviceNow } from "@/hooks/use-device-now";
import { inboxSections, isResponder } from "@/lib/conversations/inbox";
import { listLabel } from "@/lib/dates";
import { fr } from "@/lib/typography";
import { cn } from "@/lib/utils";
import { TypingIndicator } from "@/components/conversations/typing-line";
import { useTyper } from "@/components/conversations/typing-provider";
import { UnreadDot } from "@/components/conversations/unread-dot";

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
};

/** The responder's list: "À répondre" first, then "Répondues". */
export function InboxList({ rows }: { rows: InboxRow[] }) {
  const { toAnswer, answered } = inboxSections(rows);
  return (
    <div className="flex flex-col gap-4">
      <Section label={fr("À répondre")} rows={toAnswer} accent empty={fr("Rien à répondre.")} />
      <Section label={fr("Répondues")} rows={answered} />
    </div>
  );
}

function Section({
  label,
  rows,
  accent = false,
  empty,
}: {
  label: string;
  rows: InboxRow[];
  accent?: boolean;
  empty?: string;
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
            <li key={row.id}>
              <Link
                href={href}
                aria-current={pathname === href ? "page" : undefined}
                className={cn(
                  "flex flex-col gap-0.5 rounded-xl px-3 py-2.5 hover:bg-sidebar-accent",
                  pathname === href && "bg-sidebar-accent shadow-glass",
                )}
              >
                <span className="flex items-center gap-2">
                  <span className={cn("truncate text-meta", row.unread ? "font-semibold" : "font-medium")}>
                    {row.title}
                  </span>
                  {row.unread && <UnreadDot />}
                  {/* The device's time zone: shown once hydrated. */}
                  {now !== null && (
                    <span className="ml-auto shrink-0 text-meta text-muted-foreground tabular-nums">
                      {listLabel(new Date(row.lastMessageAt), now)}
                    </span>
                  )}
                </span>
                <RowPreview row={row} />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** The last message, or "Camille écrit…" while she types. */
function RowPreview({ row }: { row: InboxRow }) {
  const typer = useTyper(row.id);
  if (typer !== null) return <TypingIndicator name={typer} className="text-meta text-ink-accent" />;
  return (
    <span className="truncate text-meta text-muted-foreground">
      {isResponder(row.lastMessageAuthorId, row.ownerId) && fr("Vous : ")}
      {row.preview}
    </span>
  );
}
