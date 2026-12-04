"use client";

import { Fragment, useState } from "react";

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

import { RevealText } from "./reveal-text";

export type ThreadMessage = {
  id: string;
  body: string;
  /** ISO date, from the server. */
  createdAt: string;
  /** Whether the viewer wrote it. */
  mine: boolean;
  authorName: string;
};

/**
 * The messages of one conversation. Mount it with `key={conversationId}`:
 * the scroller remembers the messages it has seen, so a new conversation
 * needs a fresh one, or it would anchor on a message of the previous one.
 */
export function Thread({
  messages,
  readReceiptId = null,
}: {
  messages: ThreadMessage[];
  /** The viewer's message the other has read, shown "Lu" (see read-receipt.ts). */
  readReceiptId?: string | null;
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
                      <OtherMessage message={message} now={now} reveal={!initial.has(message.id)} />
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
  return (
    <Message align="end">
      <MessageContent className="items-end gap-1.5">
        {/* Plain text until the Markdown ticket: line breaks are kept. */}
        <p className="max-w-4/5 rounded-2xl rounded-br-md border border-glass-edge bg-glass-veil-light px-4 py-3 leading-relaxed whitespace-pre-wrap shadow-glass backdrop-blur-glass-soft">
          {message.body}
        </p>
        {now !== null && (
          <time dateTime={message.createdAt} className="px-1 text-meta text-muted-foreground tabular-nums">
            {messageTime(new Date(message.createdAt))}
          </time>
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
}: {
  message: ThreadMessage;
  now: Date | null;
  reveal: boolean;
}) {
  return (
    <Message>
      <MessageContent className="gap-3">
        <MessageHeader className="gap-2.5 px-0 text-meta font-normal">
          <span className="font-serif text-foreground">{message.authorName}</span>
          {now !== null && (
            <time dateTime={message.createdAt} className="text-meta tabular-nums">
              {messageTime(new Date(message.createdAt))}
            </time>
          )}
        </MessageHeader>
        <p className="leading-7 whitespace-pre-wrap">
          {reveal ? <RevealText text={message.body} /> : message.body}
        </p>
      </MessageContent>
    </Message>
  );
}
