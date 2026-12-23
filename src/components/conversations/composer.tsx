"use client";

import { ArrowUpIcon } from "lucide-react";
import { useState, type KeyboardEvent } from "react";

import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupTextarea,
} from "@/components/ui/input-group";
import { fr } from "@/lib/typography";
import { cn } from "@/lib/utils";

export type SendResult = { ok: true } | { ok: false; error: string };

/**
 * Message input: Enter sends, Shift+Enter adds a line. The draft is only
 * cleared once the server has saved the message, so nothing is lost on error.
 */
export function Composer({
  onSend,
  placeholder,
  autoFocus = false,
  tall = false,
  onDraftChange,
}: {
  onSend: (body: string) => Promise<SendResult>;
  /** Told of every change of the draft, "" as soon as it is sent. */
  onDraftChange?: (draft: string) => void;
  placeholder: string;
  autoFocus?: boolean;
  tall?: boolean;
}) {
  const [value, setValue] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canSend = value.trim() !== "" && !pending;

  async function submit() {
    if (!canSend) return;
    setPending(true);
    setError(null);
    // The other sees the message arrive: the typing signal stops with it.
    onDraftChange?.("");
    try {
      const result = await onSend(value);
      if (result.ok) {
        setValue("");
      } else {
        setError(result.error);
      }
    } catch (unexpected) {
      console.error("send failed", unexpected);
      setError(fr("Ton message n'a pas pu être envoyé. Réessaie dans un instant."));
    } finally {
      setPending(false);
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void submit();
    }
  }

  return (
    <div className="flex flex-col gap-2 short:gap-0">
      {/* The idle send button is disabled: that must not dim the whole field. */}
      <InputGroup className="rounded-3xl bg-background has-disabled:bg-background has-disabled:opacity-100 dark:bg-background dark:has-disabled:bg-background short:has-[>[data-align=block-end]]:flex-row short:has-[>[data-align=block-end]]:items-end">
        <InputGroupTextarea
          aria-label={placeholder}
          autoFocus={autoFocus}
          placeholder={placeholder}
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            onDraftChange?.(event.target.value);
          }}
          onKeyDown={onKeyDown}
          rows={tall ? 2 : 1}
          className={cn("max-h-48 px-5 pt-4 text-base md:text-sm short:max-h-24 short:min-h-11 short:py-3", tall ? "min-h-20" : "min-h-12")}
        />
        <InputGroupAddon align="block-end" className="justify-end px-3 pb-3 short:w-auto short:pb-2">
          <InputGroupButton
            size="icon-sm"
            className="rounded-full bg-ink-accent text-on-accent hover:bg-ink-accent hover:opacity-90 disabled:bg-muted disabled:text-muted-foreground"
            disabled={!canSend}
            onClick={() => void submit()}
          >
            <ArrowUpIcon />
            <span className="sr-only">{fr("Envoyer")}</span>
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
      <p role="alert" aria-live="polite" className="min-h-5 px-5 text-meta text-destructive short:min-h-0">
        {error}
      </p>
    </div>
  );
}

export function Disclaimer({ className }: { className?: string }) {
  return (
    <p className={cn("text-center text-meta text-muted-foreground", className)}>
      {fr("L'erreur est humaine, vérifie les réponses")}
    </p>
  );
}
