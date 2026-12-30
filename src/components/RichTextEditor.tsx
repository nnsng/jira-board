import {
  IconBold,
  IconCode,
  IconFileCode,
  IconH2,
  IconH3,
  IconItalic,
  IconLink,
  IconList,
  IconListNumbers,
  IconMinus,
  IconBlockquote,
  IconStrikethrough,
} from "@tabler/icons-react";
import {
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type ClipboardEvent,
  type KeyboardEvent,
  type Ref,
} from "react";

import { formatShortcut } from "../lib/platform";

export interface RichTextEditorHandle {
  getHtml: () => string;
  focus: () => void;
  insertText: (text: string) => void;
}

interface RichTextEditorProps {
  editorKey: string;
  initialHtml: string;
  ariaLabel?: string;
  placeholder?: string;
  onChange?: (html: string) => void;
  onBlur?: (html: string) => void;
  ref?: Ref<RichTextEditorHandle>;
}

interface ActiveFormats {
  bold: boolean;
  italic: boolean;
  strike: boolean;
  ul: boolean;
  ol: boolean;
  code: boolean;
  quote: boolean;
  pre: boolean;
  h2: boolean;
  h3: boolean;
}

const DEFAULT_FORMATS: ActiveFormats = {
  bold: false,
  italic: false,
  strike: false,
  ul: false,
  ol: false,
  code: false,
  quote: false,
  pre: false,
  h2: false,
  h3: false,
};

function sanitizePastedHtml(rawHtml: string): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(rawHtml, "text/html");
  const allowedTags = new Set([
    "P",
    "BR",
    "B",
    "STRONG",
    "I",
    "EM",
    "S",
    "DEL",
    "STRIKE",
    "CODE",
    "PRE",
    "BLOCKQUOTE",
    "UL",
    "OL",
    "LI",
    "H1",
    "H2",
    "H3",
    "H4",
    "H5",
    "H6",
    "HR",
    "A",
    "DIV",
    "SPAN",
  ]);

  function cleanNode(node: Node): Node | null {
    if (node.nodeType === 3) {
      return document.createTextNode(node.textContent ?? "");
    }
    if (node.nodeType !== 1) return null;
    const el = node as Element;
    const tag = el.tagName.toUpperCase();
    if (tag === "SCRIPT" || tag === "STYLE" || tag === "META") return null;

    if (!allowedTags.has(tag)) {
      const frag = document.createDocumentFragment();
      for (const child of Array.from(el.childNodes)) {
        const cleaned = cleanNode(child);
        if (cleaned) frag.appendChild(cleaned);
      }
      return frag;
    }

    const outTag = tag === "DIV" ? "p" : tag === "SPAN" ? null : tag.toLowerCase();
    const target: Node = outTag
      ? document.createElement(outTag)
      : document.createDocumentFragment();

    if (outTag === "a") {
      const href = el.getAttribute("href");
      if (href && /^https?:\/\//i.test(href)) {
        (target as HTMLAnchorElement).setAttribute("href", href);
      }
    }

    for (const child of Array.from(el.childNodes)) {
      const cleaned = cleanNode(child);
      if (cleaned) target.appendChild(cleaned);
    }
    return target;
  }

  const wrapper = document.createElement("div");
  for (const child of Array.from(doc.body.childNodes)) {
    const cleaned = cleanNode(child);
    if (cleaned) wrapper.appendChild(cleaned);
  }
  return wrapper.innerHTML;
}

function closestTag(node: Node | null, root: HTMLElement, tagName: string): Element | null {
  let curr: Node | null = node;
  while (curr && curr !== root) {
    if (curr.nodeType === 1 && (curr as Element).tagName.toUpperCase() === tagName) {
      return curr as Element;
    }
    curr = curr.parentNode;
  }
  return null;
}

function ToolbarBtn({
  active,
  title,
  onClick,
  children,
}: {
  active?: boolean;
  title: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={active}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={`rounded p-1.5 text-slate-600 transition-colors dark:text-slate-300 ${
        active
          ? "bg-brand-100 text-brand-700 dark:bg-brand-900/50 dark:text-brand-300"
          : "hover:bg-slate-200/70 dark:hover:bg-slate-800"
      }`}
    >
      {children}
    </button>
  );
}

