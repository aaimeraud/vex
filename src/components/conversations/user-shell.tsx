"use client";

import type { ReactNode } from "react";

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
  return (
    <TypingProvider selfId={selfId} names={names} conversationIds={conversations.map((c) => c.id)}>
      <SidebarProvider className="h-svh overflow-hidden">
        <LiveRefresh home="/" />
        <ConversationList conversations={conversations} displayName={displayName} />
        <SidebarInset className="m-panel h-[calc(100svh-2*var(--spacing-panel))] overflow-hidden rounded-2xl border border-glass-edge bg-glass-veil-light shadow-glass backdrop-blur-glass md:ml-0">
          {children}
        </SidebarInset>
      </SidebarProvider>
    </TypingProvider>
  );
}
