"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { FramedBouquet } from "@/components/dither/bouquet";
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
    // Narrow panel: bouquet on top, composer at the bottom. Wide: two columns.
    <div className="@container flex min-h-0 flex-1 flex-col">
      <header className="flex h-14 shrink-0 items-center px-2 md:px-4 short:h-11">
        <SidebarTrigger className="size-11 md:size-7" />
      </header>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto @split:flex-row @split:overflow-hidden">
        <FramedBouquet className="mx-3 h-(--bouquet-top-height) shrink-0 @max-split:short:hidden @split:order-last @split:mr-3 @split:mb-3 @split:ml-0 @split:h-auto @split:w-2/5" />
        <div className="flex flex-1 flex-col px-4 pt-6 pb-2 short:pt-0 @split:min-h-0 @split:overflow-y-auto @split:px-10">
          <div className="flex w-full max-w-md flex-1 flex-col gap-6 short:gap-3 @split:mx-auto @split:my-auto @split:flex-none">
            <div className="flex min-h-24 flex-col gap-3 short:min-h-0 short:gap-1">
              {/* The device's date and moment: shown once hydrated. */}
              {now !== null && (
                <>
                  <p className="flex items-center gap-2.5 text-meta text-muted-foreground tabular-nums">
                    <span>{fullDate(now)}</span>
                    <span aria-hidden="true" className="h-3 w-px bg-border" />
                    <time>{messageTime(now)}</time>
                  </p>
                  <h1 className="animate-in font-serif text-greeting text-balance duration-(--duration-fade) ease-reveal fade-in @split:text-greeting-lg short:text-greeting">
                    {greetingAt(now, draw)}
                  </h1>
                </>
              )}
            </div>
            <div className="mt-auto flex w-full flex-col gap-1 @split:mt-0">
              <Composer onSend={send} placeholder={fr("Écrire à Vex…")} autoFocus tall />
              <Disclaimer className="@split:px-1 @split:text-left" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
