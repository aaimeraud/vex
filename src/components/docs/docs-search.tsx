"use client";

import { SearchIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, type KeyboardEvent } from "react";

import { search } from "@/lib/docs/search";
import { fr } from "@/lib/typography";
import { cn } from "@/lib/utils";

import { useDocsIndex } from "./docs-shell";

/**
 * Searches the docs by page title and heading. A combobox: arrows move
 * through the results, Enter opens one, Escape clears the field.
 */
export function DocsSearch({ autoFocus = false, compact = false }: { autoFocus?: boolean; compact?: boolean }) {
  const router = useRouter();
  const index = useDocsIndex();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [focused, setFocused] = useState(false);
  const listId = useId();
  const results = search(index, query);
  const open = focused && query.trim() !== "";

  function go(href: string) {
    setQuery("");
    router.push(href);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (results.length === 0) return;
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((current) => (current + step + results.length) % results.length);
    } else if (event.key === "Enter" && !event.nativeEvent.isComposing) {
      const result = results[active];
      if (result !== undefined) {
        event.preventDefault();
        go(result.href);
      }
    } else if (event.key === "Escape") {
      setQuery("");
    }
  }

  return (
    <div className="relative w-full">
      <SearchIcon
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground"
      />
      <input
        type="search"
        role="combobox"
        aria-label={fr("Chercher dans la doc")}
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-autocomplete="list"
        aria-activedescendant={open && results[active] !== undefined ? `${listId}-${active}` : undefined}
        placeholder={fr("Chercher un sujet…")}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setActive(0);
        }}
        onKeyDown={onKeyDown}
        onFocus={() => setFocused(true)}
        // The list closes when the focus leaves the field (Tab, a click away).
        onBlur={() => setFocused(false)}
        autoFocus={autoFocus}
        className={cn(
          "w-full rounded-full border border-glass-edge bg-background text-foreground shadow-glass outline-none placeholder:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring/50 text-shadow-none",
          compact ? "h-9 pr-3 pl-10 text-sm" : "h-12 pr-4 pl-11 text-base",
        )}
      />
      {open && results.length === 0 && (
        <p
          role="status"
          className="absolute inset-x-0 top-full z-20 mt-2 rounded-2xl border border-border bg-popover px-4 py-3 text-sm text-muted-foreground shadow-glass text-shadow-none"
        >
          {fr("Aucun résultat.")}
        </p>
      )}
      {open && results.length > 0 && (
        <ul
          id={listId}
          role="listbox"
          aria-label={fr("Résultats")}
          className="absolute inset-x-0 top-full z-20 mt-2 flex max-h-80 flex-col overflow-y-auto rounded-2xl border border-border bg-popover p-1 text-popover-foreground shadow-glass text-shadow-none"
        >
          {results.map((result, i) => (
              <li
                key={result.href}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                // mousedown, not click: the field keeps the focus.
                onMouseDown={(event) => {
                  event.preventDefault();
                  go(result.href);
                }}
                onMouseEnter={() => setActive(i)}
                className={cn(
                  "flex cursor-pointer flex-col rounded-xl px-3 py-2 text-left text-sm",
                  i === active && "bg-muted",
                )}
              >
                <span className="font-medium">{result.label}</span>
                {result.context !== undefined && (
                  <span className="text-meta text-muted-foreground">{result.context}</span>
                )}
              </li>
          ))}
        </ul>
      )}
    </div>
  );
}
