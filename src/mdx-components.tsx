import type { MDXComponents } from "mdx/types";
import Link from "next/link";
import { isValidElement, type ComponentProps, type ReactNode } from "react";

import { Markdown } from "@/components/markdown/markdown";
import { slugify } from "@/lib/docs/search";
import { fr } from "@/lib/typography";

// How the docs pages (content/docs/*.mdx) render. Styles: .vex-docs in
// globals.css. Anchors use the same slugify as the search index, so a search
// result lands on its heading.

/** The words of a heading, whatever inline markup it holds. */
function textOf(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement<{ children?: ReactNode }>(node)) return textOf(node.props.children);
  return "";
}

function heading(Tag: "h2" | "h3") {
  return function Heading({ children }: ComponentProps<"h2">) {
    const id = slugify(textOf(children));
    return (
      <Tag id={id} className="group scroll-mt-6">
        {children}
        <a href={`#${id}`} aria-label={fr(`Lien vers « ${textOf(children)} »`)} className="docs-anchor">
          #
        </a>
      </Tag>
    );
  };
}

// A fence longer than any run of backticks inside the code, so the code
// cannot close it early.
function fenced(code: string, language: string): string {
  const longest = Math.max(2, ...(code.match(/`+/g) ?? []).map((run) => run.length));
  const fence = "`".repeat(longest + 1);
  return `${fence}${language}\n${code.replace(/\n$/, "")}\n${fence}`;
}

/** A code block, coloured by the same component as the messages. */
function CodeBlock({ children }: ComponentProps<"pre">) {
  if (!isValidElement<{ className?: string; children?: ReactNode }>(children)) {
    return <pre>{children}</pre>;
  }
  const language = /language-(\S+)/.exec(children.props.className ?? "")?.[1] ?? "";
  return <Markdown>{fenced(textOf(children.props.children), language)}</Markdown>;
}

/** Internal links stay in the app (client navigation); others open as is. */
function Anchor({ href = "", children, ...props }: ComponentProps<"a">) {
  // "//host" is another site, without its scheme.
  if (href.startsWith("/") && !href.startsWith("//")) {
    return (
      <Link href={href} {...props}>
        {children}
      </Link>
    );
  }
  return (
    <a href={href} {...props} {...(href.startsWith("#") ? {} : { target: "_blank", rel: "noreferrer" })}>
      {children}
    </a>
  );
}

const components: MDXComponents = {
  h2: heading("h2"),
  h3: heading("h3"),
  pre: CodeBlock,
  a: Anchor,
  table: (props) => (
    <div className="docs-table">
      <table {...props} />
    </div>
  ),
};

export function useMDXComponents(): MDXComponents {
  return components;
}
