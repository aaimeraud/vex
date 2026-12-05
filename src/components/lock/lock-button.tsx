"use client";

import { LockIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { fr } from "@/lib/typography";

import { useLock } from "./lock-provider";

/** Locks the app at once. Only shown once a lock code is defined. */
export function LockButton({ className }: { className?: string }) {
  const { hasCode, lock } = useLock();
  if (!hasCode) return null;
  return (
    <Button variant="ghost" size="icon-sm" onClick={lock} title={fr("Verrouiller")} className={className}>
      <LockIcon />
      <span className="sr-only">{fr("Verrouiller Vex")}</span>
    </Button>
  );
}
