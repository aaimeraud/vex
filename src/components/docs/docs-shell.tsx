"use client";

import { XIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, use, type ReactNode } from "react";

import { ListBouquet } from "@/components/dither/bouquet";
import { Button } from "@/components/ui/button";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { DOCS_NAV } from "@/lib/docs/navigation";
import type { DocsIndex } from "@/lib/docs/search";
import { fr } from "@/lib/typography";

import { DocsSearch } from "./docs-search";

const DocsIndexContext = createContext<DocsIndex | null>(null);

/** The search index, built with the site (see app/docs/layout.tsx). */
export function useDocsIndex(): DocsIndex {
  const index = use(DocsIndexContext);
  // Outside DocsShell the search would silently find nothing.
  if (index === null) throw new Error("useDocsIndex must be used inside DocsShell");
  return index;
}

/** The docs site: the list of pages beside the current page. */
export function DocsShell({ index, children }: { index: DocsIndex; children: ReactNode }) {
  return (
    <DocsIndexContext value={index}>
      <SidebarProvider className="h-svh overflow-hidden">
        <DocsSidebar />
        <SidebarInset className="isolate m-panel h-[calc(100svh-2*var(--spacing-panel))] overflow-hidden rounded-2xl border border-border md:ml-0">
          {children}
        </SidebarInset>
      </SidebarProvider>
    </DocsIndexContext>
  );
}

function DocsSidebar() {
  const pathname = usePathname();
  const { isMobile, setOpenMobile } = useSidebar();
  // Phone: the list is a full screen, so picking a page closes it.
  const close = () => {
    if (isMobile) setOpenMobile(false);
  };

  return (
    <Sidebar variant="floating" collapsible="offcanvas">
      <ListBouquet />
      <SidebarHeader className="gap-4 px-4 pt-6 pb-2">
        <div className="flex items-center justify-between">
          <Link href="/docs" onClick={close} className="flex items-baseline gap-2 px-1">
            <span className="font-serif text-greeting leading-none lowercase">vex</span>
            <span className="font-mono text-meta tracking-widest text-muted-foreground uppercase">{fr("docs")}</span>
          </Link>
          {isMobile && (
            <Button variant="ghost" size="icon-sm" onClick={close}>
              <XIcon />
              <span className="sr-only">{fr("Fermer la liste")}</span>
            </Button>
          )}
        </div>
        <DocsSearch compact />
      </SidebarHeader>
      <SidebarContent>
        <nav aria-label={fr("Pages de la doc")}>
          {DOCS_NAV.map((section) => (
            <SidebarGroup key={section.title}>
              <SidebarGroupLabel>{section.title}</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {section.pages.map((page) => {
                    const href = `/docs/${page.slug}`;
                    return (
                      <SidebarMenuItem key={page.slug}>
                        <SidebarMenuButton
                          isActive={pathname === href}
                          render={<Link href={href} onClick={close} aria-current={pathname === href ? "page" : undefined} />}
                        >
                          {page.title}
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    );
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          ))}
        </nav>
      </SidebarContent>
    </Sidebar>
  );
}

/** The header of a docs page: the sidebar toggle. */
export function DocsPageHeader({ onBouquet = false }: { onBouquet?: boolean }) {
  return (
    <header className="flex h-14 shrink-0 items-center px-4">
      {/* Over flowers, the button needs its own ground. */}
      <SidebarTrigger className={onBouquet ? "rounded-full bg-background" : undefined} />
    </header>
  );
}
