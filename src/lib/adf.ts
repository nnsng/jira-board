export interface AdfMark {
  type: string;
  attrs?: Record<string, unknown>;
}

export interface AdfNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: AdfNode[];
  text?: string;
  marks?: AdfMark[];
}

export interface AdfDocument {
  version: 1;
  type: "doc";
  content: AdfNode[];
}

export interface AdfMentionUser {
  accountId: string;
  displayName: string;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function renderInlineMarks(text: string, marks?: AdfMark[]): string {
  if (!marks || marks.length === 0) return text;
  let out = text;
  for (const mark of marks) {
    if (mark.type === "code") {
      out = `\`${out}\``;
    } else if (mark.type === "strong") {
      out = `**${out}**`;
    } else if (mark.type === "em") {
      out = `*${out}*`;
    } else if (mark.type === "strike") {
      out = `~~${out}~~`;
    } else if (mark.type === "link" && typeof mark.attrs?.href === "string") {
      out = `[${out}](${mark.attrs.href})`;
    }
  }
  return out;
}

function renderInlineNodes(nodes?: AdfNode[]): string {
  if (!nodes) return "";
  return nodes
    .map((node) => {
      if (node.type === "text") {
        return renderInlineMarks(node.text ?? "", node.marks);
      }
      if (node.type === "hardBreak") {
        return "\n";
      }
      if (node.type === "mention") {
        const text = node.attrs?.text;
        return typeof text === "string" ? text : "@user";
      }
      return renderInlineNodes(node.content);
    })
    .join("");
}

function renderBlockNode(node: AdfNode, orderedIndex?: number): string {
  switch (node.type) {
    case "paragraph":
      return renderInlineNodes(node.content);
    case "heading": {
      const level = Number(node.attrs?.level ?? 1);
      const hashes = "#".repeat(Math.min(Math.max(level, 1), 6));
      return `${hashes} ${renderInlineNodes(node.content)}`;
    }
    case "bulletList":
      return (node.content ?? [])
        .map((item) => `- ${renderBlockNode(item)}`)
        .join("\n");
    case "orderedList":
      return (node.content ?? [])
        .map((item, idx) => `${idx + 1}. ${renderBlockNode(item)}`)
        .join("\n");
    case "listItem": {
      const inner = (node.content ?? [])
        .map((child) => renderBlockNode(child, orderedIndex))
        .join("\n");
      return inner;
    }
    case "blockquote":
      return (node.content ?? [])
        .map((child) => `> ${renderBlockNode(child)}`)
        .join("\n");
    case "codeBlock": {
      const lang =
        typeof node.attrs?.language === "string" ? node.attrs.language : "";
      const code = (node.content ?? []).map((c) => c.text ?? "").join("");
      return `\`\`\`${lang}\n${code}\n\`\`\``;
    }
    case "rule":
      return "---";
    default:
      if (node.text) return node.text;
      if (node.content) {
        return node.content.map((c) => renderBlockNode(c)).join("\n\n");
      }
      return "";
  }
}

export function adfToMarkdown(adf: unknown): string {
  if (!adf) return "";
  if (typeof adf === "string") return adf;
  if (typeof adf !== "object") return "";
  const doc = adf as AdfNode;
  if (!Array.isArray(doc.content)) {
    return doc.text ?? "";
  }
  return doc.content
    .map((node) => renderBlockNode(node))
    .filter((s) => s.length > 0)
    .join("\n\n");
}

function parseInlineMarkdown(
  text: string,
  mentions: AdfMentionUser[] = [],
): AdfNode[] {
  const nodes: AdfNode[] = [];
  const sortedMentions = [...mentions]
    .filter((m) => m.displayName.trim().length > 0)
    .sort((a, b) => b.displayName.length - a.displayName.length);
  const mentionMap = new Map<string, AdfMentionUser>();
  for (const m of sortedMentions) {
    mentionMap.set(`@${m.displayName}`, m);
  }
  const mentionAlternation = sortedMentions
    .map((m) => `@${escapeRegExp(m.displayName)}`)
    .join("|");
  const basePattern =
    "\\*\\*[^*]+\\*\\*|\\*[^*]+\\*|`[^`]+`|\\[[^\\]]+\\]\\([^)]+\\)";
  const pattern = new RegExp(
    mentionAlternation ? `(${mentionAlternation}|${basePattern})` : `(${basePattern})`,
    "g",
  );
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push({ type: "text", text: text.slice(lastIndex, match.index) });
    }
    const token = match[0];
    const mentioned = mentionMap.get(token);
    if (mentioned) {
      nodes.push({
        type: "mention",
        attrs: {
          id: mentioned.accountId,
          text: `@${mentioned.displayName}`,
        },
      });
    } else if (token.startsWith("**") && token.endsWith("**")) {
      nodes.push({
        type: "text",
        text: token.slice(2, -2),
        marks: [{ type: "strong" }],
      });
    } else if (token.startsWith("*") && token.endsWith("*")) {
      nodes.push({
        type: "text",
        text: token.slice(1, -1),
        marks: [{ type: "em" }],
      });
    } else if (token.startsWith("`") && token.endsWith("`")) {
      nodes.push({
        type: "text",
        text: token.slice(1, -1),
        marks: [{ type: "code" }],
      });
    } else if (token.startsWith("[")) {
      const linkMatch = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (linkMatch) {
        nodes.push({
          type: "text",
          text: linkMatch[1],
          marks: [{ type: "link", attrs: { href: linkMatch[2] } }],
        });
      }
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push({ type: "text", text: text.slice(lastIndex) });
  }

