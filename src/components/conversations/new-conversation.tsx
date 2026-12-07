"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { SidebarTrigger } from "@/components/ui/sidebar";
import { useDeviceNow } from "@/hooks/use-device-now";
import { createConversation } from "@/lib/conversations/actions";
import { fullDate, messageTime } from "@/lib/dates";
import { greetingAt } from "@/lib/moment";
import { fr } from "@/lib/typography";

import { Composer, Disclaimer, type SendResult } from "./composer";

/** The "Nouvelle conversation" screen: date, greeting and the first message. */
export function NewConversation() {
  const router = useRouter();
  const now = useDeviceNow();
  // One draw per visit of the screen, so the greeting does not change while
  // the user types.
  const [draw] = useState(() => Math.random());

  async function send(body: string): Promise<SendResult> {
    const result = await createConversation(body);
    if (result.ok) {
      router.push(`/c/${result.id}`);
      router.refresh();
    }
    return result;
  }

  return (
    <>
      <header className="flex h-14 shrink-0 items-center px-4">
        <SidebarTrigger className="text-on-bouquet" />
      </header>
      {/* Phone: the whole bouquet is lightly frosted, the flowers still show
          through. Desktop: a glass card instead, around the greeting. */}
      <div aria-hidden="true" className="absolute inset-0 -z-1 bg-bouquet-veil-strong backdrop-blur-xs md:hidden" />
      <div className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto px-6 pt-4 pb-14">
        <div className="my-auto flex w-full max-w-xl flex-col items-center gap-8 text-on-bouquet text-shadow-bouquet md:rounded-4xl md:border md:border-glass-edge md:bg-bouquet-veil-strong md:p-8 md:pt-10 md:shadow-glass md:backdrop-blur-glass">
          <div className="flex min-h-24 flex-col items-center gap-4 text-center">
            {/* The device's date and moment: shown once hydrated. */}
            {now !== null && (
              <>
                <p className="flex items-center gap-2.5 text-meta text-on-bouquet-muted tabular-nums">
                  <span>{fullDate(now)}</span>
                  <span aria-hidden="true" className="h-3 w-px bg-on-bouquet-muted" />
                  <time>{messageTime(now)}</time>
                </p>
                <h1 className="animate-in font-serif text-greeting text-balance duration-(--duration-fade) ease-reveal fade-in md:text-greeting-lg">
                  {greetingAt(now, draw)}
                </h1>
              </>
            )}
          </div>
          <div className="flex w-full flex-col gap-1">
            <Composer onSend={send} placeholder={fr("Écrire à Vex…")} autoFocus tall />
            <Disclaimer className="text-on-bouquet-muted" />
          </div>
        </div>
      </div>
    </>
  );
}