export function RichTextEditor({
  editorKey,
  initialHtml,
  ariaLabel = "Description editor",
  placeholder = "Add a description...",
  onChange,
  onBlur,
  ref,
}: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const isComposingRef = useRef(false);
  const [isEmpty, setIsEmpty] = useState(() => !initialHtml || initialHtml === "<p><br></p>");
  const [formats, setFormats] = useState<ActiveFormats>(DEFAULT_FORMATS);
  const [linkPopoverOpen, setLinkPopoverOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const savedRangeRef = useRef<Range | null>(null);

  useImperativeHandle(ref, () => ({
    getHtml: () => editorRef.current?.innerHTML ?? "",
    focus: () => editorRef.current?.focus(),
    insertText: (text: string) => exec("insertText", text),
  }));

  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    el.innerHTML = initialHtml;
    setIsEmpty(!(el.textContent?.trim() || el.querySelector("hr")));
    try {
      document.execCommand("defaultParagraphSeparator", false, "p");
    } catch {
      // Unsupported in some test environments
    }
    // Only reset DOM content when switching ticket/editor instance
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editorKey]);

  function refreshFormats() {
    const el = editorRef.current;
    if (!el) return;
    const sel = window.getSelection();
    const anchor = sel?.anchorNode ?? null;
    if (!anchor || !el.contains(anchor)) return;

    const queryState = (cmd: string) => {
      try {
        return document.queryCommandState(cmd);
      } catch {
        return false;
      }
    };

    setFormats({
      bold: queryState("bold"),
      italic: queryState("italic"),
      strike: queryState("strikeThrough"),
      ul: queryState("insertUnorderedList"),
      ol: queryState("insertOrderedList"),
      code: Boolean(closestTag(anchor, el, "CODE") && !closestTag(anchor, el, "PRE")),
      quote: Boolean(closestTag(anchor, el, "BLOCKQUOTE")),
      pre: Boolean(closestTag(anchor, el, "PRE")),
      h2: Boolean(closestTag(anchor, el, "H2")),
      h3: Boolean(closestTag(anchor, el, "H3")),
    });
  }

  function emitChange() {
    const el = editorRef.current;
    if (!el) return;
    setIsEmpty(!(el.textContent?.trim() || el.querySelector("hr, ul, ol, pre, blockquote")));
    onChange?.(el.innerHTML);
    refreshFormats();
  }

  function exec(command: string, value?: string) {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    try {
      document.execCommand(command, false, value);
    } catch {
      // Ignore unsupported execCommand in jsdom
    }
    emitChange();
  }

  function toggleBlock(tag: "H2" | "H3" | "BLOCKQUOTE" | "PRE") {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    const sel = window.getSelection();
    const current = closestTag(sel?.anchorNode ?? null, el, tag);
    try {
      document.execCommand("formatBlock", false, current ? "P" : tag);
    } catch {
      // Ignore
    }
    emitChange();
  }

  function toggleInlineCode() {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;

    const existingCode = closestTag(sel.anchorNode, el, "CODE");
    if (existingCode && !closestTag(sel.anchorNode, el, "PRE")) {
      const textNode = document.createTextNode(existingCode.textContent ?? "");
      existingCode.parentNode?.replaceChild(textNode, existingCode);
      const range = document.createRange();
      range.selectNodeContents(textNode);
      range.collapse(false);
      sel.removeAllRanges();
      sel.addRange(range);
      emitChange();
      return;
    }

    const range = sel.getRangeAt(0);
    const selectedText = range.toString();
    const codeEl = document.createElement("code");
    codeEl.textContent = selectedText || "code";
    range.deleteContents();
    range.insertNode(codeEl);

    const nextRange = document.createRange();
    if (selectedText) {
      nextRange.setStartAfter(codeEl);
      nextRange.collapse(true);
    } else {
      nextRange.selectNodeContents(codeEl);
    }
    sel.removeAllRanges();
    sel.addRange(nextRange);
    emitChange();
  }

  function openLinkInput() {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      savedRangeRef.current = sel.getRangeAt(0).cloneRange();
    }
    setLinkUrl("");
    setLinkPopoverOpen((prev) => !prev);
  }

  function applyLink() {
    const trimmed = linkUrl.trim();
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    const sel = window.getSelection();
    if (savedRangeRef.current && sel) {
      sel.removeAllRanges();
      sel.addRange(savedRangeRef.current);
    }
    if (trimmed) {
      const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
      if (sel && sel.toString().length === 0) {
        const a = document.createElement("a");
        a.href = normalized;
        a.textContent = normalized;
        const range = sel.getRangeAt(0);
        range.insertNode(a);
        range.setStartAfter(a);
        range.collapse(true);
        sel.removeAllRanges();
        sel.addRange(range);
      } else {
        exec("createLink", normalized);
      }
    }
    setLinkPopoverOpen(false);
    setLinkUrl("");
    savedRangeRef.current = null;
    emitChange();
  }

  function handlePaste(e: ClipboardEvent<HTMLDivElement>) {
    const htmlData = e.clipboardData.getData("text/html");
    const textData = e.clipboardData.getData("text/plain");
    if (htmlData) {
      e.preventDefault();
      const cleaned = sanitizePastedHtml(htmlData);
      document.execCommand("insertHTML", false, cleaned);
      emitChange();
      return;
    }
    if (textData) {
      e.preventDefault();
      const escaped = textData
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/\r\n/g, "\n")
        .replace(/\n/g, "<br>");
      document.execCommand("insertHTML", false, escaped);
      emitChange();
    }
  }

  function handleKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if ((e.ctrlKey || e.metaKey) && !e.altKey) {
      const key = e.key.toLowerCase();
      if (key === "b") {
        e.preventDefault();
        exec("bold");
      } else if (key === "i") {
        e.preventDefault();
        exec("italic");
      } else if (key === "e") {
        e.preventDefault();
        toggleInlineCode();
      }
    }
  }

  return (
    <div className="rounded-xl border border-transparent bg-black/4 transition-colors dark:bg-white/6">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-0.5 rounded-t-xl border-b border-black/6 px-2 py-1 dark:border-white/8">
        <ToolbarBtn active={formats.h2} title="Heading 2" onClick={() => toggleBlock("H2")}>
          <IconH2 size={16} stroke={1.65} className="h-4 w-4" />
        </ToolbarBtn>
        <ToolbarBtn active={formats.h3} title="Heading 3" onClick={() => toggleBlock("H3")}>
          <IconH3 size={16} stroke={1.65} className="h-4 w-4" />
        </ToolbarBtn>

        <span className="mx-1 h-4 w-px bg-slate-200 dark:bg-slate-700" />

        <ToolbarBtn
          active={formats.bold}
          title={`Bold (${formatShortcut("B")})`}
          onClick={() => exec("bold")}
        >
          <IconBold size={16} stroke={1.65} className="h-4 w-4" />
        </ToolbarBtn>
        <ToolbarBtn
          active={formats.italic}
          title={`Italic (${formatShortcut("I")})`}
          onClick={() => exec("italic")}
        >
          <IconItalic size={16} stroke={1.65} className="h-4 w-4" />
        </ToolbarBtn>
        <ToolbarBtn
          active={formats.strike}
          title="Strikethrough"
          onClick={() => exec("strikeThrough")}
        >
          <IconStrikethrough size={16} stroke={1.65} className="h-4 w-4" />
        </ToolbarBtn>
        <ToolbarBtn
          active={formats.code}
          title={`Inline code (${formatShortcut("E")})`}
          onClick={toggleInlineCode}
        >
          <IconCode size={16} stroke={1.65} className="h-4 w-4" />
        </ToolbarBtn>

        <span className="mx-1 h-4 w-px bg-slate-200 dark:bg-slate-700" />

        <ToolbarBtn
          active={formats.ul}
          title="Bullet list"
          onClick={() => exec("insertUnorderedList")}
        >
          <IconList size={16} stroke={1.65} className="h-4 w-4" />
        </ToolbarBtn>
        <ToolbarBtn
          active={formats.ol}
          title="Numbered list"
          onClick={() => exec("insertOrderedList")}
        >
          <IconListNumbers size={16} stroke={1.65} className="h-4 w-4" />
        </ToolbarBtn>

        <span className="mx-1 h-4 w-px bg-slate-200 dark:bg-slate-700" />

        <ToolbarBtn active={formats.quote} title="Quote" onClick={() => toggleBlock("BLOCKQUOTE")}>
          <IconBlockquote size={16} stroke={1.65} className="h-4 w-4" />
        </ToolbarBtn>
        <ToolbarBtn active={formats.pre} title="Code block" onClick={() => toggleBlock("PRE")}>
          <IconFileCode size={16} stroke={1.65} className="h-4 w-4" />
        </ToolbarBtn>
        <ToolbarBtn title="Divider" onClick={() => exec("insertHorizontalRule")}>
          <IconMinus size={16} stroke={1.65} className="h-4 w-4" />
        </ToolbarBtn>
        <ToolbarBtn active={linkPopoverOpen} title="Insert link" onClick={openLinkInput}>
          <IconLink size={16} stroke={1.65} className="h-4 w-4" />
        </ToolbarBtn>
      </div>

      {linkPopoverOpen && (
        <div className="flex items-center gap-2 border-b border-black/6 px-2.5 py-1.5 dark:border-white/8">
          <input
            type="url"
            autoFocus
            placeholder="https://example.com"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                applyLink();
              } else if (e.key === "Escape") {
                setLinkPopoverOpen(false);
              }
            }}
            className="h-7 flex-1 rounded-lg border border-transparent bg-black/4 px-2 text-xs text-black/85 transition-colors outline-none placeholder:text-black/40 hover:bg-black/6 dark:bg-white/6 dark:text-white/90 dark:placeholder:text-white/40 dark:hover:bg-white/8"
          />
          <button
            type="button"
            onClick={applyLink}
            className="rounded bg-brand-600 px-2 py-1 text-xs font-medium text-white hover:bg-brand-700"
          >
            Apply
          </button>
          <button
            type="button"
            onClick={() => setLinkPopoverOpen(false)}
            className="rounded px-2 py-1 text-xs text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Editable Surface */}
      <div className="relative">
        {isEmpty && (
          <div className="pointer-events-none absolute top-2.5 left-3 text-sm leading-relaxed text-slate-400">
            {placeholder}
          </div>
        )}
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          aria-label={ariaLabel}
          onCompositionStart={() => {
            isComposingRef.current = true;
          }}
          onCompositionEnd={() => {
            isComposingRef.current = false;
            emitChange();
          }}
          onInput={() => {
            if (isComposingRef.current) return;
            emitChange();
          }}
          onKeyUp={refreshFormats}
          onMouseUp={refreshFormats}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          onBlur={() => {
            if (isComposingRef.current) return;
            const html = editorRef.current?.innerHTML ?? "";
            onBlur?.(html);
          }}
          className="max-h-90 min-h-35 overflow-y-auto px-3 py-2.5 text-sm leading-relaxed text-slate-800 focus:outline-none dark:text-slate-100 [&_a]:text-brand-600 [&_a]:underline [&_a]:dark:text-brand-400 [&_blockquote]:my-1.5 [&_blockquote]:border-l-2 [&_blockquote]:border-slate-300 [&_blockquote]:pl-3 [&_blockquote]:text-slate-600 [&_blockquote]:italic [&_blockquote]:dark:border-slate-700 [&_blockquote]:dark:text-slate-400 [&_code]:rounded [&_code]:bg-slate-200/70 [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-xs [&_code]:dark:bg-slate-800 [&_h1]:my-1.5 [&_h1]:text-base [&_h1]:font-semibold [&_h2]:my-1.5 [&_h2]:text-sm [&_h2]:font-semibold [&_h3]:my-1 [&_h3]:text-xs [&_h3]:font-semibold [&_h3]:tracking-wide [&_h3]:uppercase [&_hr]:my-2 [&_hr]:border-slate-200 [&_hr]:dark:border-slate-800 [&_li]:my-0.5 [&_ol]:my-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:my-1 [&_pre]:my-1.5 [&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:bg-slate-900 [&_pre]:p-2.5 [&_pre]:font-mono [&_pre]:text-xs [&_pre]:text-slate-100 [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_span[data-mention-id]]:inline-block [&_span[data-mention-id]]:rounded [&_span[data-mention-id]]:bg-slate-200/80 [&_span[data-mention-id]]:px-1.5 [&_span[data-mention-id]]:text-xs [&_span[data-mention-id]]:font-medium [&_span[data-mention-id]]:text-blue-700 [&_span[data-mention-id]]:dark:bg-slate-800 [&_span[data-mention-id]]:dark:text-blue-300 [&_ul]:my-1 [&_ul]:list-disc [&_ul]:pl-5"
        />
      </div>
    </div>
  );
}
