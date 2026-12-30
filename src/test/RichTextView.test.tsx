import { render, screen, fireEvent } from "@testing-library/react";
import { describe, it, expect, vi } from "vitest";

import { RichTextView } from "../components/RichTextView";

describe("RichTextView", () => {
  it("formats Jira wiki bullets, bold text, and user mentions", () => {
    const text = [
      "In DDS Prod we have pending",
      " * *INC resolution not working - [~qcap]*",
      "  ** Intune (tentative)",
    ].join("\n");

    render(<RichTextView text={text} />);
    expect(screen.getByText("@qcap")).toBeInTheDocument();
    expect(screen.getByText("Intune (tentative)")).toBeInTheDocument();
  });

  it("renders embedded comment image as clickable link that opens popup callback", () => {
    const onOpen = vi.fn();
    render(
      <RichTextView
        text="See screenshot: !error.png|thumbnail!"
        attachments={[
          {
            id: "1",
            filename: "error.png",
            mimeType: "image/png",
            size: 1024,
            content: "https://jira.dxc.com/secure/attachment/1/error.png",
          },
        ]}
        onOpenAttachment={onOpen}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /error\.png/i }));
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ filename: "error.png" }));
  });

  it("renders a Jira wiki attachment reference [^file] for a non-image file as a clickable chip", () => {
    const onOpen = vi.fn();
    render(
      <RichTextView
        text="Log Ref : [^ASETEMP-1958.json]"
        attachments={[
          {
            id: "att-1",
            filename: "ASETEMP-1958.json",
            mimeType: "application/json",
            size: 1400,
            content: "https://jira.dxc.com/secure/attachment/att-1/ASETEMP-1958.json",
          },
        ]}
        onOpenAttachment={onOpen}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /ASETEMP-1958\.json/i }));
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: "att-1" }));
  });

  it("leaves a Jira wiki attachment reference as plain text when no attachment matches", () => {
    const { container } = render(
      <RichTextView text="Log Ref : [^missing-file.json]" attachments={[]} />,
    );
    expect(container.textContent).toContain("[^missing-file.json]");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("renders Jira bracket links [https://...] and bare URLs as clickable links", () => {
    render(
      <RichTextView
        text={
          "PR: [https://github.dxc.com/AIDA-Internal/aida-contact-flow/pull/953] (dev) and https://example.com/foo_bar."
        }
      />,
    );

    const prLink = screen.getByRole("link", {
      name: "https://github.dxc.com/AIDA-Internal/aida-contact-flow/pull/953",
    });
    expect(prLink).toHaveAttribute(
      "href",
      "https://github.dxc.com/AIDA-Internal/aida-contact-flow/pull/953",
    );

    const bareLink = screen.getByRole("link", {
      name: "https://example.com/foo_bar",
    });
    expect(bareLink).toHaveAttribute("href", "https://example.com/foo_bar");
  });

  it("renders ADF documents directly with italic, strikethrough, hardBreak, and horizontal rules", () => {
    render(
      <RichTextView
        adf={{
          version: 1,
          type: "doc",
          content: [
            {
              type: "paragraph",
              content: [
                { type: "text", text: "Bold", marks: [{ type: "strong" }] },
                { type: "text", text: " " },
                { type: "text", text: "Italic", marks: [{ type: "em" }] },
                { type: "text", text: " " },
                { type: "text", text: "Strike", marks: [{ type: "strike" }] },
                { type: "hardBreak" },
                { type: "text", text: "Second line" },
              ],
            },
            { type: "rule" },
          ],
        }}
      />,
    );

    expect(screen.getByText("Bold").tagName).toBe("STRONG");
    expect(screen.getByText("Italic").tagName).toBe("EM");
    expect(screen.getByText("Strike").tagName).toBe("DEL");
    expect(screen.getByText(/Second line/)).toBeInTheDocument();
    expect(document.querySelector("hr")).toBeInTheDocument();
  });

  it("linkifies bare URLs and [https://...] inside ADF text nodes", () => {
    render(
      <RichTextView
        adf={{
          version: 1,
          type: "doc",
          content: [
            {
              type: "bulletList",
              content: [
                {
                  type: "listItem",
                  content: [
                    {
                      type: "paragraph",
                      content: [{ type: "text", text: "[https://github.dxc.com]" }],
                    },
                  ],
                },
                {
                  type: "listItem",
                  content: [
                    {
                      type: "paragraph",
                      content: [{ type: "text", text: "https://github.dxc.com/repo" }],
                    },
                  ],
                },
              ],
            },
          ],
        }}
      />,
    );

    expect(screen.getByRole("link", { name: "https://github.dxc.com" })).toHaveAttribute(
      "href",
      "https://github.dxc.com",
    );
    expect(screen.getByRole("link", { name: "https://github.dxc.com/repo" })).toHaveAttribute(
      "href",
      "https://github.dxc.com/repo",
    );
  });

  it("renders an inline ADF media node pasted into the editor as a clickable attachment", () => {
    const onOpen = vi.fn();
    render(
      <RichTextView
        adf={{
          version: 1,
          type: "doc",
          content: [
            {
              type: "mediaSingle",
              content: [{ type: "media", attrs: { id: "att-1", type: "file" } }],
            },
          ],
        }}
        attachments={[
          {
            id: "att-1",
            filename: "screenshot.png",
            mimeType: "image/png",
            size: 2048,
            content: "https://jira.dxc.com/secure/attachment/att-1/screenshot.png",
          },
        ]}
        onOpenAttachment={onOpen}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /screenshot\.png/i }));
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: "att-1" }));
  });

  it("renders nothing for an ADF media node with no matching attachment", () => {
    const { container } = render(
      <RichTextView
        adf={{
          version: 1,
          type: "doc",
          content: [
            {
              type: "mediaSingle",
              content: [{ type: "media", attrs: { id: "missing" } }],
            },
          ],
        }}
        attachments={[]}
      />,
    );

    expect(container.querySelectorAll("button").length).toBe(0);
  });

  it("renders an ADF table with header and body cells as an actual table", () => {
    render(
      <RichTextView
        adf={{
          version: 1,
          type: "doc",
          content: [
            {
              type: "table",
              content: [
                {
                  type: "tableRow",
                  content: [
                    {
                      type: "tableHeader",
                      content: [{ type: "paragraph", content: [{ type: "text", text: "Name" }] }],
                    },
                  ],
                },
                {
                  type: "tableRow",
                  content: [
                    {
                      type: "tableCell",
                      content: [{ type: "paragraph", content: [{ type: "text", text: "Alice" }] }],
                    },
                  ],
                },
              ],
            },
          ],
        }}
        attachments={[]}
      />,
    );

    expect(screen.getByRole("columnheader", { name: "Name" })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "Alice" })).toBeInTheDocument();
  });

  it("renders an ADF panel node as a highlighted box", () => {
    const { container } = render(
      <RichTextView
        adf={{
          version: 1,
          type: "doc",
          content: [
            {
              type: "panel",
              attrs: { panelType: "warning" },
              content: [{ type: "paragraph", content: [{ type: "text", text: "Careful here" }] }],
            },
          ],
        }}
        attachments={[]}
      />,
    );

    expect(screen.getByText("Careful here")).toBeInTheDocument();
    expect(container.querySelector(".border-amber-200")).not.toBeNull();
  });
});
