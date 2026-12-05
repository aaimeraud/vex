import type { ReactNode } from "react";

import { fr } from "@/lib/typography";

// The pieces every part of the settings panel shares: a titled section and
// the line below it that reports saving, success or failure.

export type Status =
  | { kind: "idle" }
  | { kind: "saving" }
  | { kind: "done"; message: string }
  | { kind: "error"; message: string };

export const IDLE: Status = { kind: "idle" };

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="font-mono text-meta tracking-widest text-muted-foreground uppercase">{title}</h3>
      {children}
    </section>
  );
}

export function StatusLine({ status }: { status: Status }) {
  if (status.kind === "error") {
    return (
      <p role="alert" className="text-meta text-destructive">
        {status.message}
      </p>
    );
  }
  return (
    <p role="status" className="text-meta text-muted-foreground">
      {status.kind === "done" ? status.message : status.kind === "saving" ? fr("Enregistrement…") : ""}
    </p>
  );
}
