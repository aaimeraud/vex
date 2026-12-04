"use client";

import type { ReactNode } from "react";

import { LiveRefresh } from "@/components/live-refresh";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";

import { ConversationList, type ConversationSummary } from "./conversation-list";

/** The user view: the conversation list, and the current screen beside it. */
export function UserShell({
  conversations,
  displayName,
  children,
}: {
  conversations: ConversationSummary[];
  displayName: string;
  children: ReactNode;
}) {
  return (
    <SidebarProvider className="h-svh overflow-hidden">
      <LiveRefresh />
      <ConversationList conversations={conversations} displayName={displayName} />
      <SidebarInset className="m-panel h-[calc(100svh-2*var(--spacing-panel))] overflow-hidden rounded-2xl border border-glass-edge bg-glass-veil-light shadow-glass backdrop-blur-glass md:ml-0">
        {children}
      </SidebarInset>
    </SidebarProvider>
  );
}
