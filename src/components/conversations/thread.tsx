"use client";

import { CheckIcon, CopyIcon, PencilIcon } from "lucide-react";
import { Fragment, useEffect, useRef, useState } from "react";

import { Markdown } from "@/components/markdown/markdown";
import { revealOptions } from "@/components/markdown/reveal-options";
import { Avatar } from "@/components/profile/avatar";
import { Button } from "@/components/ui/button";

import { Marker, MarkerContent } from "@/components/ui/marker";
import { Message, MessageContent, MessageHeader } from "@/components/ui/message";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@/components/ui/message-scroller";
import { useDeviceNow } from "@/hooks/use-device-now";
import { daySeparator, messageTime, sameDay } from "@/lib/dates";
import { fr } from "@/lib/typography";

import { EditedMark, MessageEditor } from "./message-edit";

export type ThreadMessage = {
  id: string;
  body: string;
  /** ISO date, from the server. */
  createdAt: string;
  /** ISO date of the last edit, or null if never edited. */
  editedAt: string | null;
  /** Whether the viewer wrote it. */
  mine: boolean;
  authorName: string;
  /** The author's photo, or null: their initial stands in. */
  authorAvatarUrl: string | null;
};

/**
 * The messages of one conversation. Mount it with `key={conversationId}`:
 * the scroller remembers the messages it has seen, so a new conversation
 * needs a fresh one, or it would anchor on a message of the previous one.
 */
export function Thread({
  messages,
  readReceiptId = null,
  copyReplies = false,
}: {
  messages: ThreadMessage[];
  /** The viewer's message the other has read, shown "Lu" (see read-receipt.ts). */
  readReceiptId?: string | null;
  /** Offers « Copier » under the other's messages (the user's view). */
  copyReplies?: boolean;
}) {
  const now = useDeviceNow();
  // The messages already there when the conversation opened: only the ones
  // that arrive afterwards are revealed. Remounting with a new key resets it.
  const [initial] = useState(() => new Set(messages.map((message) => message.id)));

  return (
    <MessageScrollerProvider autoScroll defaultScrollPosition="end">
      <MessageScroller className="flex-1">
        <MessageScrollerViewport>
          <MessageScrollerContent className="mx-auto w-full max-w-2xl gap-8 px-5 pt-10 pb-14 md:px-6">
            {messages.map((message, index) => {
              const date = new Date(message.createdAt);
              const previous = messages[index - 1];
              const newDay = previous === undefined || !sameDay(new Date(previous.createdAt), date);
              return (
                <Fragment key={message.id}>
                  {/* Days and times need the device's time zone. */}
                  {now !== null && newDay && (
                    <MessageScrollerItem messageId={`day-${message.id}`}>
                      <Marker variant="separator" className="text-meta">
                        <MarkerContent>{daySeparator(date, now)}</MarkerContent>
                      </Marker>
                    </MessageScrollerItem>
                  )}
                  {/* The viewer's own messages anchor the scroll: a reply
                      then appears below without pushing them out of view. */}
                  <MessageScrollerItem messageId={message.id} scrollAnchor={message.mine}>
                    {message.mine ? (
                      <OwnMessage message={message} now={now} read={message.id === readReceiptId} />
                    ) : (
                      <OtherMessage
                        message={message}
                        now={now}
                        reveal={!initial.has(message.id)}
                        copyReply={copyReplies}
                      />
                    )}
                  </MessageScrollerItem>
                </Fragment>
              );
            })}
          </MessageScrollerContent>
        </MessageScrollerViewport>
        <MessageScrollerButton />
      </MessageScroller>
    </MessageScrollerProvider>
  );
}

