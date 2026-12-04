"use client";

import { PlusIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { SignOutButton } from "@/components/auth/sign-out-button";
import { Button } from "@/components/ui/button";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar";
import { useDeviceNow } from "@/hooks/use-device-now";
import { listGroup, listLabel } from "@/lib/dates";
import { fr } from "@/lib/typography";

import { TypingIndicator } from "./typing-line";
import { useTyper } from "./typing-provider";
import { UnreadDot } from "./unread-dot";

export type ConversationSummary = {
  id: string;
  title: string;
  /** ISO date, from the server. */
  lastMessageAt: string;
  /** A message of the other is newer than the user's last read. */
  unread: boolean;
};

/** The user's conversations, newest first, grouped by day. */
export function ConversationList({
  conversations,
  displayName,
}: {
  conversations: ConversationSummary[];
  displayName: string;
}) {
  const pathname = usePathname();
  const now = useDeviceNow();
  const { isMobile, setOpenMobile } = useSidebar();
  // Phone: the list is a full screen, so picking an item closes it.
  const close = () => {
    if (isMobile) setOpenMobile(false);
  };

  return (
    <Sidebar variant="floating" collapsible="offcanvas">
      <SidebarHeader className="gap-5 px-4 pt-6 pb-2">
        <div className="flex items-center justify-between">
          <span className="px-1 font-serif text-greeting leading-none lowercase">vex</span>
          {isMobile && (
            <Button variant="ghost" size="icon-sm" onClick={close}>
              <XIcon />
              <span className="sr-only">{fr("Fermer la liste")}</span>
            </Button>
          )}
        </div>
        <Button
          variant="outline"
          className="h-9 justify-start gap-2 rounded-xl text-meta"
          render={<Link href="/" onClick={close} />}
          nativeButton={false}
        >
          <PlusIcon className="text-ink-accent" />
          {fr("Nouvelle conversation")}
        </Button>
      </SidebarHeader>
      <SidebarContent className="gap-3 px-2 pt-2">
        {/* Groups need the device's date: rendered once hydrated. */}
        {now !== null &&
          groupByDay(conversations, now).map(([label, items]) => (
            <SidebarGroup key={label}>
              <SidebarGroupLabel className="mb-1 font-mono tracking-widest uppercase">
                {label}
              </SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu className="gap-1">
                  {items.map((conversation) => (
                    <SidebarMenuItem key={conversation.id}>
                      <SidebarMenuButton
                        isActive={pathname === `/c/${conversation.id}`}
                        className="h-9 text-meta data-active:font-medium"
                        render={<Link href={`/c/${conversation.id}`} onClick={close} />}
                      >
                        <span className="truncate">{conversation.title}</span>
                        {conversation.unread && <UnreadDot />}
                        <RowEnd conversation={conversation} now={now} />
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ))}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          ))}
      </SidebarContent>
      <SidebarFooter className="flex-row items-center justify-between gap-2 px-4 pb-4">
        {/* Settings arrive with the profile ticket; sign-out stays reachable. */}
        <span className="truncate text-meta font-medium">{displayName}</span>
        <SignOutButton />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

// Already sorted newest first by the server: groups keep that order.
function groupByDay(conversations: ConversationSummary[], now: Date) {
  const groups = new Map<string, ConversationSummary[]>();
  for (const conversation of conversations) {
    const label = listGroup(new Date(conversation.lastMessageAt), now);
    groups.set(label, [...(groups.get(label) ?? []), conversation]);
  }
  return [...groups];
}

/** The time of the last message, or "Léo écrit…" while he types. */
function RowEnd({ conversation, now }: { conversation: ConversationSummary; now: Date }) {
  const typer = useTyper(conversation.id);
  if (typer !== null) {
    // The signal wins over the title: the title truncates, not the name.
    return <TypingIndicator name={typer} className="ml-auto shrink-0 text-meta text-ink-accent" />;
  }
  return (
    <span className="ml-auto shrink-0 text-meta text-muted-foreground tabular-nums">
      {listLabel(new Date(conversation.lastMessageAt), now)}
    </span>
  );
}
