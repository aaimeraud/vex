import type { Metadata } from "next";

import { DocsShell } from "@/components/docs/docs-shell";
import { docsIndex } from "@/lib/docs/pages";

// The docs site: public, static, and apart from the app. No session, no
// Supabase and no real time here (the proxy does not run on /docs).
export const metadata: Metadata = {
  title: "Docs Vex",
  description: "Comment Vex est construit, et comment y contribuer.",
};

export default async function DocsLayout({ children }: LayoutProps<"/docs">) {
  return <DocsShell index={await docsIndex()}>{children}</DocsShell>;
}
