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

export function isAdfDocument(value: unknown): value is AdfDocument {
  if (!value || typeof value !== "object") return false;
  const node = value as Partial<AdfNode>;
  return node.type === "doc" && Array.isArray(node.content);
}

export function extractAdfMentions(value: unknown): AdfMentionUser[] {
  const mentions: AdfMentionUser[] = [];
  const seen = new Set<string>();

  function walk(node: unknown) {
    if (!node || typeof node !== "object") return;
    const n = node as AdfNode;
    if (n.type === "mention" && typeof n.attrs?.id === "string") {
      const accountId = n.attrs.id;
      if (!seen.has(accountId)) {
        seen.add(accountId);
        const text = typeof n.attrs.text === "string" ? n.attrs.text : "";
        mentions.push({ accountId, displayName: text.replace(/^@/, "") });
      }
    }
    n.content?.forEach(walk);
  }

  walk(value);
  return mentions;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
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
      return (node.content ?? []).map((item) => `- ${renderBlockNode(item)}`).join("\n");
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
      return (node.content ?? []).map((child) => `> ${renderBlockNode(child)}`).join("\n");
    case "codeBlock": {
      const lang = typeof node.attrs?.language === "string" ? node.attrs.language : "";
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

function parseInlineMarkdown(text: string, mentions: AdfMentionUser[] = []): AdfNode[] {
  const nodes: AdfNode[] = [];
  const sortedMentions = [...mentions]
    .filter((m) => m.displayName.trim().length > 0)
    .sort((a, b) => b.displayName.length - a.displayName.length);
  const mentionMap = new Map<string, AdfMentionUser>();
  for (const m of sortedMentions) {
    mentionMap.set(`@${m.displayName}`, m);
  }
  const mentionAlternation = sortedMentions.map((m) => `@${escapeRegExp(m.displayName)}`).join("|");
  const basePattern = "\\*\\*[^*]+\\*\\*|\\*[^*]+\\*|~~[^~]+~~|`[^`]+`|\\[[^\\]]+\\]\\([^)]+\\)";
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
    } else if (token.startsWith("~~") && token.endsWith("~~")) {
      nodes.push({
        type: "text",
        text: token.slice(2, -2),
        marks: [{ type: "strike" }],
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

export function markdownToAdf(markdown: string, mentions: AdfMentionUser[] = []): AdfDocument {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const content: AdfNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (line.trim() === "") {
      i++;
      continue;
    }

    // Horizontal rule
    if (/^-{3,}$/.test(line.trim())) {
      content.push({ type: "rule" });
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
          content: [{ type: "paragraph", content: parseInlineMarkdown(itemText, mentions) }],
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
          content: [{ type: "paragraph", content: parseInlineMarkdown(itemText, mentions) }],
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

    // Paragraph (collect consecutive plain lines, preserving line breaks as hardBreak)
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !/^-{3,}$/.test(lines[i].trim()) &&
      !lines[i].trim().startsWith("```") &&
      !/^(#{1,6})\s+/.test(lines[i]) &&
      !/^[-*]\s+/.test(lines[i]) &&
      !/^\d+\.\s+/.test(lines[i]) &&
      !lines[i].startsWith("> ")
    ) {
      paraLines.push(lines[i]);
      i++;
    }
    const paraContent: AdfNode[] = [];
    paraLines.forEach((pLine, idx) => {
      if (idx > 0) {
        paraContent.push({ type: "hardBreak" });
      }
      const parsed = parseInlineMarkdown(pLine, mentions);
      for (const n of parsed) {
        if (n.type !== "text" || n.text !== "" || paraLines.length === 1) {
          paraContent.push(n);
        }
      }
    });
    content.push({
      type: "paragraph",
      content: paraContent.length > 0 ? paraContent : [{ type: "text", text: "" }],
    });
  }

  return {
    version: 1,
    type: "doc",
    content:
      content.length > 0 ? content : [{ type: "paragraph", content: [{ type: "text", text: "" }] }],
  };
}

function renderInlineMarksHtml(text: string, marks?: AdfMark[]): string {
  let out = escapeHtml(text);
  if (!marks || marks.length === 0) return out;
  for (const mark of marks) {
    if (mark.type === "code") {
      out = `<code>${out}</code>`;
    } else if (mark.type === "strong") {
      out = `<strong>${out}</strong>`;
    } else if (mark.type === "em") {
      out = `<em>${out}</em>`;
    } else if (mark.type === "strike") {
      out = `<s>${out}</s>`;
    } else if (mark.type === "link" && typeof mark.attrs?.href === "string") {
      out = `<a href="${escapeHtml(mark.attrs.href)}">${out}</a>`;
    }
  }
  return out;
}

function renderInlineNodesHtml(nodes?: AdfNode[]): string {
  if (!nodes) return "";
  return nodes
    .map((node) => {
      if (node.type === "text") {
        return renderInlineMarksHtml(node.text ?? "", node.marks);
      }
      if (node.type === "hardBreak") {
        return "<br>";
      }
      if (node.type === "mention") {
        const id = typeof node.attrs?.id === "string" ? node.attrs.id : "";
        const text = typeof node.attrs?.text === "string" ? node.attrs.text : "@user";
        return `<span data-mention-id="${escapeHtml(id)}" data-mention-text="${escapeHtml(text)}">${escapeHtml(text)}</span>`;
      }
      return renderInlineNodesHtml(node.content);
    })
    .join("");
}

function renderBlockNodeHtml(node: AdfNode): string {
  switch (node.type) {
    case "paragraph": {
      const inner = renderInlineNodesHtml(node.content);
      return `<p>${inner || "<br>"}</p>`;
    }
    case "heading": {
      const level = Math.min(Math.max(Number(node.attrs?.level ?? 1), 1), 6);
      const inner = renderInlineNodesHtml(node.content);
      return `<h${level}>${inner || "<br>"}</h${level}>`;
    }
    case "bulletList":
      return `<ul>${(node.content ?? []).map(renderBlockNodeHtml).join("")}</ul>`;
    case "orderedList":
      return `<ol>${(node.content ?? []).map(renderBlockNodeHtml).join("")}</ol>`;
    case "listItem": {
      const children = node.content ?? [];
      if (children.length === 1 && children[0].type === "paragraph") {
        return `<li>${renderInlineNodesHtml(children[0].content)}</li>`;
      }
      return `<li>${children.map(renderBlockNodeHtml).join("")}</li>`;
    }
    case "blockquote":
      return `<blockquote>${(node.content ?? []).map(renderBlockNodeHtml).join("")}</blockquote>`;
    case "codeBlock": {
      const code = (node.content ?? []).map((c) => c.text ?? "").join("");
      return `<pre><code>${escapeHtml(code)}</code></pre>`;
    }
    case "rule":
      return "<hr>";
    default:
      if (node.text) return `<p>${escapeHtml(node.text)}</p>`;
      if (node.content) {
        return node.content.map(renderBlockNodeHtml).join("");
      }
      return "";
  }
}

function wikiInlineToHtml(line: string): string {
  const cleaned = line.replace(/\{color(?::[^}]*)?\}/g, "");
  const tokenRegex =
    /\[~(?<mention>[^\]]+)\]|\[(?<jLabel>[^\]|]+)\|(?<jUrl>https?:\/\/[^\]\s]+)\]|\[(?<mdLabel>[^\]]+)\]\((?<mdUrl>https?:\/\/[^)]+)\)|\[(?<jBracketUrl>https?:\/\/[^\]\s|]+)\]|\{\{(?<wikiCode>[^}]+)\}\}|`(?<mdCode>[^`]+)`|(?<bareUrl>https?:\/\/[^\s<>()\]]+)|\*\*(?<boldDouble>[^*\n]+)\*\*|\*(?<boldSingle>[^*\n]+)\*|~~(?<strikeMd>[^~\n]+)~~|_(?<italic>[^_\n]+)_/g;

  let out = "";
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = tokenRegex.exec(cleaned)) !== null) {
    if (match.index > lastIndex) {
      out += escapeHtml(cleaned.slice(lastIndex, match.index));
    }
    const g = match.groups ?? {};
    if (g.mention !== undefined) {
      out += `<span data-mention-id="${escapeHtml(g.mention)}" data-mention-text="@${escapeHtml(g.mention)}">@${escapeHtml(g.mention)}</span>`;
    } else if (g.jLabel !== undefined && g.jUrl !== undefined) {
      out += /^https?:\/\//i.test(g.jUrl)
        ? `<a href="${escapeHtml(g.jUrl)}">${escapeHtml(g.jLabel)}</a>`
        : escapeHtml(g.jLabel);
    } else if (g.mdLabel !== undefined && g.mdUrl !== undefined) {
      out += `<a href="${escapeHtml(g.mdUrl)}">${escapeHtml(g.mdLabel)}</a>`;
    } else if (g.jBracketUrl !== undefined) {
      out += `<a href="${escapeHtml(g.jBracketUrl)}">${escapeHtml(g.jBracketUrl)}</a>`;
    } else if (g.wikiCode !== undefined || g.mdCode !== undefined) {
      out += `<code>${escapeHtml(g.wikiCode ?? g.mdCode ?? "")}</code>`;
    } else if (g.bareUrl !== undefined) {
      const trimmedUrl = g.bareUrl.replace(/[.,;:!?]+$/, "");
      const trailing = g.bareUrl.slice(trimmedUrl.length);
      out += `<a href="${escapeHtml(trimmedUrl)}">${escapeHtml(trimmedUrl)}</a>${escapeHtml(trailing)}`;
    } else if (g.boldDouble !== undefined || g.boldSingle !== undefined) {
      out += `<strong>${wikiInlineToHtml(g.boldDouble ?? g.boldSingle ?? "")}</strong>`;
    } else if (g.strikeMd !== undefined) {
      out += `<s>${wikiInlineToHtml(g.strikeMd)}</s>`;
    } else if (g.italic !== undefined) {
      out += `<em>${wikiInlineToHtml(g.italic)}</em>`;
    }
    lastIndex = tokenRegex.lastIndex;
  }
  if (lastIndex < cleaned.length) {
    out += escapeHtml(cleaned.slice(lastIndex));
  }
  return out;
}

function wikiToHtml(text: string): string {
  if (!text.trim()) return "";
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const raw = lines[i];
    const line = raw.trimStart();

    if (!line.trim()) {
      i++;
      continue;
    }

    if (/^-{3,}$/.test(line.trim())) {
      out.push("<hr>");
      i++;
      continue;
    }

    if (line.startsWith("```") || line.startsWith("{code") || line.trim() === "{noformat}") {
      const isBrace = line.startsWith("{");
      const endTag = line.startsWith("{noformat}") ? "{noformat}" : isBrace ? "{code}" : "```";
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith(endTag)) {
        codeLines.push(lines[i]);
        i++;
      }
      i++;
      out.push(`<pre><code>${escapeHtml(codeLines.join("\n"))}</code></pre>`);
      continue;
    }

    if (line.trim() === "{quote}") {
      const quoteLines: string[] = [];
      i++;
      while (i < lines.length && lines[i].trim() !== "{quote}") {
        quoteLines.push(lines[i]);
        i++;
      }
      i++;
      out.push(`<blockquote>${wikiToHtml(quoteLines.join("\n"))}</blockquote>`);
      continue;
    }

    if (line.startsWith("bq. ")) {
      out.push(`<blockquote><p>${wikiInlineToHtml(line.slice(4))}</p></blockquote>`);
      i++;
      continue;
    }

    const jiraHeading = /^h([1-6])\.\s+(.+)$/.exec(line);
    const mdHeading = /^(#{1,6})\s+(.+)$/.exec(line);
    if (jiraHeading || mdHeading) {
      const level = jiraHeading ? Number(jiraHeading[1]) : mdHeading![1].length;
      const content = jiraHeading ? jiraHeading[2] : mdHeading![2];
      out.push(`<h${level}>${wikiInlineToHtml(content)}</h${level}>`);
      i++;
      continue;
    }

    const bulletMatch = /^(\*{1,3}|-)[\s\u00A0]+(.+)$/.exec(line);
    if (bulletMatch) {
      const items: string[] = [];
      while (i < lines.length) {
        const m = /^(\*{1,3}|-)[\s\u00A0]+(.+)$/.exec(lines[i].trimStart());
        if (!m) break;
        items.push(`<li>${wikiInlineToHtml(m[2])}</li>`);
        i++;
      }
      out.push(`<ul>${items.join("")}</ul>`);
      continue;
    }

    const numMatch = /^(?:#+|\d+\.)[\s\u00A0]+(.+)$/.exec(line);
    if (numMatch) {
      const items: string[] = [];
      while (i < lines.length) {
        const m = /^(?:#+|\d+\.)[\s\u00A0]+(.+)$/.exec(lines[i].trimStart());
        if (!m) break;
        items.push(`<li>${wikiInlineToHtml(m[1])}</li>`);
        i++;
      }
      out.push(`<ol>${items.join("")}</ol>`);
      continue;
    }

    if (line.startsWith("> ")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trimStart().startsWith("> ")) {
        quoteLines.push(lines[i].trimStart().slice(2));
        i++;
      }
      out.push(`<blockquote><p>${quoteLines.map(wikiInlineToHtml).join("<br>")}</p></blockquote>`);
      continue;
    }

    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !/^-{3,}$/.test(lines[i].trim()) &&
      !lines[i].trimStart().startsWith("```") &&
      !lines[i].trimStart().startsWith("{code") &&
      !lines[i].trimStart().startsWith("{quote}") &&
      !lines[i].trimStart().startsWith("bq. ") &&
      !/^(?:h[1-6]\.|#{1,6})\s+/.test(lines[i].trimStart()) &&
      !/^(\*{1,3}|-)[\s\u00A0]+/.test(lines[i].trimStart()) &&
      !/^(?:#+|\d+\.)[\s\u00A0]+/.test(lines[i].trimStart()) &&
      !lines[i].trimStart().startsWith("> ")
    ) {
      paraLines.push(wikiInlineToHtml(lines[i]));
      i++;
    }
    out.push(`<p>${paraLines.join("<br>")}</p>`);
  }

  return out.join("");
}

export function adfToHtml(adf: unknown): string {
  if (!adf) return "";
  if (typeof adf === "string") {
    return wikiToHtml(adf);
  }
  if (!isAdfDocument(adf)) return "";
  return adf.content.map(renderBlockNodeHtml).join("");
}

function linkifyTextNode(text: string, activeMarks: AdfMark[]): AdfNode[] {
  const hasLinkOrCode = activeMarks.some((m) => m.type === "link" || m.type === "code");
  if (hasLinkOrCode) {
    return [
      {
        type: "text",
        text,
        ...(activeMarks.length > 0 ? { marks: [...activeMarks] } : {}),
      },
    ];
  }

  const urlRegex = /https?:\/\/[^\s<>()\]]+/g;
  const nodes: AdfNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = urlRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push({
        type: "text",
        text: text.slice(lastIndex, match.index),
        ...(activeMarks.length > 0 ? { marks: [...activeMarks] } : {}),
      });
    }
    const rawUrl = match[0];
    const cleanUrl = rawUrl.replace(/[.,;:!?]+$/, "");
    const trailing = rawUrl.slice(cleanUrl.length);
    nodes.push({
      type: "text",
      text: cleanUrl,
      marks: [...activeMarks, { type: "link", attrs: { href: cleanUrl } }],
    });
    if (trailing) {
      nodes.push({
        type: "text",
        text: trailing,
        ...(activeMarks.length > 0 ? { marks: [...activeMarks] } : {}),
      });
    }
    lastIndex = urlRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push({
      type: "text",
      text: text.slice(lastIndex),
      ...(activeMarks.length > 0 ? { marks: [...activeMarks] } : {}),
    });
  }

  return nodes;
}

