import { DocsSearch } from "@/components/docs/docs-search";
import { DocsPageHeader } from "@/components/docs/docs-shell";
import { PanelBouquet } from "@/components/dither/bouquet";
import { fr } from "@/lib/typography";

/** The welcome screen of the docs: the bouquet, a title and the search. */
export default function DocsHome() {
  return (
    <div className="relative isolate flex min-h-0 flex-1 flex-col">
      <PanelBouquet />
      <DocsPageHeader onBouquet />
      <div className="flex flex-1 flex-col items-center justify-center px-6 pb-24">
        <div className="flex w-full max-w-xl flex-col items-center gap-8 rounded-4xl border border-glass-edge bg-bouquet-veil-strong p-8 text-on-bouquet shadow-glass backdrop-blur-glass text-shadow-bouquet">
          <div className="flex flex-col items-center gap-3 text-center">
            <p className="font-mono text-meta tracking-widest text-on-bouquet-muted uppercase">{fr("vex · docs")}</p>
            <h1 className="font-serif text-greeting md:text-greeting-lg">{/* The ticket's own wording: a wink, kept in English. */}
              {fr("Surf the docs")}</h1>
          </div>
          <DocsSearch autoFocus />
        </div>
      </div>
    </div>
  );
}
