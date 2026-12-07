"use client";

import { ChevronDownIcon, ChevronRightIcon, PlusIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useId, useState } from "react";

import { SignOutButton } from "@/components/auth/sign-out-button";
import { LockButton } from "@/components/lock/lock-button";
import { ProfileSettings } from "@/components/profile/profile-settings";
import { ListBouquet } from "@/components/dither/bouquet";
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
import type { ParticipantProfile } from "@/lib/profile/profile";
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
  /** In her archives, out of the main list. */
  archived: boolean;
};

/** The user's conversations, newest first, grouped by day; her archives apart. */
export function ConversationList({
  conversations,
  me,
}: {
  conversations: ConversationSummary[];
  me: ParticipantProfile;
}) {
  const pathname = usePathname();
  const now = useDeviceNow();
  const mainList = conversations.filter((c) => !c.archived);
  const archives = conversations.filter((c) => c.archived);
  const archivesId = useId();
  // Closed by default; opened when an archived conversation comes on screen,
  // and the toggle still closes it.
  const [showArchives, setShowArchives] = useState(false);
  const [seenPath, setSeenPath] = useState(pathname);
  if (pathname !== seenPath) {
    setSeenPath(pathname);
    if (archives.some((c) => pathname === `/c/${c.id}`)) setShowArchives(true);
  }
  const { isMobile, setOpenMobile } = useSidebar();
  // Phone: the list is a full screen, so picking an item closes it.
  const close = () => {
    if (isMobile) setOpenMobile(false);
  };

  return (
    <Sidebar variant="floating" collapsible="offcanvas">
      <ListBouquet />
      <SidebarHeader className="gap-5 px-4 pt-6 pb-2">
        <div className="flex items-center justify-between">
          <span className="px-1 font-serif text-greeting leading-none lowercase">vex</span>
          <div className="flex items-center gap-1">
            <LockButton />
            {isMobile && (
              <Button variant="ghost" size="icon-sm" onClick={close}>
                <XIcon />
                <span className="sr-only">{fr("Fermer la liste")}</span>
              </Button>
            )}
          </div>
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
          groupByDay(mainList, now).map(([label, items]) => (
            <SidebarGroup key={label}>
              <SidebarGroupLabel className="mb-1 font-mono tracking-widest uppercase">
                {label}
              </SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu className="gap-1">
                  {items.map((conversation) => (
                    <ConversationRow key={conversation.id} conversation={conversation} now={now} onPick={close} />
                  ))}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          ))}
        {now !== null && archives.length > 0 && (
          <SidebarGroup>
            <SidebarGroupLabel
              render={
                <button
                  type="button"
                  aria-expanded={showArchives}
                  aria-controls={archivesId}
                  onClick={() => setShowArchives(!showArchives)}
                />
              }
              className="mb-1 gap-1 font-mono tracking-widest uppercase"
            >
              {showArchives ? <ChevronDownIcon /> : <ChevronRightIcon />}
              {fr("Archives")}
              {/* Folded, an unread reply would go unnoticed. */}
              {archives.some((c) => c.unread) && <UnreadDot />}
              <span className="ml-auto tabular-nums">{archives.length}</span>
            </SidebarGroupLabel>
            {/* Always in the DOM, for aria-controls; hidden when closed. */}
            <SidebarGroupContent id={archivesId} hidden={!showArchives}>
                <SidebarMenu className="gap-1">
                  {archives.map((conversation) => (
                    <ConversationRow key={conversation.id} conversation={conversation} now={now} onPick={close} />
                  ))}
                </SidebarMenu>
              </SidebarGroupContent>
          </SidebarGroup>
        )}
      </SidebarContent>
      <SidebarFooter className="flex-row items-center justify-between gap-2 px-4 pb-4">
        <ProfileSettings me={me} className="flex-1" />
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

function ConversationRow({
  conversation,
  now,
  onPick,
}: {
  conversation: ConversationSummary;
  now: Date;
  onPick: () => void;
}) {
  const pathname = usePathname();
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        isActive={pathname === `/c/${conversation.id}`}
        className="h-9 text-meta data-active:font-medium"
        render={<Link href={`/c/${conversation.id}`} onClick={onPick} />}
      >
        <span className="truncate">{conversation.title}</span>
        {conversation.unread && <UnreadDot />}
        <RowEnd conversation={conversation} now={now} />
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}

/** The time of the last message, or "Léo écrit…" while he types. */
function RowEnd({ conversation, now }: { conversation: ConversationSummary; now: Date }) {
  const typer = useTyper(conversation.id);
  if (typer !== null) {
    // The signal wins over the title: the title truncates, not the name.
    return <TypingIndicator typer={typer} className="ml-auto shrink-0 text-meta text-ink-accent" />;
  }
  return (
    <span className="ml-auto shrink-0 text-meta text-muted-foreground tabular-nums">
      {listLabel(new Date(conversation.lastMessageAt), now)}
    </span>
  );
}
