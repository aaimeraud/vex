import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Markdown, revealLength } from "./markdown";

// The rendered HTML of a message, as the browser would receive it.
function render(body: string) {
  return renderToStaticMarkup(createElement(Markdown, null, body));
}

// A message that just arrived: Streamdown renders it in streaming mode.
function renderRevealed(body: string) {
  const reveal = { animation: "fadeIn" as const, sep: "word" as const, stagger: 28, duration: 520 };
  const props: ComponentProps<typeof Markdown> = { reveal, children: body };
  return renderToStaticMarkup(createElement(Markdown, props));
}

// Anything that could run code or load something the user did not ask for.
// Real tags and attributes only: pasted HTML may stay visible as escaped
// text ("&lt;img …"), which is harmless and wanted.
function expectHarmless(html: string) {
  expect(html).not.toMatch(/<script/i);
  expect(html).not.toMatch(/<img/i);
  expect(html).not.toMatch(/<iframe/i);
  expect(html).not.toMatch(/<[^>]*\son[a-z]+\s*=/i);
  expect(html).not.toMatch(/<[^>]*(href|src)\s*=\s*"\s*javascript:/i);
}

describe("Markdown: pasted HTML and dangerous links", () => {
  it("keeps an <img onerror> as nothing that runs", () => {
    const html = render('Regarde <img src=x onerror="alert(1)"> ça');
    expectHarmless(html);
    // Pasted HTML stays text, shown as typed.
    expect(html).toContain("&lt;img src=x");
  });

  it("never runs a <script>", () => {
    expectHarmless(render("Avant <script>alert(1)</script> après"));
  });

  it("drops a javascript: link but keeps its text, as plain text", () => {
    const html = render("[clique ici](javascript:alert(1))");
    expectHarmless(html);
    expect(html).toContain("clique ici");
    expect(html).not.toContain("[blocked]");
    expect(html).not.toMatch(/data-streamdown="link"/);
  });

  it("only links rehype-sanitize's default protocols", () => {
    for (const body of ["[appeler](tel:0102030405)", "[x](streamdown:interne)", "[x](data:text/html,hi)"]) {
      expect(render(body)).not.toMatch(/data-streamdown="link"/);
    }
    expect(render("[écrire](mailto:camille@vex.test)")).toMatch(/data-streamdown="link"/);
  });

  it("shows no image, even from a plain https address, but keeps its alt text", () => {
    const html = render("![un chat](https://example.com/chat.png)");
    expectHarmless(html);
    expect(html).toContain("un chat");
  });

  it("is just as harmless for a message that just arrived (streaming mode)", () => {
    for (const body of [
      'Regarde <img src=x onerror="alert(1)"> ça',
      "Avant <script>alert(1)</script> après",
      "[clique ici](javascript:alert(1))",
      "![un chat](https://example.com/chat.png)",
    ]) {
      expectHarmless(renderRevealed(body));
    }
  });

  it("drops dangerous attributes from a raw link", () => {
    expectHarmless(render('<a href="https://example.com" onclick="alert(1)">lien</a>'));
  });
});

describe("Markdown: what it does render", () => {
  it("renders lists, tables and links", () => {
    const html = render(
      ["- un", "- deux", "", "| A | B |", "| - | - |", "| 1 | 2 |", "", "[doc](https://example.com)"].join(
        "\n",
      ),
    );
    expect(html).toMatch(/<li[^>]*>.*un/);
    expect(html).toMatch(/<table/);
    // linkSafety: a link is a button that asks before opening the address.
    expect(html).toMatch(/<button[^>]*data-streamdown="link"[^>]*>doc<\/button>/);
  });
});

describe("revealLength", () => {
  const reveal = { stagger: 28, duration: 520, maxBacklogMs: 120 * 28 };

  it("lasts one stagger per word, plus the last word's fade", () => {
    expect(revealLength("trois petits mots", reveal)).toBe(3 * 28 + 520);
  });

  it("stops staggering at the backlog cap", () => {
    expect(revealLength("mot ".repeat(500), reveal)).toBe(120 * 28 + 520);
  });
});
