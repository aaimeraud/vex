"use client";

import { useSelectedLayoutSegment } from "next/navigation";
import type { ReactNode } from "react";

import { PanelBouquet } from "@/components/dither/bouquet";
import { LiveRefresh } from "@/components/live-refresh";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";

import { ConversationList, type ConversationSummary } from "./conversation-list";
import { TypingProvider } from "./typing-provider";

/** The user view: the conversation list, and the current screen beside it. */
export function UserShell({
  conversations,
  displayName,
  selfId,
  names,
  children,
}: {
  conversations: ConversationSummary[];
  displayName: string;
  selfId: string;
  /** Display names by participant id, for "Léo écrit…". */
  names: Readonly<Record<string, string>>;
  children: ReactNode;
}) {
  // "c" in a conversation: the bouquet is veiled for reading.
  const inConversation = useSelectedLayoutSegment() === "c";

  return (
    <TypingProvider selfId={selfId} names={names} conversationIds={conversations.map((c) => c.id)}>
      <SidebarProvider className="h-svh overflow-hidden">
        <LiveRefresh home="/" />
        <ConversationList conversations={conversations} displayName={displayName} />
        <SidebarInset className="isolate m-panel h-[calc(100svh-2*var(--spacing-panel))] overflow-hidden rounded-2xl border border-glass-edge bg-ink shadow-glass md:ml-0">
          <PanelBouquet veiled={inConversation} />
          {children}
        </SidebarInset>
      </SidebarProvider>
    </TypingProvider>
  );
}
