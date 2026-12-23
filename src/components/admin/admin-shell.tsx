"use client";

import { useSelectedLayoutSegments } from "next/navigation";
import type { ReactNode } from "react";

import { SignOutButton } from "@/components/auth/sign-out-button";
import { ListBouquet } from "@/components/dither/bouquet";
import { Panel } from "@/components/panel";
import { LiveRefresh } from "@/components/live-refresh";
import { LockButton } from "@/components/lock/lock-button";
import { ProfileSettings } from "@/components/profile/profile-settings";
import { PushOnLaunch } from "@/components/push/push-on-launch";
import { inboxSections } from "@/lib/conversations/inbox";
import type { ParticipantProfile } from "@/lib/profile/profile";
import { fr } from "@/lib/typography";
import { cn } from "@/lib/utils";

import { TypingProvider } from "@/components/conversations/typing-provider";

import { InboxList, type InboxRow } from "./inbox-list";
import { MemoryPanel, MemoryProvider, type StoredMemory } from "./memory";

const PANEL = "flex min-h-0 flex-col overflow-hidden rounded-2xl";

/**
 * The responder's view. Desktop: the list and the conversation side by side.
 * Phone: one screen at a time, the list until a conversation is open.
 */
export function AdminShell({
  rows,
  selfId,
  me,
  profiles,
  memories,
  children,
}: {
  rows: InboxRow[];
  /** The responder's notes by user id (RLS: his eyes only), null if they failed to load. */
  memories: Readonly<Record<string, StoredMemory>> | null;
  selfId: string;
  /** The responder: his photo and name open his settings. */
  me: ParticipantProfile;
  /** Names and photos by participant id, for "Camille écrit…" and the memory. */
  profiles: Readonly<Record<string, ParticipantProfile>>;
  children: ReactNode;
}) {
  // ["c", id] on /admin/c/[id], [] on /admin.
  const [segment, openId] = useSelectedLayoutSegments();
  const conversationOpen = segment === "c";
  // The memory beside a conversation is about its owner.
  const ownerId = rows.find((row) => row.id === openId)?.ownerId;

  return (
    <TypingProvider selfId={selfId} profiles={profiles} conversationIds={rows.map((row) => row.id)}>
      <MemoryProvider memories={memories} subjectId={conversationOpen ? ownerId : undefined}>
        <div className="flex h-svh gap-panel overflow-hidden p-panel pt-[max(var(--spacing-panel),env(safe-area-inset-top))]">
          <LiveRefresh home="/admin" />
          <PushOnLaunch toAnswer={inboxSections(rows).toAnswer.length} />
          {/* The list lies on the page, like the user's. */}
          <div
            className={cn(PANEL, "relative isolate w-full md:w-80 md:shrink-0", conversationOpen && "hidden md:flex")}
          >
            <ListBouquet />
            <header className="flex items-center gap-2 px-5 pt-6 pb-3">
              <span className="font-serif text-greeting leading-none lowercase">vex</span>
              <span className="rounded-full bg-muted px-1.5 font-mono text-meta tracking-widest uppercase">
                {fr("admin")}
              </span>
              <LockButton className="ml-auto" />
            </header>
            <nav aria-label={fr("Conversations")} className="min-h-0 flex-1 overflow-y-auto px-2 pb-6">
              <InboxList rows={rows} />
            </nav>
            <footer className="flex items-center justify-between gap-2 px-4 pb-4">
              <ProfileSettings me={me} notifications className="flex-1" />
              <SignOutButton />
            </footer>
          </div>
          <Panel className={cn(PANEL, "flex-1", !conversationOpen && "hidden md:flex")}>
            <main className="flex min-h-0 flex-1 flex-col">{children}</main>
          </Panel>
          {conversationOpen && ownerId !== undefined && (
            <MemoryPanel
              subject={{ userId: ownerId, userName: profiles[ownerId]?.name }}
              className={cn(PANEL, "w-96 shrink-0")}
            />
          )}
        </div>
      </MemoryProvider>
    </TypingProvider>
  );
}
