import { describe, it, expect } from "vitest";
import { adfToMarkdown, markdownToAdf } from "../lib/adf";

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
});