function OwnMessage({
  message,
  now,
  read,
}: {
  message: ThreadMessage;
  now: Date | null;
  read: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const pencil = useRef<HTMLButtonElement>(null);

  const wasEditing = useRef(false);

  // The editor replaces the bubble: when it closes, focus goes back to the
  // pencil (mounted again by then) instead of falling to the page.
  useEffect(() => {
    if (wasEditing.current && !editing) pencil.current?.focus();
    wasEditing.current = editing;
  }, [editing]);

  return (
    <Message align="end">
      <MessageContent className="items-end gap-1.5">
        {editing ? (
          <MessageEditor messageId={message.id} body={message.body} onClose={() => setEditing(false)} />
        ) : (
          <div className="max-w-4/5 min-w-0 rounded-2xl rounded-br-md border border-glass-edge bg-glass-veil-light px-4 py-3 leading-relaxed shadow-glass backdrop-blur-glass-soft">
            <Markdown>{message.body}</Markdown>
          </div>
        )}
        {/* After hydration only: the time needs the device's time zone, and
            the pencil sits next to it. */}
        {now !== null && (
          <span className="flex items-center gap-1">
            {!editing && (
              <Button
                ref={pencil}
                variant="ghost"
                size="icon-xs"
                className="text-muted-foreground"
                // Several messages share the screen: the time tells them apart.
                aria-label={`${fr("Modifier le message de")} ${messageTime(new Date(message.createdAt))}`}
                onClick={() => setEditing(true)}
              >
                <PencilIcon />
              </Button>
            )}
            <time dateTime={message.createdAt} className="px-1 text-meta text-muted-foreground tabular-nums">
              {messageTime(new Date(message.createdAt))}
            </time>
          </span>
        )}
        {now !== null && message.editedAt !== null && (
          <EditedMark messageId={message.id} editedAt={message.editedAt} now={now} align="end" />
        )}
        {read && <span className="px-1 text-meta text-muted-foreground">{fr("Lu")}</span>}
      </MessageContent>
    </Message>
  );
}

function OtherMessage({
  message,
  now,
  reveal,
  copyReply,
}: {
  message: ThreadMessage;
  now: Date | null;
  reveal: boolean;
  copyReply: boolean;
}) {
  // Read once: a message that arrived while the conversation was open.
  // Never on the server, where `reveal` is always false.
  const [animation] = useState(() => (reveal ? revealOptions() : undefined));
  return (
    <Message>
      <MessageContent className="gap-3">
        <MessageHeader className="items-center gap-2.5 px-0 text-meta font-normal">
          <Avatar name={message.authorName} url={message.authorAvatarUrl} className="size-6 text-xs" />
          <span className="font-serif text-foreground">{message.authorName}</span>
          {now !== null && (
            <time dateTime={message.createdAt} className="text-meta tabular-nums">
              {messageTime(new Date(message.createdAt))}
            </time>
          )}
        </MessageHeader>
        <Markdown className="min-w-0 leading-7" reveal={animation}>
          {message.body}
        </Markdown>
        {now !== null && message.editedAt !== null && (
          <EditedMark messageId={message.id} editedAt={message.editedAt} now={now} />
        )}
        {copyReply && <CopyMessage body={message.body} />}
      </MessageContent>
    </Message>
  );
}

// Long enough to read « Copié », short enough to copy again soon.
const COPIED_FEEDBACK_MS = 2000;

/** Copies the raw Markdown of a reply, as written. */
function CopyMessage({ body }: { body: string }) {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");

  // Back to « Copier » after the feedback, unless the message is gone.
  useEffect(() => {
    if (status !== "copied") return;
    const timer = setTimeout(() => setStatus("idle"), COPIED_FEEDBACK_MS);
    return () => clearTimeout(timer);
  }, [status]);

  function copy() {
    navigator.clipboard.writeText(body).then(
      () => setStatus("copied"),
      // No permission, or not a secure page: say so rather than pretend.
      (error: unknown) => {
        console.error("copying the message failed", error);
        setStatus("failed");
      },
    );
  }

  const copied = status === "copied";
  return (
    <span className="flex items-center gap-2">
      <Button variant="ghost" size="sm" className="-ml-2 text-meta text-muted-foreground" onClick={copy}>
        {copied ? <CheckIcon /> : <CopyIcon />}
        {copied ? fr("Copié") : fr("Copier")}
      </Button>
      {status === "failed" && (
        <span role="alert" className="text-meta text-destructive">
          {fr("Impossible de copier le message.")}
        </span>
      )}
    </span>
  );
}