  return nodes.length > 0 ? nodes : [{ type: "text", text: "" }];
}

export function markdownToAdf(
  markdown: string,
  mentions: AdfMentionUser[] = [],
): AdfDocument {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const content: AdfNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (line.trim() === "") {
      i++;
      continue;
    }

    // Fenced code block
    if (line.trim().startsWith("```")) {
      const lang = line.trim().slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i++;
      }
      i++; // skip closing ```
      content.push({
        type: "codeBlock",
        ...(lang ? { attrs: { language: lang } } : {}),
        content: [{ type: "text", text: codeLines.join("\n") }],
      });
      continue;
    }

    // Heading
    const headingMatch = /^(#{1,6})\s+(.+)$/.exec(line);
    if (headingMatch) {
      content.push({
        type: "heading",
        attrs: { level: headingMatch[1].length },
        content: parseInlineMarkdown(headingMatch[2], mentions),
      });
      i++;
      continue;
    }

    // Bullet list
    if (/^[-*]\s+/.test(line)) {
      const items: AdfNode[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i])) {
        const itemText = lines[i].replace(/^[-*]\s+/, "");
        items.push({
          type: "listItem",
          content: [
            { type: "paragraph", content: parseInlineMarkdown(itemText, mentions) },
          ],
        });
        i++;
      }
      content.push({ type: "bulletList", content: items });
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(line)) {
      const items: AdfNode[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i])) {
        const itemText = lines[i].replace(/^\d+\.\s+/, "");
        items.push({
          type: "listItem",
          content: [
            { type: "paragraph", content: parseInlineMarkdown(itemText, mentions) },
          ],
        });
        i++;
      }
      content.push({ type: "orderedList", content: items });
      continue;
    }

    // Blockquote
    if (line.startsWith("> ")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].startsWith("> ")) {
        quoteLines.push(lines[i].slice(2));
        i++;
      }
      content.push({
        type: "blockquote",
        content: [
          {
            type: "paragraph",
            content: parseInlineMarkdown(quoteLines.join(" "), mentions),
          },
        ],
      });
      continue;
    }

    // Paragraph (collect consecutive plain lines)
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !lines[i].trim().startsWith("```") &&
      !/^(#{1,6})\s+/.test(lines[i]) &&
      !/^[-*]\s+/.test(lines[i]) &&
      !/^\d+\.\s+/.test(lines[i]) &&
      !lines[i].startsWith("> ")
    ) {
      paraLines.push(lines[i]);
      i++;
    }
    content.push({
      type: "paragraph",
      content: parseInlineMarkdown(paraLines.join(" "), mentions),
    });
  }

  return {
    version: 1,
    type: "doc",
    content:
      content.length > 0
        ? content
        : [{ type: "paragraph", content: [{ type: "text", text: "" }] }],
  };
}
