import type { MDXContent } from "mdx/types";
import type { Metadata } from "next";
import Link from "next/link";

import { DocsPageHeader } from "@/components/docs/docs-shell";
import { allPages, neighbours } from "@/lib/docs/navigation";
import { fr } from "@/lib/typography";

// Static pages: one per entry of the navigation, built ahead of time. Any
// other slug is a 404.
export const dynamicParams = false;

export function generateStaticParams() {
  return allPages().map((page) => ({ slug: page.slug }));
}

// What every content/docs/*.mdx exports (see « Écrire la doc »).
type DocsModule = { default: MDXContent; metadata: { title: string; description: string } };

function isDocsModule(value: unknown): value is DocsModule {
  if (typeof value !== "object" || value === null) return false;
  // Read as a record only to check each field: this guard is the check.
  const { default: content, metadata } = value as Record<string, unknown>;
  if (typeof content !== "function" || typeof metadata !== "object" || metadata === null) return false;
  const { title, description } = metadata as Record<string, unknown>;
  return typeof title === "string" && typeof description === "string";
}

// A dynamic import is untyped: the shape is checked at runtime, so a page
// without its metadata fails the build with a clear message.
async function load(slug: string): Promise<DocsModule> {
  const page: unknown = await import(`../../../../content/docs/${slug}.mdx`);
  if (!isDocsModule(page)) {
    throw new Error(`content/docs/${slug}.mdx must export metadata { title, description }`);
  }
  return page;
}

export async function generateMetadata({ params }: PageProps<"/docs/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const { metadata } = await load(slug);
  return { title: `${metadata.title} · Docs Vex`, description: metadata.description };
}

export default async function DocsPage({ params }: PageProps<"/docs/[slug]">) {
  const { slug } = await params;
  const { default: Content } = await load(slug);
  const { previous, next } = neighbours(slug);

  return (
    <>
      <DocsPageHeader />
      {/* Only this area scrolls, never the page. */}
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-12 px-6 pt-2 pb-16 md:px-10">
          <article className="vex-docs">
            <Content />
          </article>
          <nav aria-label={fr("Pages voisines")} className="grid grid-cols-2 gap-4 border-t border-border pt-6">
            {previous !== null && (
              <Link href={`/docs/${previous.slug}`} className="flex flex-col gap-1 rounded-xl p-3 hover:bg-muted">
                <span className="text-meta text-muted-foreground">{fr("Précédent")}</span>
                <span className="font-medium">{previous.title}</span>
              </Link>
            )}
            {next !== null && (
              <Link
                href={`/docs/${next.slug}`}
                className="col-start-2 flex flex-col items-end gap-1 rounded-xl p-3 text-right hover:bg-muted"
              >
                <span className="text-meta text-muted-foreground">{fr("Suivant")}</span>
                <span className="font-medium">{next.title}</span>
              </Link>
            )}
          </nav>
        </div>
      </div>
    </>
  );
}
