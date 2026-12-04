import type { MDXComponents } from "mdx/types";

// Required by @next/mdx with the App Router. The docs site (/docs) will map
// its own components here.
const components: MDXComponents = {};

export function useMDXComponents(): MDXComponents {
  return components;
}
