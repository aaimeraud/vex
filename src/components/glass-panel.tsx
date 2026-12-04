import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

// Frosted glass over the page: veil, blur, light edge and top highlight.
export function GlassPanel({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "relative isolate rounded-4xl border border-glass-edge bg-glass-veil-light shadow-glass backdrop-blur-glass",
        className,
      )}
      {...props}
    />
  );
}
