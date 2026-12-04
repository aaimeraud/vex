"use client";

import { EyeIcon, EyeOffIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { hideConversation, showConversation } from "@/lib/conversations/actions";
import { fr } from "@/lib/typography";

/** « Masquer » an answered conversation, or « Afficher » a hidden one. */
export function VisibilityButton({
  conversationId,
  hidden,
  title,
}: {
  conversationId: string;
  hidden: boolean;
  /** Names the conversation when several buttons share a screen. */
  title?: string;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function toggle() {
    setError(null);
    startTransition(async () => {
      const result = await (hidden ? showConversation : hideConversation)(conversationId);
      if (result.ok) {
        // The list moves it in or out of « Masquées ».
        router.refresh();
      } else {
        setError(result.error);
      }
    });
  }

  return (
    <span className="flex shrink-0 items-center gap-2">
      {error !== null && (
        <span role="alert" className="text-meta text-destructive">
          {error}
        </span>
      )}
      <Button
        variant="ghost"
        size="sm"
        className="text-meta"
        disabled={pending}
        onClick={toggle}
        aria-label={title === undefined ? undefined : `${hidden ? fr("Afficher") : fr("Masquer")} ${title}`}
      >
        {hidden ? <EyeIcon /> : <EyeOffIcon />}
        {hidden ? fr("Afficher") : fr("Masquer")}
      </Button>
    </span>
  );
}
