import type { ReactNode } from "react";
import { Image as ImageIcon } from "lucide-react";
import type { JiraAttachment } from "../types/jira";

interface RichTextViewProps {
  text: string;
  attachments?: JiraAttachment[];
  onOpenAttachment?: (attachment: JiraAttachment) => void;
}

function renderInlineTokens(
  line: string,
  attachments: JiraAttachment[],
  onOpenAttachment?: (attachment: JiraAttachment) => void,
): ReactNode[] {
  const cleanedLine = line.replace(/\{color(?::[^}]*)?\}/g, "");
  // Match: !file.png|opts!, ![alt](url), [~user], [label|url], [label](url), {{code}}, `code`, **bold**, *bold*, _italic_
  const tokenRegex =
    /(!([^!\n]+?)!|!\[([^\]]*)\]\(([^)]+)\)|\[~([^\]]+)\]|\[([^\]|]+)\|([^\]]+)\]|\[([^\]]+)\]\((https?:\/\/[^)]+)\)|\{\{([^}]+)\}\}|`([^`]+)`|\*\*([^*\n]+)\*\*|\*([^*\n]+)\*|_([^_\n]+)_)/g;

  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = tokenRegex.exec(cleanedLine)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(cleanedLine.slice(lastIndex, match.index));
    }

    if (match[2] !== undefined) {
      // Jira wiki image: !filename.png! or !filename.png|width=...!
      const rawRef = match[2].split("|")[0].trim();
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
        <button
          key={`img-${keyIdx++}`}
          type="button"
          onClick={() => onOpenAttachment?.(matchedAtt)}
          className="inline-flex items-center gap-1 rounded bg-blue-50 dark:bg-blue-950/60 px-1.5 py-0.5 text-xs font-medium text-blue-700 dark:text-blue-300 hover:underline mx-0.5"
        >
          <ImageIcon className="h-3 w-3 shrink-0" />
          {matchedAtt.filename}
        </button>,
      );
    } else if (match[3] !== undefined && match[4] !== undefined) {
      // Markdown image: ![alt](url)
      const alt = match[3] || "image";
      const url = match[4];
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
        <button
          key={`mdimg-${keyIdx++}`}
          type="button"
          onClick={() => onOpenAttachment?.(matchedAtt)}
          className="inline-flex items-center gap-1 rounded bg-blue-50 dark:bg-blue-950/60 px-1.5 py-0.5 text-xs font-medium text-blue-700 dark:text-blue-300 hover:underline mx-0.5"
        >
          <ImageIcon className="h-3 w-3 shrink-0" />
          {alt}
        </button>,
      );
    } else if (match[5] !== undefined) {
      // Jira mention: [~username]
      nodes.push(
        <span
          key={`mention-${keyIdx++}`}
          className="inline-block rounded bg-slate-200/80 dark:bg-slate-800 px-1.5 py-0.2 text-xs font-medium text-blue-700 dark:text-blue-300"
        >
          @{match[5]}
        </span>,
      );
    } else if (match[6] !== undefined && match[7] !== undefined) {
      // Jira link: [label|url]
      nodes.push(
        <a
          key={`jlink-${keyIdx++}`}
          href={match[7]}
          target="_blank"
          rel="noreferrer"
          className="text-blue-600 dark:text-blue-400 hover:underline"
        >
          {match[6]}
        </a>,
      );
    } else if (match[8] !== undefined && match[9] !== undefined) {
      // Markdown link: [label](url)
      nodes.push(
        <a
          key={`mlink-${keyIdx++}`}
          href={match[9]}
          target="_blank"
          rel="noreferrer"
          className="text-blue-600 dark:text-blue-400 hover:underline"
        >
          {match[8]}
        </a>,
      );
    } else if (match[10] !== undefined || match[11] !== undefined) {
      // Inline code: {{code}} or `code`
      nodes.push(
        <code
          key={`code-${keyIdx++}`}
          className="rounded bg-slate-200/70 dark:bg-slate-800 px-1 py-0.5 font-mono text-xs"
        >
          {match[10] ?? match[11]}
        </code>,
      );
    } else if (match[12] !== undefined || match[13] !== undefined) {
      // Bold: **bold** or *bold* (recursively parse mentions/links inside bold)
      const inner = match[12] ?? match[13];
      nodes.push(
        <strong key={`b-${keyIdx++}`} className="font-semibold">
          {renderInlineTokens(inner, attachments, onOpenAttachment)}
        </strong>,
      );
    } else if (match[14] !== undefined) {
      // Italic: _italic_
      nodes.push(
        <em key={`i-${keyIdx++}`} className="italic">
          {renderInlineTokens(match[14], attachments, onOpenAttachment)}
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

export function RichTextView({
  text,
  attachments = [],
  onOpenAttachment,
}: RichTextViewProps) {
  if (!text.trim()) return null;

  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  let i = 0;
  let blockKey = 0;

  while (i < lines.length) {
    const rawLine = lines[i];
    const line = rawLine.trimStart();

    if (!line.trim()) {
      i++;
      continue;
    }

    // Horizontal rule
    if (/^-{4,}$/.test(line.trim())) {
      blocks.push(
        <hr
          key={`hr-${blockKey++}`}
          className="border-slate-200 dark:border-slate-800 my-2"
        />,
      );
      i++;
      continue;
    }

    // Code block: ``` or {code} or {noformat}
    if (
      line.startsWith("```") ||
      line.startsWith("{code") ||
      line.trim() === "{noformat}"
    ) {
      const isBrace = line.startsWith("{");
      const endTag = line.startsWith("{noformat}")
        ? "{noformat}"
        : isBrace
          ? "{code}"
          : "```";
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
          className="rounded-md bg-slate-900 text-slate-100 p-2.5 text-xs font-mono overflow-x-auto"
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
      const level = jiraHeading
        ? Number(jiraHeading[1])
        : mdHeading![1].length;
      const content = jiraHeading ? jiraHeading[2] : mdHeading![2];
      const sizeClass =
        level <= 2 ? "text-sm font-semibold" : "text-xs font-semibold";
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
              className="flex items-start gap-2 text-[13.5px] leading-[1.5] text-slate-700 dark:text-slate-200"
            >
              <span className="text-slate-400 select-none mt-0.5">
                {item.depth > 1 ? "◦" : "•"}
              </span>
              <span className="flex-1 min-w-0">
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
          className="list-decimal list-inside space-y-1 text-[13.5px] leading-[1.5] text-slate-700 dark:text-slate-200"
        >
          {items.map((content, idx) => (
            <li key={idx}>
              {renderInlineTokens(content, attachments, onOpenAttachment)}
            </li>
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
          className="border-l-2 border-slate-300 dark:border-slate-700 pl-3 text-[13.5px] leading-[1.5] italic text-slate-600 dark:text-slate-400"
        >
          {renderInlineTokens(line.slice(2), attachments, onOpenAttachment)}
        </blockquote>,
      );
      i++;
      continue;
    }

    // Regular paragraph line
    blocks.push(
      <p key={`p-${blockKey++}`} className="text-[13.5px] leading-[1.5] text-slate-700 dark:text-slate-200">
        {renderInlineTokens(line, attachments, onOpenAttachment)}
      </p>,
    );
    i++;
  }

  return <div className="space-y-2">{blocks}</div>;
}
