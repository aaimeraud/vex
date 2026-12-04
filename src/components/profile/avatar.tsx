import { initialOf } from "@/lib/profile/profile";
import { cn } from "@/lib/utils";

/**
 * A participant's photo, or the initial of their name without one. Size it
 * with a size-* class. Decoration: the name is always written next to it.
 */
export function Avatar({
  name,
  url,
  className,
}: {
  name: string;
  url: string | null;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted font-serif text-muted-foreground select-none",
        className,
      )}
    >
      {url === null ? (
        initialOf(name)
      ) : (
        // A 256 px file from Storage: next/image would only add a hop.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" className="size-full object-cover" />
      )}
    </span>
  );
}
