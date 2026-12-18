import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";

import { SetupScreen } from "../components/SetupScreen";
import * as tauri from "../lib/tauri";

vi.mock("../lib/tauri", async () => {
  const actual = await vi.importActual<typeof import("../lib/tauri")>("../lib/tauri");
  return {
    ...actual,
    getSavedConfig: vi.fn().mockResolvedValue(null),
    testConnection: vi.fn(),
    saveConfig: vi.fn(),
  };
});

describe("SetupScreen", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("displays authenticated user name when Test Connection succeeds", async () => {
    vi.mocked(tauri.testConnection).mockResolvedValueOnce({
      accountId: "acc-1",
      displayName: "Jane Doe",
    });

    render(<SetupScreen onConfigured={vi.fn()} />);

    fireEvent.change(screen.getByLabelText("Jira Domain"), {
      target: { value: "acme.atlassian.net" },
    });
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "jane@acme.com" },
    });
    fireEvent.change(screen.getByLabelText("Jira API Token"), {
      target: { value: "secret-token" },
    });

    fireEvent.click(screen.getByRole("button", { name: /test connection/i }));

    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent("Connected as Jane Doe");
    });
  });

  it("displays AuthError when Test Connection fails with 401", async () => {
    vi.mocked(tauri.testConnection).mockRejectedValueOnce({
      kind: "AuthError",
      message: "Authentication failed (401/403).",
    });

    render(<SetupScreen onConfigured={vi.fn()} />);

    fireEvent.change(screen.getByLabelText("Jira Domain"), {
      target: { value: "acme.atlassian.net" },
    });
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "jane@acme.com" },
    });
    fireEvent.change(screen.getByLabelText("Jira API Token"), {
      target: { value: "bad-token" },
    });

    fireEvent.click(screen.getByRole("button", { name: /test connection/i }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent("AuthError:");
    });
  });

  it("saves config and calls onConfigured on submit", async () => {
    vi.mocked(tauri.saveConfig).mockResolvedValueOnce(undefined);
    const onConfigured = vi.fn();

    render(<SetupScreen onConfigured={onConfigured} />);

    fireEvent.change(screen.getByLabelText("Jira Domain"), {
      target: { value: "acme.atlassian.net" },
    });
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "jane@acme.com" },
    });
    fireEvent.change(screen.getByLabelText("Jira API Token"), {
      target: { value: "secret-token" },
    });
    fireEvent.change(screen.getByLabelText("Project Key"), {
      target: { value: "proj" },
    });

    fireEvent.click(screen.getByRole("button", { name: /save & connect/i }));

    await waitFor(() => {
      expect(tauri.saveConfig).toHaveBeenCalledWith(
        expect.objectContaining({
          jiraDomain: "acme.atlassian.net",
          email: "jane@acme.com",
          activeProjectKey: "PROJ",
        }),
        "secret-token",
      );
      expect(onConfigured).toHaveBeenCalledTimes(1);
    });
  });

  it("updates placeholders when switching to Data Center", () => {
    render(<SetupScreen onConfigured={vi.fn()} />);

    fireEvent.click(screen.getByRole("button", { name: "Data Center / Server (PAT)" }));

    expect(screen.getByRole("heading", { name: "Connect to Jira" })).toBeInTheDocument();
    expect(screen.getByLabelText("Personal Access Token (PAT)")).toHaveAttribute(
      "placeholder",
      "Enter your Personal Access Token",
    );
    expect(screen.getByLabelText("Jira Domain")).toHaveAttribute("placeholder", "jira.company.com");
  });

  it("pre-fills saved config and preserves projects and theme when re-entering token", async () => {
    vi.mocked(tauri.getSavedConfig).mockResolvedValueOnce({
      jiraDomain: "saved.atlassian.net",
      deploymentType: "cloud",
      email: "saved@acme.com",
      projects: [{ projectKey: "PROJ" }, { projectKey: "OTHER" }],
      activeProjectKey: "PROJ",
      theme: "dark",
      proxyUrl: "http://127.0.0.1:8888",
    });
    vi.mocked(tauri.saveConfig).mockResolvedValueOnce(undefined);
    const onConfigured = vi.fn();

    render(<SetupScreen onConfigured={onConfigured} />);

    await waitFor(() => {
      expect(screen.getByLabelText("Jira Domain")).toHaveValue("saved.atlassian.net");
      expect(screen.getByLabelText("Email")).toHaveValue("saved@acme.com");
      expect(screen.getByLabelText("Project Key")).toHaveValue("PROJ");
      expect(screen.getByLabelText(/Proxy URL/i)).toHaveValue("http://127.0.0.1:8888");
    });

    fireEvent.change(screen.getByLabelText("Jira API Token"), {
      target: { value: "new-token" },
    });
    fireEvent.click(screen.getByRole("button", { name: /save & connect/i }));

    await waitFor(() => {
      expect(tauri.saveConfig).toHaveBeenCalledWith(
        expect.objectContaining({
          jiraDomain: "saved.atlassian.net",
          email: "saved@acme.com",
          projects: [{ projectKey: "PROJ" }, { projectKey: "OTHER" }],
          activeProjectKey: "PROJ",
          theme: "dark",
          proxyUrl: "http://127.0.0.1:8888",
        }),
        "new-token",
      );
      expect(onConfigured).toHaveBeenCalledTimes(1);
    });
  });
});
