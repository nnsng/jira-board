import { IconPaperclip, IconPhoto } from "@tabler/icons-react";
import { Fragment, type ReactNode } from "react";

import { isAdfDocument, type AdfNode } from "../lib/adf";
import { openExternalUrl } from "../lib/tauri";
import type { JiraAttachment } from "../types/jira";

interface RichTextViewProps {
  text?: string;
  adf?: unknown;
  attachments?: JiraAttachment[];
  onOpenAttachment?: (attachment: JiraAttachment) => void;
}

interface InlineImageButtonProps {
  attachment: JiraAttachment;
  label: string;
  onOpenAttachment?: (attachment: JiraAttachment) => void;
}

const PANEL_CLASSES: Record<string, string> = {
  info: "border-blue-200 bg-blue-50 dark:border-blue-900 dark:bg-blue-950/40",
  note: "border-purple-200 bg-purple-50 dark:border-purple-900 dark:bg-purple-950/40",
  warning: "border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/40",
  error: "border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/40",
  success: "border-green-200 bg-green-50 dark:border-green-900 dark:bg-green-950/40",
};

function InlineImageButton({ attachment, label, onOpenAttachment }: InlineImageButtonProps) {
  const Icon = attachment.mimeType.startsWith("image/") ? IconPhoto : IconPaperclip;
  return (
    <button
      type="button"
      onClick={() => onOpenAttachment?.(attachment)}
      className="mx-0.5 inline-flex items-center gap-1 rounded bg-blue-50 px-1.5 py-0.5 text-xs font-medium text-blue-700 hover:underline dark:bg-blue-950/60 dark:text-blue-300"
    >
      <Icon size={12} stroke={1.65} className="h-3 w-3 shrink-0" />
      {label}
    </button>
  );
}

interface ExternalLinkProps {
  href: string;
  children: ReactNode;
}

function ExternalLink({ href, children }: ExternalLinkProps) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      onClick={(e) => {
        e.preventDefault();
        void openExternalUrl(href);
      }}
      className="break-all text-brand-600 hover:underline dark:text-brand-400"
    >
      {children}
    </a>
  );
}

