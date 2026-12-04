"use client";

import { useRouter } from "next/navigation";

import { SidebarTrigger } from "@/components/ui/sidebar";
import { sendMessage } from "@/lib/conversations/actions";
import { fr } from "@/lib/typography";

import { Composer, Disclaimer, type SendResult } from "./composer";
import { ReadMarker } from "./read-marker";
import { Thread, type ThreadMessage } from "./thread";

export function ConversationView({
  conversationId,
  title,
  messages,
  readReceiptId,
}: {
  conversationId: string;
  title: string;
  messages: ThreadMessage[];
  readReceiptId: string | null;
}) {
  const router = useRouter();

  async function send(body: string): Promise<SendResult> {
    const result = await sendMessage(conversationId, body);
    // Re-reads the thread and the list (it moves to the top). Real time
    // arrives with its own ticket.
    if (result.ok) router.refresh();
    return result;
  }

  return (
    <>
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-border px-4">
        <SidebarTrigger />
        <h1 className="truncate text-meta font-medium">{title}</h1>
      </header>
      <ReadMarker conversationId={conversationId} latestMessageId={messages.at(-1)?.id ?? null} />
      <Thread key={conversationId} messages={messages} readReceiptId={readReceiptId} />
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-1 px-5 pb-[max(--spacing(4),env(safe-area-inset-bottom))] md:px-6">
        <Composer onSend={send} placeholder={fr("Écrire à Vex…")} />
        <Disclaimer />
      </div>
    </>
  );
}
