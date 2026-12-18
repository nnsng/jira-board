import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Sidebar } from "../components/Sidebar";

const baseProps = {
  collapsed: false,
  activeView: "board" as const,
  onSelectView: vi.fn(),
  onOpenSettings: vi.fn(),
  onOpenShortcuts: vi.fn(),
  currentUser: {
    accountId: "u1",
    displayName: "Alex Rivera",
  },
};

function mockPlatform(platform: "MacIntel" | "Win32") {
  vi.spyOn(window.navigator, "platform", "get").mockReturnValue(platform);
}

describe("Sidebar", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders Arc sidebar on macOS with SF Pro typography, traffic light offset, and crisp white active pill", () => {
    mockPlatform("MacIntel");
    render(<Sidebar {...baseProps} />);

    const aside = screen.getByTestId("sidebar");
    expect(aside).toHaveAttribute("data-platform", "macos");
    expect(aside.className).toContain("w-57");
    expect(aside.style.fontFamily).toContain("SF Pro Text");

    const boardBtn = screen.getByRole("button", { name: "Board" });
    expect(boardBtn.className).toContain("h-9");
    expect(boardBtn.className).toContain("rounded-lg");
    expect(boardBtn.className).toContain("bg-white");
    expect(screen.queryByRole("button", { name: /Command/i })).not.toBeInTheDocument();
  });

  it("renders slim 52px icon rail on Windows with Segoe UI Variable typography when collapsed", () => {
    mockPlatform("Win32");
    render(<Sidebar {...baseProps} collapsed />);

    const aside = screen.getByTestId("sidebar");
    expect(aside).toHaveAttribute("data-platform", "windows");
    expect(aside.className).toContain("w-13");
    expect(aside.style.fontFamily).toContain("Segoe UI Variable");

    const boardBtn = screen.getByRole("button", { name: "Board" });
    expect(boardBtn.className).toContain("h-9");
    expect(boardBtn.className).toContain("px-2.5");
    expect(boardBtn.className).toContain("bg-white");
  });
});
