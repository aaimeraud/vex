"use client";

import type { ReactNode } from "react";

import { LiveRefresh } from "@/components/live-refresh";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import type { ParticipantProfile } from "@/lib/profile/profile";

import { ConversationList, type ConversationSummary } from "./conversation-list";
import { TypingProvider } from "./typing-provider";

/** The user view: the conversation list, and the current screen beside it. */
export function UserShell({
  conversations,
  me,
  selfId,
  profiles,
  children,
}: {
  conversations: ConversationSummary[];
  /** The signed-in user: her photo and name open her settings. */
  me: ParticipantProfile;
  selfId: string;
  /** Names and photos by participant id, for "Léo écrit…". */
  profiles: Readonly<Record<string, ParticipantProfile>>;
  children: ReactNode;
}) {
  return (
    <TypingProvider selfId={selfId} profiles={profiles} conversationIds={conversations.map((c) => c.id)}>
      <SidebarProvider className="h-svh overflow-hidden">
        <LiveRefresh home="/" />
        <ConversationList conversations={conversations} me={me} />
        <SidebarInset className="isolate m-panel h-[calc(100svh-2*var(--spacing-panel))] overflow-hidden rounded-2xl border border-border md:ml-0">
          {children}
        </SidebarInset>
      </SidebarProvider>
    </TypingProvider>
  );
}