function collectInlineNodesFromDom(node: Node, activeMarks: AdfMark[] = []): AdfNode[] {
  if (node.nodeType === 3 /* TEXT_NODE */) {
    const text = node.textContent ?? "";
    if (!text) return [];
    return linkifyTextNode(text, activeMarks);
  }

  if (node.nodeType !== 1 /* ELEMENT_NODE */) return [];
  const el = node as Element;
  const tag = el.tagName.toUpperCase();

  if (tag === "BR") {
    return [{ type: "hardBreak" }];
  }

  if (tag === "SPAN" && el.hasAttribute("data-mention-id")) {
    return [
      {
        type: "mention",
        attrs: {
          id: el.getAttribute("data-mention-id") ?? "",
          text: el.getAttribute("data-mention-text") ?? el.textContent ?? "@user",
        },
      },
    ];
  }

  let nextMarks = activeMarks;
  if (tag === "STRONG" || tag === "B") {
    nextMarks = [...activeMarks, { type: "strong" }];
  } else if (tag === "EM" || tag === "I") {
    nextMarks = [...activeMarks, { type: "em" }];
  } else if (tag === "S" || tag === "DEL" || tag === "STRIKE") {
    nextMarks = [...activeMarks, { type: "strike" }];
  } else if (tag === "CODE") {
    nextMarks = [...activeMarks, { type: "code" }];
  } else if (tag === "A") {
    const href = el.getAttribute("href");
    if (href) {
      nextMarks = [...activeMarks, { type: "link", attrs: { href } }];
    }
  }

  const out: AdfNode[] = [];
  for (const child of Array.from(el.childNodes)) {
    out.push(...collectInlineNodesFromDom(child, nextMarks));
  }
  return out;
}

