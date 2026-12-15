import { describe, it, expect } from "vitest";
import {
  adfToHtml,
  adfToMarkdown,
  htmlToAdf,
  markdownToAdf,
} from "../lib/adf";

describe("Markdown <-> Jira ADF converter", () => {
  it("converts markdown headings, lists, inline marks, and code blocks to ADF", () => {
    const md = [
      "## Overview",
      "",
      "Fix **login** with `token` and [docs](https://example.com).",
      "",
      "- Step one",
      "- Step two",
      "",
      "```ts",
      "const x = 1;",
      "```",
    ].join("\n");

    const adf = markdownToAdf(md);
    expect(adf.type).toBe("doc");
    expect(adf.version).toBe(1);
    expect(adf.content[0].type).toBe("heading");
    expect(adf.content[1].type).toBe("paragraph");
    expect(adf.content[2].type).toBe("bulletList");
    expect(adf.content[3].type).toBe("codeBlock");

    const roundtrip = adfToMarkdown(adf);
    expect(roundtrip).toContain("## Overview");
    expect(roundtrip).toContain("**login**");
    expect(roundtrip).toContain("`token`");
    expect(roundtrip).toContain("[docs](https://example.com)");
    expect(roundtrip).toContain("- Step one");
    expect(roundtrip).toContain("```ts\nconst x = 1;\n```");
  });

  it("handles plain string descriptions (Jira Data Center)", () => {
    expect(adfToMarkdown("Plain text description")).toBe(
      "Plain text description",
    );
    expect(adfToMarkdown(null)).toBe("");
  });

  it("converts @mentions to ADF mention nodes and back", () => {
    const adf = markdownToAdf("Hi @Alice Smith, please review", [
      { accountId: "acc-1", displayName: "Alice Smith" },
    ]);
    expect(adf.content[0].content).toEqual([
      { type: "text", text: "Hi " },
      { type: "mention", attrs: { id: "acc-1", text: "@Alice Smith" } },
      { type: "text", text: ", please review" },
    ]);
    expect(adfToMarkdown(adf)).toBe("Hi @Alice Smith, please review");
  });

  it("preserves line breaks, strikethrough, and horizontal rules in markdownToAdf", () => {
    const adf = markdownToAdf("Line 1\nLine 2\n\n---\n\n~~old~~");
    expect(adf.content[0]).toEqual({
      type: "paragraph",
      content: [
        { type: "text", text: "Line 1" },
        { type: "hardBreak" },
        { type: "text", text: "Line 2" },
      ],
    });
    expect(adf.content[1]).toEqual({ type: "rule" });
    expect(adf.content[2]).toEqual({
      type: "paragraph",
      content: [
        { type: "text", text: "old", marks: [{ type: "strike" }] },
      ],
    });
  });

  it("converts between HTML and ADF for WYSIWYG editor", () => {
    const html =
      '<h2>Title</h2><p><strong>Bold</strong> <em>Italic</em> <s>Strike</s> <code>code</code> <a href="https://example.com">link</a></p><ul><li>Item 1</li><li>Item 2</li></ul><hr><pre><code>const a = 1;</code></pre>';
    const adf = htmlToAdf(html);
    expect(adf.content[0]).toEqual({
      type: "heading",
      attrs: { level: 2 },
      content: [{ type: "text", text: "Title" }],
    });
    expect(adf.content[2].type).toBe("bulletList");
    expect(adf.content[3]).toEqual({ type: "rule" });
    expect(adf.content[4]).toEqual({
      type: "codeBlock",
      content: [{ type: "text", text: "const a = 1;" }],
    });

    const roundtripHtml = adfToHtml(adf);
    expect(roundtripHtml).toContain("<h2>Title</h2>");
    expect(roundtripHtml).toContain("<strong>Bold</strong>");
    expect(roundtripHtml).toContain("<em>Italic</em>");
    expect(roundtripHtml).toContain("<s>Strike</s>");
    expect(roundtripHtml).toContain("<code>code</code>");
    expect(roundtripHtml).toContain('<a href="https://example.com">link</a>');
    expect(roundtripHtml).toContain("<ul><li>Item 1</li><li>Item 2</li></ul>");
    expect(roundtripHtml).toContain("<hr>");
  });
});
