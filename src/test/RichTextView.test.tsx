import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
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
    expect(onOpen).toHaveBeenCalledWith(
      expect.objectContaining({ filename: "error.png" }),
    );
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

    expect(
      screen.getByRole("link", { name: "https://github.dxc.com" }),
    ).toHaveAttribute("href", "https://github.dxc.com");
    expect(
      screen.getByRole("link", { name: "https://github.dxc.com/repo" }),
    ).toHaveAttribute("href", "https://github.dxc.com/repo");
  });
});
