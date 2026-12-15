import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { SettingsModal } from "../components/SettingsModal";
import * as tauri from "../lib/tauri";
import type { AppConfig } from "../types/config";

vi.mock("../lib/tauri", async () => {
  const actual = await vi.importActual<typeof import("../lib/tauri")>(
    "../lib/tauri",
  );
  return {
    ...actual,
    saveConfig: vi.fn(),
    testConnection: vi.fn(),
  };
});

const BASE_CONFIG: AppConfig = {
  jiraDomain: "acme.atlassian.net",
  deploymentType: "cloud",
  email: "old@acme.com",
  projects: [{ projectKey: "PROJ" }],
  activeProjectKey: "PROJ",
  theme: "system",
};

describe("SettingsModal", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("saves updated email without requiring re-entry of API token", async () => {
    vi.mocked(tauri.saveConfig).mockResolvedValueOnce(undefined);
    const onSaved = vi.fn();
    const onClose = vi.fn();

    render(
      <SettingsModal config={BASE_CONFIG} onClose={onClose} onSaved={onSaved} />,
    );

    const emailInput = screen.getByDisplayValue("old@acme.com");
    fireEvent.change(emailInput, { target: { value: "new@acme.com" } });
    fireEvent.submit(emailInput.closest("form")!);

    await waitFor(() => {
      expect(tauri.saveConfig).toHaveBeenCalledWith(
        expect.objectContaining({ email: "new@acme.com" }),
        undefined,
      );
      expect(onSaved).toHaveBeenCalledWith(
        expect.objectContaining({ email: "new@acme.com" }),
      );
      expect(onClose).toHaveBeenCalled();
    });
  });
});
