"use client";

import { useSelectedLayoutSegment } from "next/navigation";
import type { ReactNode } from "react";

import { PanelBouquet } from "@/components/dither/bouquet";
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
  // "c" in a conversation: the bouquet is veiled for reading.
  const inConversation = useSelectedLayoutSegment() === "c";

  return (
    <TypingProvider selfId={selfId} profiles={profiles} conversationIds={conversations.map((c) => c.id)}>
      <SidebarProvider className="h-svh overflow-hidden">
        <LiveRefresh home="/" />
        <ConversationList conversations={conversations} me={me} />
        <SidebarInset className="isolate m-panel h-[calc(100svh-2*var(--spacing-panel))] overflow-hidden rounded-2xl border border-glass-edge bg-ink shadow-glass md:ml-0">
          <PanelBouquet veiled={inConversation} />
          {children}
        </SidebarInset>
      </SidebarProvider>
    </TypingProvider>
  );
}
