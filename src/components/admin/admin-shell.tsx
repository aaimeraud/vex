"use client";

import { useSelectedLayoutSegment } from "next/navigation";
import type { ReactNode } from "react";

import { SignOutButton } from "@/components/auth/sign-out-button";
import { ListBouquet } from "@/components/dither/bouquet";
import { GlassPanel } from "@/components/glass-panel";
import { LiveRefresh } from "@/components/live-refresh";
import { fr } from "@/lib/typography";
import { cn } from "@/lib/utils";

import { TypingProvider } from "@/components/conversations/typing-provider";

import { InboxList, type InboxRow } from "./inbox-list";

const PANEL = "flex min-h-0 flex-col overflow-hidden rounded-2xl";

/**
 * The responder's view. Desktop: the list and the conversation side by side.
 * Phone: one screen at a time, the list until a conversation is open.
 */
export function AdminShell({
  rows,
  selfId,
  names,
  children,
}: {
  rows: InboxRow[];
  selfId: string;
  /** Display names by participant id, for "Camille écrit…". */
  names: Readonly<Record<string, string>>;
  children: ReactNode;
}) {
  // "c" on /admin/c/[id], null on /admin.
  const conversationOpen = useSelectedLayoutSegment() === "c";

  return (
    <TypingProvider selfId={selfId} names={names} conversationIds={rows.map((row) => row.id)}>
      <div className="flex h-svh gap-panel overflow-hidden p-panel pt-[max(var(--spacing-panel),env(safe-area-inset-top))]">
        <LiveRefresh home="/admin" />
        <GlassPanel
          className={cn(PANEL, "w-full md:w-80 md:shrink-0", conversationOpen && "hidden md:flex")}
        >
          <ListBouquet />
          <header className="flex items-center gap-2 px-5 pt-6 pb-3">
            <span className="font-serif text-greeting leading-none lowercase">vex</span>
            <span className="rounded-full bg-muted px-1.5 font-mono text-meta tracking-widest uppercase">
              {fr("admin")}
            </span>
          </header>
          <nav aria-label={fr("Conversations")} className="min-h-0 flex-1 overflow-y-auto px-2 pb-6">
            <InboxList rows={rows} />
          </nav>
          <footer className="flex justify-end px-4 pb-4">
            <SignOutButton />
          </footer>
        </GlassPanel>
        <GlassPanel className={cn(PANEL, "flex-1", !conversationOpen && "hidden md:flex")}>
          <main className="flex min-h-0 flex-1 flex-col">{children}</main>
        </GlassPanel>
      </div>
    </TypingProvider>
  );
}