function renderInlineTokens(
  line: string,
  attachments: JiraAttachment[],
  onOpenAttachment?: (attachment: JiraAttachment) => void,
): ReactNode[] {
  const cleanedLine = line.replace(/\{color(?::[^}]*)?\}/g, "");
  // Match: !file.png|opts!, ![alt](url), [^file.ext], [~user], [label|url], [label](url), [url], {{code}}, `code`, bare url, **bold**, *bold*, ~~strike~~, _italic_
  const tokenRegex =
    /!(?<wikiImg>[^!\n]+?)!|!\[(?<mdImgAlt>[^\]]*)\]\((?<mdImgUrl>[^)]+)\)|\[\^(?<attachmentRef>[^\]]+)\]|\[~(?<mention>[^\]]+)\]|\[(?<jLabel>[^\]|]+)\|(?<jUrl>[^\]]+)\]|\[(?<mdLabel>[^\]]+)\]\((?<mdUrl>https?:\/\/[^)]+)\)|\[(?<jBracketUrl>https?:\/\/[^\]\s|]+)\]|\{\{(?<wikiCode>[^}]+)\}\}|`(?<mdCode>[^`]+)`|(?<bareUrl>https?:\/\/[^\s<>()\]]+)|\*\*(?<boldDouble>[^*\n]+)\*\*|\*(?<boldSingle>[^*\n]+)\*|~~(?<strike>[^~\n]+)~~|_(?<italic>[^_\n]+)_/g;

  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = tokenRegex.exec(cleanedLine)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(cleanedLine.slice(lastIndex, match.index));
    }

    const g = match.groups ?? {};

    if (g.wikiImg !== undefined) {
      // Jira wiki image: !filename.png! or !filename.png|width=...!
      const rawRef = g.wikiImg.split("|")[0].trim();
      const matchedAtt =
        attachments.find((a) => a.filename === rawRef) ??
        ({
          id: rawRef,
          filename: rawRef,
          mimeType: "image/png",
          size: 0,
          content: rawRef,
        } satisfies JiraAttachment);

      nodes.push(
        <InlineImageButton
          key={`img-${keyIdx++}`}
          attachment={matchedAtt}
          label={matchedAtt.filename}
          onOpenAttachment={onOpenAttachment}
        />,
      );
    } else if (g.mdImgAlt !== undefined && g.mdImgUrl !== undefined) {
      // Markdown image: ![alt](url)
      const alt = g.mdImgAlt || "image";
      const url = g.mdImgUrl;
      const matchedAtt =
        attachments.find((a) => a.filename === alt || a.content === url) ??
        ({
          id: url,
          filename: alt,
          mimeType: "image/png",
          size: 0,
          content: url,
        } satisfies JiraAttachment);

      nodes.push(
        <InlineImageButton
          key={`mdimg-${keyIdx++}`}
          attachment={matchedAtt}
          label={alt}
          onOpenAttachment={onOpenAttachment}
        />,
      );
    } else if (g.attachmentRef !== undefined) {
      // Jira wiki attachment link (any file type, not just images): [^file.ext]
      const rawRef = g.attachmentRef.trim();
      const matchedAtt = attachments.find((a) => a.filename === rawRef);
      if (matchedAtt) {
        nodes.push(
          <InlineImageButton
            key={`attref-${keyIdx++}`}
            attachment={matchedAtt}
            label={matchedAtt.filename}
            onOpenAttachment={onOpenAttachment}
          />,
        );
      } else {
        // No matching attachment on this issue: keep the original text as-is.
        nodes.push(`[^${g.attachmentRef}]`);
      }
    } else if (g.mention !== undefined) {
      // Jira mention: [~username]
      nodes.push(
        <span
          key={`mention-${keyIdx++}`}
          className="inline-block rounded bg-slate-200/80 px-1.5 py-0.5 text-xs font-medium text-blue-700 dark:bg-slate-800 dark:text-blue-300"
        >
          @{g.mention}
        </span>,
      );
    } else if (g.jLabel !== undefined && g.jUrl !== undefined) {
      // Jira link: [label|url]
      nodes.push(
        <ExternalLink key={`jlink-${keyIdx++}`} href={g.jUrl}>
          {g.jLabel}
        </ExternalLink>,
      );
    } else if (g.mdLabel !== undefined && g.mdUrl !== undefined) {
      // Markdown link: [label](url)
      nodes.push(
        <ExternalLink key={`mlink-${keyIdx++}`} href={g.mdUrl}>
          {g.mdLabel}
        </ExternalLink>,
      );
    } else if (g.jBracketUrl !== undefined) {
      // Jira bracket link: [https://...]
      nodes.push(
        <ExternalLink key={`burl-${keyIdx++}`} href={g.jBracketUrl}>
          {g.jBracketUrl}
        </ExternalLink>,
      );
    } else if (g.wikiCode !== undefined || g.mdCode !== undefined) {
      // Inline code: {{code}} or `code`
      nodes.push(
        <code
          key={`code-${keyIdx++}`}
          className="rounded bg-slate-200/70 px-1 py-0.5 font-mono text-xs dark:bg-slate-800"
        >
          {g.wikiCode ?? g.mdCode}
        </code>,
      );
    } else if (g.bareUrl !== undefined) {
      // Bare URL: https://...
      const trimmedUrl = g.bareUrl.replace(/[.,;:!?]+$/, "");
      const trailing = g.bareUrl.slice(trimmedUrl.length);
      nodes.push(
        <ExternalLink key={`url-${keyIdx++}`} href={trimmedUrl}>
          {trimmedUrl}
        </ExternalLink>,
      );
      if (trailing) nodes.push(trailing);
    } else if (g.boldDouble !== undefined || g.boldSingle !== undefined) {
      // Bold: **bold** or *bold* (recursively parse mentions/links inside bold)
      const inner = g.boldDouble ?? g.boldSingle ?? "";
      nodes.push(
        <strong key={`b-${keyIdx++}`} className="font-semibold">
          {renderInlineTokens(inner, attachments, onOpenAttachment)}
        </strong>,
      );
    } else if (g.strike !== undefined) {
      // Strikethrough: ~~strike~~
      nodes.push(
        <del key={`s-${keyIdx++}`} className="line-through">
          {renderInlineTokens(g.strike, attachments, onOpenAttachment)}
        </del>,
      );
    } else if (g.italic !== undefined) {
      // Italic: _italic_
      nodes.push(
        <em key={`i-${keyIdx++}`} className="italic">
          {renderInlineTokens(g.italic, attachments, onOpenAttachment)}
        </em>,
      );
    }

    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < cleanedLine.length) {
    nodes.push(cleanedLine.slice(lastIndex));
  }

  return nodes;
}

function renderAdfLinks(text: string): ReactNode {
  const linkRegex =
    /\[(?<jLabel>[^\]|]+)\|(?<jUrl>https?:\/\/[^\]\s]+)\]|\[(?<mdLabel>[^\]]+)\]\((?<mdUrl>https?:\/\/[^)]+)\)|\[(?<jBracketUrl>https?:\/\/[^\]\s|]+)\]|(?<bareUrl>https?:\/\/[^\s<>()\]]+)/g;
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = linkRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const g = match.groups ?? {};
    if (g.jLabel !== undefined && g.jUrl !== undefined) {
      nodes.push(
        <ExternalLink key={`jl-${keyIdx++}`} href={g.jUrl}>
          {g.jLabel}
        </ExternalLink>,
      );
    } else if (g.mdLabel !== undefined && g.mdUrl !== undefined) {
      nodes.push(
        <ExternalLink key={`ml-${keyIdx++}`} href={g.mdUrl}>
          {g.mdLabel}
        </ExternalLink>,
      );
    } else if (g.jBracketUrl !== undefined) {
      nodes.push(
        <ExternalLink key={`bl-${keyIdx++}`} href={g.jBracketUrl}>
          {g.jBracketUrl}
        </ExternalLink>,
      );
    } else if (g.bareUrl !== undefined) {
      const trimmedUrl = g.bareUrl.replace(/[.,;:!?]+$/, "");
      const trailing = g.bareUrl.slice(trimmedUrl.length);
      nodes.push(
        <ExternalLink key={`ul-${keyIdx++}`} href={trimmedUrl}>
          {trimmedUrl}
        </ExternalLink>,
      );
      if (trailing) nodes.push(trailing);
    }
    lastIndex = linkRegex.lastIndex;
  }

  if (lastIndex === 0) return text;
  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

function renderAdfInlineNodes(nodes?: AdfNode[]): ReactNode[] {
  if (!nodes) return [];
  return nodes.map((node, idx) => {
    if (node.type === "hardBreak") {
      return <br key={`br-${idx}`} />;
    }
    if (node.type === "mention") {
      const label = typeof node.attrs?.text === "string" ? node.attrs.text : "@user";
      return (
        <span
          key={`m-${idx}`}
          className="py-0.2 inline-block rounded bg-slate-200/80 px-1.5 text-xs font-medium text-blue-700 dark:bg-slate-800 dark:text-blue-300"
        >
          {label}
        </span>
      );
    }
    if (node.type === "inlineCard" && typeof node.attrs?.url === "string") {
      return (
        <ExternalLink key={`card-${idx}`} href={node.attrs.url}>
          {node.attrs.url}
        </ExternalLink>
      );
    }
    if (node.type === "emoji" && typeof node.attrs?.text === "string") {
      return <Fragment key={`e-${idx}`}>{node.attrs.text}</Fragment>;
    }
    if (node.type === "text") {
      const marks = node.marks ?? [];
      const hasLinkOrCode = marks.some((m) => m.type === "link" || m.type === "code");
      let content: ReactNode = hasLinkOrCode ? (node.text ?? "") : renderAdfLinks(node.text ?? "");
      for (const mark of marks) {
        if (mark.type === "code") {
          content = (
            <code className="rounded bg-slate-200/70 px-1 py-0.5 font-mono text-xs dark:bg-slate-800">
              {content}
            </code>
          );
        } else if (mark.type === "strong") {
          content = <strong className="font-semibold">{content}</strong>;
        } else if (mark.type === "em") {
          content = <em className="italic">{content}</em>;
        } else if (mark.type === "strike") {
          content = <del className="line-through">{content}</del>;
        } else if (mark.type === "link" && typeof mark.attrs?.href === "string") {
          content = <ExternalLink href={mark.attrs.href}>{content}</ExternalLink>;
        }
      }
      return <Fragment key={`t-${idx}`}>{content}</Fragment>;
    }
    if (node.content) {
      return <Fragment key={`n-${idx}`}>{renderAdfInlineNodes(node.content)}</Fragment>;
    }
    return null;
  });
}

function renderAdfBlockNode(
  node: AdfNode,
  key: number,
  attachments: JiraAttachment[],
  onOpenAttachment?: (attachment: JiraAttachment) => void,
): ReactNode {
  switch (node.type) {
    case "paragraph": {
      const children = renderAdfInlineNodes(node.content);
      return (
        <p key={`p-${key}`} className="text-sm leading-relaxed text-slate-700 dark:text-slate-200">
          {children.length > 0 ? children : <br />}
        </p>
      );
    }
    case "heading": {
      const level = Math.min(Math.max(Number(node.attrs?.level ?? 1), 1), 6);
      const sizeClass =
        level === 1
          ? "text-base font-semibold"
          : level === 2
            ? "text-sm font-semibold"
            : "text-xs font-semibold uppercase tracking-wide";
      return (
        <div key={`h-${key}`} className={`${sizeClass} pt-1`}>
          {renderAdfInlineNodes(node.content)}
        </div>
      );
    }
    case "bulletList":
      return (
        <ul key={`ul-${key}`} className="list-disc space-y-1 pl-5">
          {(node.content ?? []).map((item, idx) =>
            renderAdfBlockNode(item, idx, attachments, onOpenAttachment),
          )}
        </ul>
      );
    case "orderedList":
      return (
        <ol
          key={`ol-${key}`}
          className="list-decimal space-y-1 pl-5 text-sm leading-relaxed text-slate-700 dark:text-slate-200"
        >
          {(node.content ?? []).map((item, idx) =>
            renderAdfBlockNode(item, idx, attachments, onOpenAttachment),
          )}
        </ol>
      );
    case "listItem":
      return (
        <li
          key={`li-${key}`}
          className="text-sm leading-relaxed text-slate-700 dark:text-slate-200"
        >
          {(node.content ?? []).map((child, idx) =>
            child.type === "paragraph" ? (
              <Fragment key={`lip-${idx}`}>{renderAdfInlineNodes(child.content)}</Fragment>
            ) : (
              renderAdfBlockNode(child, idx, attachments, onOpenAttachment)
            ),
          )}
        </li>
      );
    case "blockquote":
      return (
        <blockquote
          key={`q-${key}`}
          className="space-y-1 border-l-2 border-slate-300 pl-3 text-sm leading-relaxed text-slate-600 italic dark:border-slate-700 dark:text-slate-400"
        >
          {(node.content ?? []).map((child, idx) =>
            renderAdfBlockNode(child, idx, attachments, onOpenAttachment),
          )}
        </blockquote>
      );
    case "codeBlock": {
      const code = (node.content ?? []).map((c) => c.text ?? "").join("");
      return (
        <pre
          key={`pre-${key}`}
          className="overflow-x-auto rounded-md bg-slate-900 p-2.5 font-mono text-xs text-slate-100"
        >
          <code>{code}</code>
        </pre>
      );
    }
    case "rule":
      return <hr key={`hr-${key}`} className="my-2 border-slate-200 dark:border-slate-800" />;
    case "panel": {
      const panelType = typeof node.attrs?.panelType === "string" ? node.attrs.panelType : "info";
      return (
        <div
          key={`panel-${key}`}
          className={`space-y-1 rounded-md border p-2.5 ${PANEL_CLASSES[panelType] ?? PANEL_CLASSES.info}`}
        >
          {(node.content ?? []).map((child, idx) =>
            renderAdfBlockNode(child, idx, attachments, onOpenAttachment),
          )}
        </div>
      );
    }
    case "table":
      return (
        <table
          key={`table-${key}`}
          className="my-1 w-full border-collapse text-sm text-slate-700 dark:text-slate-200"
        >
          <tbody>
            {(node.content ?? []).map((row, idx) =>
              renderAdfBlockNode(row, idx, attachments, onOpenAttachment),
            )}
          </tbody>
        </table>
      );
    case "tableRow":
      return (
        <tr key={`tr-${key}`}>
          {(node.content ?? []).map((cell, idx) =>
            renderAdfBlockNode(cell, idx, attachments, onOpenAttachment),
          )}
        </tr>
      );
    case "tableHeader":
    case "tableCell": {
      const Tag = node.type === "tableHeader" ? "th" : "td";
      return (
        <Tag
          key={`td-${key}`}
          className={`border border-slate-200 p-1.5 align-top dark:border-slate-700 ${
            node.type === "tableHeader" ? "bg-slate-50 font-semibold dark:bg-slate-900" : ""
          }`}
        >
          {(node.content ?? []).map((child, idx) =>
            renderAdfBlockNode(child, idx, attachments, onOpenAttachment),
          )}
        </Tag>
      );
    }
    case "mediaSingle":
    case "mediaGroup":
      return (
        <Fragment key={`media-wrap-${key}`}>
          {(node.content ?? []).map((child, idx) =>
            renderAdfBlockNode(child, idx, attachments, onOpenAttachment),
          )}
        </Fragment>
      );
    case "media": {
      // Inline images pasted/dragged directly into Jira's editor reference an
      // attachment by id instead of embedding a URL; render the same
      // click-to-preview control used for wiki/markdown image references.
      const mediaId = typeof node.attrs?.id === "string" ? node.attrs.id : undefined;
      const matchedAtt = mediaId ? attachments.find((a) => a.id === mediaId) : undefined;
      if (!matchedAtt) return null;
      return (
        <InlineImageButton
          key={`media-${key}`}
          attachment={matchedAtt}
          label={matchedAtt.filename}
          onOpenAttachment={onOpenAttachment}
        />
      );
    }
    default:
      if (node.content) {
        return (
          <Fragment key={`blk-${key}`}>
            {node.content.map((c, idx) =>
              renderAdfBlockNode(c, idx, attachments, onOpenAttachment),
            )}
          </Fragment>
        );
      }
      return null;
  }
}

export function RichTextView({
  text = "",
  adf,
  attachments = [],
  onOpenAttachment,
}: RichTextViewProps) {
  if (isAdfDocument(adf)) {
    return (
      <div className="space-y-2">
        {adf.content.map((node, idx) =>
          renderAdfBlockNode(node, idx, attachments, onOpenAttachment),
        )}
      </div>
    );
  }

  if (!text.trim()) return null;

  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let i = 0;
  let blockKey = 0;

  while (i < lines.length) {
    const rawLine = lines[i];
    const line = rawLine.trimStart();

    if (!line.trim() || line.trim() === "\\\\") {
      let blankCount = 0;
      while (i < lines.length && (!lines[i].trim() || lines[i].trim() === "\\\\")) {
        if (lines[i].trim() === "\\\\") {
          blankCount += 2;
        } else {
          blankCount += 1;
        }
        i++;
      }
      // First blank line is normal paragraph separation; extra blank lines render as spacers
      const extraBlanks = Math.max(0, blankCount - 1);
      for (let b = 0; b < extraBlanks; b++) {
        blocks.push(
          <p
            key={`sp-${blockKey++}`}
            className="text-sm leading-relaxed text-slate-700 dark:text-slate-200"
          >
            <br />
          </p>,
        );
      }
      continue;
    }

    // Horizontal rule
    if (/^-{3,}$/.test(line.trim())) {
      blocks.push(
        <hr key={`hr-${blockKey++}`} className="my-2 border-slate-200 dark:border-slate-800" />,
      );
      i++;
      continue;
    }

    // Code block: ``` or {code} or {noformat}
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
      blocks.push(
        <pre
          key={`pre-${blockKey++}`}
          className="overflow-x-auto rounded-md bg-slate-900 p-2.5 font-mono text-xs text-slate-100 dark:border dark:border-slate-800 dark:bg-slate-950"
        >
          <code>{codeLines.join("\n")}</code>
        </pre>,
      );
      continue;
    }

    // Headings: h1. .. h6. or # .. ######
    const jiraHeading = /^h([1-6])\.\s+(.+)$/.exec(line);
    const mdHeading = /^(#{1,6})\s+(.+)$/.exec(line);
    if (jiraHeading || mdHeading) {
      const level = jiraHeading ? Number(jiraHeading[1]) : mdHeading![1].length;
      const content = jiraHeading ? jiraHeading[2] : mdHeading![2];
      const sizeClass = level <= 2 ? "text-sm font-semibold" : "text-xs font-semibold";
      blocks.push(
        <div key={`h-${blockKey++}`} className={`${sizeClass} pt-1`}>
          {renderInlineTokens(content, attachments, onOpenAttachment)}
        </div>,
      );
      i++;
      continue;
    }

    // Bullet lists: * , ** , *** or -
    const bulletMatch = /^(\*{1,3}|-)[\s\u00A0]+(.+)$/.exec(line);
    if (bulletMatch) {
      const items: { depth: number; content: string }[] = [];
      while (i < lines.length) {
        const m = /^(\*{1,3}|-)[\s\u00A0]+(.+)$/.exec(lines[i].trimStart());
        if (!m) break;
        const depth = m[1] === "-" ? 1 : m[1].length;
        items.push({ depth, content: m[2] });
        i++;
      }
      blocks.push(
        <ul key={`ul-${blockKey++}`} className="space-y-1">
          {items.map((item, idx) => (
            <li
              key={idx}
              style={{ paddingLeft: `${(item.depth - 1) * 16}px` }}
              className="flex items-start gap-2 text-sm leading-relaxed text-slate-700 dark:text-slate-200"
            >
              <span className="mt-0.5 text-slate-400 select-none">
                {item.depth > 1 ? "◦" : "•"}
              </span>
              <span className="min-w-0 flex-1">
                {renderInlineTokens(item.content, attachments, onOpenAttachment)}
              </span>
            </li>
          ))}
        </ul>,
      );
      continue;
    }

    // Numbered lists: # item or 1. item
    const numMatch = /^(?:#+|\d+\.)[\s\u00A0]+(.+)$/.exec(line);
    if (numMatch) {
      const items: string[] = [];
      while (i < lines.length) {
        const m = /^(?:#+|\d+\.)[\s\u00A0]+(.+)$/.exec(lines[i].trimStart());
        if (!m) break;
        items.push(m[1]);
        i++;
      }
      blocks.push(
        <ol
          key={`ol-${blockKey++}`}
          className="list-inside list-decimal space-y-1 text-sm leading-relaxed text-slate-700 dark:text-slate-200"
        >
          {items.map((content, idx) => (
            <li key={idx}>{renderInlineTokens(content, attachments, onOpenAttachment)}</li>
          ))}
        </ol>,
      );
      continue;
    }

    // Blockquote: > text
    if (line.startsWith("> ")) {
      blocks.push(
        <blockquote
          key={`q-${blockKey++}`}
          className="border-l-2 border-slate-300 pl-3 text-sm leading-relaxed text-slate-600 italic dark:border-slate-700 dark:text-slate-400"
        >
          {renderInlineTokens(line.slice(2), attachments, onOpenAttachment)}
        </blockquote>,
      );
      i++;
      continue;
    }

    // Regular paragraph line
    blocks.push(
      <p
        key={`p-${blockKey++}`}
        className="text-sm leading-relaxed text-slate-700 dark:text-slate-200"
      >
        {renderInlineTokens(line, attachments, onOpenAttachment)}
      </p>,
    );
    i++;
  }

  return <div className="space-y-2">{blocks}</div>;
}
