import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

// A solid surface over the page, with a thin line around it.
export function Panel({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn("relative isolate rounded-2xl border border-border bg-background", className)}
      {...props}
    />
  );
}
