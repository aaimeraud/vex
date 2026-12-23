"use client";

import { createCodePlugin } from "@streamdown/code";
import { useEffect, useState, type ComponentProps } from "react";
import {
  Streamdown,
  defaultRehypePlugins,
  defaultTranslations,
  type AnimateOptions,
  type Components,
  type StreamdownProps,
  type StreamdownTranslations,
} from "streamdown";

import { fr } from "@/lib/typography";
import { cn } from "@/lib/utils";

// The default dark theme greys comments below 4.5:1 on our code background.
const code = createCodePlugin({ themes: ["github-light", "github-dark-default"] });

// Every Markdown of the app goes through this component: messages, earlier
// versions, the responder's memory. The configuration is explicit, because
// a message is written by someone else and rendered in your browser.
// See content/docs/rendu-markdown.mdx.

function rehypePlugin(name: string) {
  const plugin = defaultRehypePlugins[name];
  // Fails the build's tests, never silently: a missing plugin would mean an
  // unsanitized render.
  if (plugin === undefined) throw new Error(`Streamdown has no "${name}" rehype plugin`);
  return plugin;
}

/** A plugin given with its options, as Streamdown's sanitize and harden are. */
function withOptions(name: string) {
  const plugin = rehypePlugin(name);
  if (!Array.isArray(plugin) || typeof plugin[1] !== "object" || plugin[1] === null) {
    throw new Error(`Streamdown's "${name}" rehype plugin has no options`);
  }
  const [attacher, options] = plugin;
  return { attacher, options };
}

// rehype-sanitize's own default protocols. Streamdown adds `tel` and its
// internal `streamdown` to its schema: a message gets neither.
const LINK_PROTOCOLS = ["http", "https", "irc", "ircs", "mailto", "xmpp"];
const IMAGE_PROTOCOLS = ["http", "https"];

const sanitize = withOptions("sanitize");
const harden = withOptions("harden");

/** The smallest shape of a HAST node this file walks. */
type HastNode = {
  type: string;
  tagName?: string;
  properties?: Record<string, unknown>;
  children?: HastNode[];
  value?: string;
};

/** Replaces each image with its alt text: an image stays text, never loads. */
function imagesAsText() {
  function walk(node: HastNode) {
    if (node.children === undefined) return;
    node.children = node.children.map((child) => {
      if (child.type !== "element" || child.tagName !== "img") {
        walk(child);
        return child;
      }
      const alt = child.properties?.alt;
      return { type: "text", value: typeof alt === "string" ? alt : "" };
    });
  }
  return walk;
}

// Replaces Streamdown's default list, which starts with `raw`: `raw` would
// parse pasted HTML into real elements. Order matters: images become text,
// sanitize drops what is dangerous, then harden.
const REHYPE_PLUGINS = [
  imagesAsText,
  [
    sanitize.attacher,
    {
      ...sanitize.options,
      protocols: { href: LINK_PROTOCOLS, src: IMAGE_PROTOCOLS },
    },
  ],
  rehypePlugin("undoubleClobberPrefix"),
  // A link sanitize stripped shows as plain text, not as an English
  // « [blocked] » span with a color outside the tokens.
  [harden.attacher, { ...harden.options, linkBlockPolicy: "text-only", imageBlockPolicy: "remove" }],
] satisfies StreamdownProps["rehypePlugins"];

// An image would load a third-party address the reader never chose. Already
// text by then (imagesAsText): this is the second lock.
const DISALLOWED_ELEMENTS = ["img"];

const TRANSLATIONS: StreamdownTranslations = {
  ...defaultTranslations,
  close: fr("Fermer"),
  copied: fr("Copié"),
  copyCode: fr("Copier"),
  copyLink: fr("Copier le lien"),
  externalLinkWarning: fr("Ce lien ouvre un autre site. Vérifie l'adresse avant de continuer."),
  openExternalLink: fr("Ouvrir le lien externe ?"),
  openLink: fr("Ouvrir le lien"),
};

// Below this, an inline code stays on one line: `npm i` split over two
// lines reads as two words.
const SHORT_INLINE_CODE = 24;

function InlineCode({ className, children, ...props }: ComponentProps<"code">) {
  const short = typeof children === "string" && children.length <= SHORT_INLINE_CODE;
  return (
    <code className={cn(className, short && "whitespace-nowrap")} {...props}>
      {children}
    </code>
  );
}

// Assertion: Streamdown's Components type puts `inlineCode` under a string
// index signature typed for any props, which no component taking code props
// can satisfy. At runtime Streamdown passes exactly the props of a <code>.
const COMPONENTS = { inlineCode: InlineCode } as Components;

/** How long the word fade-in of `text` lasts, in milliseconds. */
export function revealLength(text: string, reveal: AnimateOptions) {
  const words = text.split(/\s+/).filter(Boolean).length;
  const stagger = Math.min(words * (reveal.stagger ?? 0), reveal.maxBacklogMs ?? Infinity);
  return stagger + (reveal.duration ?? 0);
}

/** Renders Markdown written by a participant. Raw Markdown in, never HTML. */
export function Markdown({
  children,
  className,
  reveal,
}: {
  children: string;
  className?: string;
  /** Word-by-word fade-in, for a message that just arrived. */
  reveal?: AnimateOptions;
}) {
  // Streamdown disables the code block's « Copier » while animating: stop
  // once the last word is in.
  const [animating, setAnimating] = useState(reveal !== undefined);
  useEffect(() => {
    if (reveal === undefined) return;
    const timer = setTimeout(() => setAnimating(false), revealLength(children, reveal));
    return () => clearTimeout(timer);
  }, [children, reveal]);

  return (
    <Streamdown
      // Streamdown only animates in streaming mode. The message is already
      // complete, so nothing needs repairing: the incomplete-Markdown parser
      // stays off.
      mode={reveal === undefined ? "static" : "streaming"}
      parseIncompleteMarkdown={false}
      className={cn("vex-markdown", className)}
      rehypePlugins={REHYPE_PLUGINS}
      skipHtml
      disallowedElements={DISALLOWED_ELEMENTS}
      unwrapDisallowed
      linkSafety={{ enabled: true }}
      plugins={{ code }}
      controls={{ code: { copy: true, download: false }, table: false, mermaid: false, image: false }}
      translations={TRANSLATIONS}
      components={COMPONENTS}
      animated={reveal ?? false}
      isAnimating={animating}
    >
      {children}
    </Streamdown>
  );
}
