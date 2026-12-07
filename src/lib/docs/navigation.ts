// The pages of the docs site, by section, in reading order. Adding a page:
// write content/docs/<slug>.mdx, then add one entry here (see the page
// « Écrire la doc »).

export type NavPage = { slug: string; title: string };
export type NavSection = { title: string; pages: readonly NavPage[] };

export const DOCS_NAV: readonly NavSection[] = [
  {
    title: "Prise en main",
    pages: [
      { slug: "demarrage-local", title: "Démarrage en local" },
      { slug: "conventions", title: "Conventions de code" },
      { slug: "tests", title: "Tests" },
      { slug: "ecrire-la-doc", title: "Écrire la doc" },
    ],
  },
  {
    title: "Architecture",
    pages: [
      { slug: "architecture", title: "Architecture d’ensemble" },
      { slug: "temps-reel", title: "Temps réel" },
      { slug: "rendu-markdown", title: "Rendu Markdown" },
      { slug: "deploiement", title: "Déploiement" },
      { slug: "pwa", title: "PWA et service worker" },
      { slug: "securite", title: "Sécurité" },
    ],
  },
  {
    title: "Fonctionnalités",
    pages: [
      { slug: "conversations-et-messages", title: "Conversations et messages" },
      { slug: "vue-admin", title: "Vue admin" },
      { slug: "memoire", title: "Mémoire" },
      { slug: "profil-et-reglages", title: "Profil et réglages" },
      { slug: "verrouillage", title: "Verrouillage" },
      { slug: "notifications", title: "Notifications" },
    ],
  },
  {
    title: "Interface",
    pages: [{ slug: "design-system", title: "Design system" }],
  },
];

/** Every page, in reading order, with its section. */
export function allPages(nav: readonly NavSection[] = DOCS_NAV): (NavPage & { section: string })[] {
  return nav.flatMap((section) => section.pages.map((page) => ({ ...page, section: section.title })));
}

/** The pages before and after `slug` in reading order, for the page footer. */
export function neighbours(
  slug: string,
  nav: readonly NavSection[] = DOCS_NAV,
): { previous: NavPage | null; next: NavPage | null } {
  const pages = nav.flatMap((section) => section.pages);
  const index = pages.findIndex((page) => page.slug === slug);
  if (index === -1) return { previous: null, next: null };
  return { previous: pages[index - 1] ?? null, next: pages[index + 1] ?? null };
}
