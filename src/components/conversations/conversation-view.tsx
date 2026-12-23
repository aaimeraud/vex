"use client";

import { useRouter } from "next/navigation";

import { SidebarTrigger } from "@/components/ui/sidebar";
import { sendMessage } from "@/lib/conversations/actions";
import { fr } from "@/lib/typography";

import { Composer, Disclaimer, type SendResult } from "./composer";
import { ConversationActions } from "./conversation-actions";
import { ConversationTitle } from "./conversation-title";
import { ReadMarker } from "./read-marker";
import { Thread, type ThreadMessage } from "./thread";
import { TypingLine } from "./typing-line";
import { useTypingDraft } from "./typing-provider";

export function ConversationView({
  conversationId,
  title,
  archived,
  messages,
  readReceiptId,
}: {
  conversationId: string;
  title: string;
  /** In her archives: offers « Désarchiver » instead of « Archiver ». */
  archived: boolean;
  messages: ThreadMessage[];
  readReceiptId: string | null;
}) {
  const router = useRouter();
  const onDraftChange = useTypingDraft(conversationId);

  async function send(body: string): Promise<SendResult> {
    const result = await sendMessage(conversationId, body);
    // Re-reads the thread and the list (it moves to the top). Real time
    // arrives with its own ticket.
    if (result.ok) router.refresh();
    return result;
  }

  return (
    <>
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-border px-4 short:h-11">
        <SidebarTrigger />
        {/* key: a field left open never follows to another conversation. */}
        <ConversationTitle key={conversationId} conversationId={conversationId} title={title} />
        <ConversationActions key={`actions-${conversationId}`} conversationId={conversationId} title={title} archived={archived} />
      </header>
      <ReadMarker conversationId={conversationId} latestMessageId={messages.at(-1)?.id ?? null} />
      <Thread key={conversationId} messages={messages} readReceiptId={readReceiptId} copyReplies />
      <TypingLine conversationId={conversationId} />
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-1 px-5 pb-[max(--spacing(4),env(safe-area-inset-bottom))] md:px-6 short:gap-0 short:pb-[max(--spacing(1),env(safe-area-inset-bottom))]">
        <Composer onSend={send} onDraftChange={onDraftChange} placeholder={fr("Écrire à Vex…")} />
        <Disclaimer />
      </div>
    </>
  );
}
