import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { Select, type SelectOption } from "../components/ui/Select";

const OPTIONS: SelectOption[] = [
  { value: "status", label: "Status" },
  { value: "priority", label: "Priority" },
  { value: "sprint", label: "Sprint" },
];

describe("Select", () => {
  const originalInnerWidth = window.innerWidth;
  const originalInnerHeight = window.innerHeight;

  beforeEach(() => {
    Object.defineProperty(window, "innerWidth", {
      writable: true,
      configurable: true,
      value: 1024,
    });
    Object.defineProperty(window, "innerHeight", {
      writable: true,
      configurable: true,
      value: 768,
    });
  });

  afterEach(() => {
    Object.defineProperty(window, "innerWidth", {
      writable: true,
      configurable: true,
      value: originalInnerWidth,
    });
    Object.defineProperty(window, "innerHeight", {
      writable: true,
      configurable: true,
      value: originalInnerHeight,
    });
  });

  it("opens menu, selects an option on click, and closes", () => {
    const onChange = vi.fn();
    render(
      <Select
        ariaLabel="Group list by"
        value="status"
        options={OPTIONS}
        onChange={onChange}
      />,
    );

    const trigger = screen.getByRole("button", { name: "Group list by" });
    expect(trigger).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");

    const listbox = screen.getByRole("listbox", { name: "Group list by" });
    expect(listbox).toBeInTheDocument();

    fireEvent.click(screen.getByRole("option", { name: "Priority" }));
    expect(onChange).toHaveBeenCalledWith("priority");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("supports keyboard navigation with ArrowDown, ArrowUp, Home, End, Enter, and Escape", () => {
    const onChange = vi.fn();
    render(
      <Select
        ariaLabel="Group list by"
        value="status"
        options={OPTIONS}
        onChange={onChange}
      />,
    );

    const trigger = screen.getByRole("button", { name: "Group list by" });
    trigger.focus();

    fireEvent.keyDown(trigger, { key: "ArrowDown" });
    expect(screen.getByRole("listbox")).toBeInTheDocument();
    expect(trigger.getAttribute("aria-activedescendant")).toMatch(/-option-0$/);

    fireEvent.keyDown(trigger, { key: "ArrowDown" });
    expect(trigger.getAttribute("aria-activedescendant")).toMatch(/-option-1$/);

    fireEvent.keyDown(trigger, { key: "End" });
    expect(trigger.getAttribute("aria-activedescendant")).toMatch(/-option-2$/);

    fireEvent.keyDown(trigger, { key: "Home" });
    expect(trigger.getAttribute("aria-activedescendant")).toMatch(/-option-0$/);

    fireEvent.keyDown(trigger, { key: "ArrowUp" });
    expect(trigger.getAttribute("aria-activedescendant")).toMatch(/-option-2$/);

    fireEvent.keyDown(trigger, { key: "Enter" });
    expect(onChange).toHaveBeenCalledWith("sprint");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();

    fireEvent.keyDown(trigger, { key: "ArrowDown" });
    expect(screen.getByRole("listbox")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("closes on Tab, mousedown outside, and touchstart outside", () => {
    render(
      <div>
        <Select
          ariaLabel="Group list by"
          value="status"
          options={OPTIONS}
          onChange={vi.fn()}
        />
        <button type="button">Outside</button>
      </div>,
    );

    const trigger = screen.getByRole("button", { name: "Group list by" });

    fireEvent.click(trigger);
    expect(screen.getByRole("listbox")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Tab" });
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();

    fireEvent.click(trigger);
    expect(screen.getByRole("listbox")).toBeInTheDocument();
    fireEvent.mouseDown(screen.getByRole("button", { name: "Outside" }));
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();

    fireEvent.click(trigger);
    expect(screen.getByRole("listbox")).toBeInTheDocument();
    fireEvent.touchStart(screen.getByRole("button", { name: "Outside" }));
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("clamps menu left position using actual menu width and allows minWidth > 320px", () => {
    Object.defineProperty(window, "innerWidth", {
      writable: true,
      configurable: true,
      value: 400,
    });

    render(
      <Select
        ariaLabel="Group list by"
        value="status"
        options={OPTIONS}
        onChange={vi.fn()}
      />,
    );

    const trigger = screen.getByRole("button", { name: "Group list by" });
    vi.spyOn(trigger, "getBoundingClientRect").mockReturnValue({
      x: 310,
      y: 40,
      top: 40,
      bottom: 72,
      left: 310,
      right: 390,
      width: 80,
      height: 32,
      toJSON: () => ({}),
    });

    const offsetWidthSpy = vi
      .spyOn(HTMLElement.prototype, "offsetWidth", "get")
      .mockReturnValue(180);

    fireEvent.click(trigger);
    const listbox = screen.getByRole("listbox");
    // 400 - 180 - 8 = 212
    expect(listbox.style.left).toBe("212px");
    expect(listbox.style.minWidth).toBe("80px");
    offsetWidthSpy.mockRestore();

    // Wide trigger (> 320px) should not be capped below trigger width
    Object.defineProperty(window, "innerWidth", {
      writable: true,
      configurable: true,
      value: 1024,
    });
    vi.spyOn(trigger, "getBoundingClientRect").mockReturnValue({
      x: 100,
      y: 40,
      top: 40,
      bottom: 80,
      left: 100,
      right: 520,
      width: 420,
      height: 40,
      toJSON: () => ({}),
    });

    fireEvent.resize(window);
    expect(listbox.style.minWidth).toBe("420px");
    expect(listbox.style.maxWidth).toBe("420px");
  });
});
