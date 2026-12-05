import createMDX from "@next/mdx";
import type { NextConfig } from "next";

import { securityHeaders } from "./src/lib/security/headers";
import { supabaseUrl } from "./src/lib/supabase/env";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [
      {
        // Every route: see content/docs/securite.mdx.
        source: "/:path*",
        headers: securityHeaders({ supabaseUrl: supabaseUrl(), development: process.env.NODE_ENV === "development" }),
      },
      {
        // The service worker: never cached, so an update reaches every
        // phone on its next visit, and limited to same-origin scripts.
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
        ],
      },
    ];
  },
  // MDX files are imported as content (content/docs), never routed directly.
  pageExtensions: ["ts", "tsx"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

// remark-gfm: tables and task lists in the docs. Named as a string, as
// Turbopack requires (plugins cannot be passed as functions).
const withMDX = createMDX({
  options: { remarkPlugins: ["remark-gfm"] },
});

export default withMDX(nextConfig);
