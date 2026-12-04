"use client";

import { ArchiveIcon, ArchiveRestoreIcon, Trash2Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";

import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { archiveConversation, deleteConversation, unarchiveConversation } from "@/lib/conversations/actions";
import { fr } from "@/lib/typography";

/** « Archiver » or « Désarchiver », and « Supprimer », in the user's header. */
export function ConversationActions({
  conversationId,
  title,
  archived,
}: {
  conversationId: string;
  title: string;
  archived: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function toggleArchive() {
    setError(null);
    startTransition(async () => {
      const result = await (archived ? unarchiveConversation : archiveConversation)(conversationId);
      // The list moves it in or out of « Archives ».
      if (result.ok) router.refresh();
      else setError(result.error);
    });
  }

  return (
    <span className="ml-auto flex shrink-0 items-center gap-1">
      {error !== null && (
        <span role="alert" className="min-w-0 truncate text-meta text-destructive">
          {error}
        </span>
      )}
      <Button variant="ghost" size="sm" className="text-meta" disabled={pending} onClick={toggleArchive}>
        {archived ? <ArchiveRestoreIcon /> : <ArchiveIcon />}
        <span className="max-md:sr-only">{archived ? fr("Désarchiver") : fr("Archiver")}</span>
      </Button>
      <DeleteButton conversationId={conversationId} title={title} />
    </span>
  );
}

/** « Supprimer », after a confirmation that says it cannot be undone. */
function DeleteButton({ conversationId, title }: { conversationId: string; title: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const cancel = useRef<HTMLButtonElement>(null);

  function confirm() {
    setError(null);
    startTransition(async () => {
      const result = await deleteConversation(conversationId);
      if (result.ok) {
        setOpen(false);
        // Its page no longer exists: back to a new conversation.
        router.replace("/");
        router.refresh();
      } else {
        setError(result.error);
      }
    });
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        // Not while the delete runs: the answer must reach this dialog.
        if (!pending) setOpen(next);
        if (!next) setError(null);
      }}
    >
      <AlertDialogTrigger render={<Button variant="ghost" size="sm" className="text-meta text-destructive" />}>
        <Trash2Icon />
        <span className="max-md:sr-only">{fr("Supprimer")}</span>
      </AlertDialogTrigger>
      {/* Focus starts on « Annuler »: the safe choice, never the delete. */}
      <AlertDialogContent initialFocus={cancel}>
        <AlertDialogTitle>{fr("Supprimer cette conversation ?")}</AlertDialogTitle>
        {/* The title is the user's own text: shown as written, apart. */}
        <p className="truncate font-medium">{title}</p>
        <AlertDialogDescription>
          {fr("Elle et tous ses messages seront effacés définitivement, pour toi comme pour Vex. Cette action ne peut pas être annulée.")}
        </AlertDialogDescription>
        {error !== null && (
          <p role="alert" className="text-meta text-destructive">
            {error}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogClose ref={cancel} render={<Button variant="ghost" size="sm" disabled={pending} />}>
            {fr("Annuler")}
          </AlertDialogClose>
          <Button variant="destructive" size="sm" disabled={pending} onClick={confirm}>
            {fr("Supprimer définitivement")}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
