"use client";

import { ChevronLeftIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Composer, type SendResult } from "@/components/conversations/composer";
import { ConversationTitle } from "@/components/conversations/conversation-title";
import { ReadMarker } from "@/components/conversations/read-marker";
import { Thread, type ThreadMessage } from "@/components/conversations/thread";
import { TypingLine } from "@/components/conversations/typing-line";
import { useTypingDraft } from "@/components/conversations/typing-provider";
import { replyToConversation } from "@/lib/conversations/actions";
import type { Turn } from "@/lib/conversations/inbox";
import { fr } from "@/lib/typography";

import { MemoryToggle } from "./memory";
import { VisibilityButton } from "./visibility-button";

/** One conversation, seen by the responder. */
export function ReplyView({
  conversationId,
  title,
  turn,
  followUp,
  ownerName,
  hidden,
  archived,
  messages,
  readReceiptId,
}: {
  conversationId: string;
  title: string;
  turn: Turn;
  /** The responder wrote the last message: writing again is a follow-up. */
  followUp: boolean;
  /** The display name from the owner's profile, never written in the code. */
  ownerName: string;
  /** Hidden from the inbox: offers « Afficher » instead of « Masquer ». */
  hidden: boolean;
  /** Archived by the user: said in the header, nothing else changes. */
  archived: boolean;
  messages: ThreadMessage[];
  readReceiptId: string | null;
}) {
  const router = useRouter();
  const onDraftChange = useTypingDraft(conversationId);

  async function send(body: string): Promise<SendResult> {
    const result = await replyToConversation(conversationId, body);
    // Re-reads the thread and the list: the conversation changes section.
    if (result.ok) router.refresh();
    return result;
  }

  return (
    <>
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-border px-2 md:px-4 short:h-11">
        <Button
          variant="ghost"
          size="icon-sm"
          className="md:hidden"
          render={<Link href="/admin" />}
          nativeButton={false}
        >
          <ChevronLeftIcon />
          <span className="sr-only">{fr("Retour à la liste")}</span>
        </Button>
        <div className="flex min-w-0 flex-col">
          {/* key: a field left open never follows to another conversation. */}
          <ConversationTitle key={conversationId} conversationId={conversationId} title={title} />
          <span className="text-meta text-muted-foreground">
            {turn === "to-answer" ? fr("À répondre") : fr("Répondue")}
            {archived && ` · ${archivedBy(ownerName)}`}
          </span>
        </div>
        <span className="ml-auto flex items-center gap-1">
          {/* Only an answered conversation can be hidden. key: an error of
              another conversation never stays on screen. */}
          {(hidden || turn === "answered") && (
            <VisibilityButton key={conversationId} conversationId={conversationId} hidden={hidden} />
          )}
          <MemoryToggle />
        </span>
      </header>
      <ReadMarker conversationId={conversationId} latestMessageId={messages.at(-1)?.id ?? null} />
      <Thread key={conversationId} messages={messages} readReceiptId={readReceiptId} />
      <TypingLine conversationId={conversationId} />
      <div className="mx-auto w-full max-w-2xl px-3 pb-[max(--spacing(3),env(safe-area-inset-bottom))] md:px-6 short:pb-[max(--spacing(1),env(safe-area-inset-bottom))]">
        <Composer
          onSend={send}
          onDraftChange={onDraftChange}
          placeholder={placeholderFor(followUp, ownerName)}
        />
      </div>
    </>
  );
}

// Only the user archives: the owner's name says who did.
function archivedBy(ownerName: string): string {
  return ownerName === "" ? fr("archivée") : `${fr("archivée par")} ${ownerName}`;
}

// fr() is for the interface's own text, never for a participant's name.
function placeholderFor(followUp: boolean, ownerName: string): string {
  const verb = followUp ? fr("Relancer") : fr("Répondre à");
  // Without a name (profile not loaded), a plain "Répondre" or "Relancer".
  if (ownerName === "") return followUp ? verb : fr("Répondre");
  return `${verb} ${ownerName}`;
}
