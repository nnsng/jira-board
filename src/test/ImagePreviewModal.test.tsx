import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { ImagePreviewModal } from "../components/ImagePreviewModal";
import * as tauri from "../lib/tauri";

vi.mock("../lib/tauri", async () => {
  const actual = await vi.importActual<typeof import("../lib/tauri")>(
    "../lib/tauri",
  );
  return {
    ...actual,
    saveAttachment: vi.fn().mockResolvedValue(true),
  };
});

describe("ImagePreviewModal", () => {
  const attachment = {
    id: "att-1",
    filename: "screenshot.png",
    mimeType: "image/png",
    size: 2048,
    content: "https://jira.example.com/attachment/1",
  };

  it("renders large preview, supports zoom controls, and saves via saveAttachment", async () => {
    const onClose = vi.fn();
    render(
      <ImagePreviewModal
        attachment={attachment}
        dataUrl="data:image/png;base64,iVBORw0KGgo="
        onClose={onClose}
      />,
    );

    expect(screen.getByLabelText("Current zoom")).toHaveTextContent("100%");

    fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
    expect(screen.getByLabelText("Current zoom")).toHaveTextContent("125%");

    fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
    expect(screen.getByLabelText("Current zoom")).toHaveTextContent("150%");

    fireEvent.click(screen.getByRole("button", { name: "Zoom out" }));
    expect(screen.getByLabelText("Current zoom")).toHaveTextContent("125%");

    fireEvent.click(screen.getByRole("button", { name: "Fit to screen" }));
    expect(screen.getByLabelText("Current zoom")).toHaveTextContent("100%");

    fireEvent.click(screen.getByRole("button", { name: "Download image" }));
    await waitFor(() => {
      expect(tauri.saveAttachment).toHaveBeenCalledWith(
        "https://jira.example.com/attachment/1",
        "screenshot.png",
      );
    });

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