const BLOCK_TAGS = new Set([
  "P",
  "DIV",
  "H1",
  "H2",
  "H3",
  "H4",
  "H5",
  "H6",
  "UL",
  "OL",
  "BLOCKQUOTE",
  "PRE",
  "HR",
]);

function normalizeParagraphInline(nodes: AdfNode[]): AdfNode[] {
  // Trim trailing <br> that contentEditable browsers often insert inside empty/new blocks
  const copy = [...nodes];
  while (copy.length > 0 && copy[copy.length - 1].type === "hardBreak") {
    copy.pop();
  }
  return copy;
}

function collectBlockNodesFromDom(container: Node): AdfNode[] {
  const blocks: AdfNode[] = [];
  let pendingInline: AdfNode[] = [];

  function flushPendingInline() {
    const cleaned = normalizeParagraphInline(pendingInline);
    if (cleaned.length > 0) {
      blocks.push({ type: "paragraph", content: cleaned });
    }
    pendingInline = [];
  }

  for (const child of Array.from(container.childNodes)) {
    if (child.nodeType === 3 /* TEXT_NODE */) {
      const text = child.textContent ?? "";
      if (text) {
        pendingInline.push({ type: "text", text });
      }
      continue;
    }

    if (child.nodeType !== 1 /* ELEMENT_NODE */) continue;
    const el = child as Element;
    const tag = el.tagName.toUpperCase();

    if (!BLOCK_TAGS.has(tag)) {
      pendingInline.push(...collectInlineNodesFromDom(el));
      continue;
    }

    flushPendingInline();

    if (tag === "HR") {
      blocks.push({ type: "rule" });
    } else if (/^H[1-6]$/.test(tag)) {
      const level = Number(tag.slice(1));
      const inline = normalizeParagraphInline(collectInlineNodesFromDom(el));
      blocks.push({
        type: "heading",
        attrs: { level },
        content: inline.length > 0 ? inline : [{ type: "text", text: "" }],
      });
    } else if (tag === "UL" || tag === "OL") {
      const items: AdfNode[] = [];
      for (const li of Array.from(el.children)) {
        if (li.tagName.toUpperCase() !== "LI") continue;
        const hasNestedBlock = Array.from(li.children).some((c) =>
          BLOCK_TAGS.has(c.tagName.toUpperCase()),
        );
        if (hasNestedBlock) {
          const innerBlocks = collectBlockNodesFromDom(li);
          items.push({
            type: "listItem",
            content: innerBlocks.length > 0 ? innerBlocks : [{ type: "paragraph", content: [] }],
          });
        } else {
          const inline = normalizeParagraphInline(collectInlineNodesFromDom(li));
          items.push({
            type: "listItem",
            content: [{ type: "paragraph", content: inline }],
          });
        }
      }
      if (items.length > 0) {
        blocks.push({
          type: tag === "UL" ? "bulletList" : "orderedList",
          content: items,
        });
      }
    } else if (tag === "BLOCKQUOTE") {
      const innerBlocks = collectBlockNodesFromDom(el);
      blocks.push({
        type: "blockquote",
        content: innerBlocks.length > 0 ? innerBlocks : [{ type: "paragraph", content: [] }],
      });
    } else if (tag === "PRE") {
      const codeText = (el.textContent ?? "").replace(/\n$/, "");
      blocks.push({
        type: "codeBlock",
        content: [{ type: "text", text: codeText }],
      });
    } else if (tag === "P" || tag === "DIV") {
      const hasBlockChild = Array.from(el.children).some((c) =>
        BLOCK_TAGS.has(c.tagName.toUpperCase()),
      );
      if (hasBlockChild) {
        blocks.push(...collectBlockNodesFromDom(el));
      } else {
        const inline = normalizeParagraphInline(collectInlineNodesFromDom(el));
        blocks.push({
          type: "paragraph",
          content: inline,
        });
      }
    }
  }

  flushPendingInline();
  // Trim trailing empty paragraphs that browsers leave at the end of contentEditable
  while (
    blocks.length > 1 &&
    blocks[blocks.length - 1].type === "paragraph" &&
    (blocks[blocks.length - 1].content?.length ?? 0) === 0
  ) {
    blocks.pop();
  }
  return blocks;
}

export function htmlToAdf(html: string): AdfDocument {
  if (!html.trim()) {
    return {
      version: 1,
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "" }] }],
    };
  }
  const parser = new DOMParser();
  const parsed = parser.parseFromString(html, "text/html");
  const blocks = collectBlockNodesFromDom(parsed.body);
  return {
    version: 1,
    type: "doc",
    content:
      blocks.length > 0 ? blocks : [{ type: "paragraph", content: [{ type: "text", text: "" }] }],
  };
}
