import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";

import { FilterBar } from "../components/FilterBar";
import { DEFAULT_FILTERS, type FilterFacets } from "../hooks/useIssueFilters";

const FACETS: FilterFacets = {
  assignees: [
    { accountId: "u1", displayName: "Alice Nguyen" },
    { accountId: "u2", displayName: "Bob Tran" },
  ],
  sprints: [],
  statuses: [],
  priorities: [],
  issueTypes: [],
  epics: [
    { key: "PROJ-1", summary: "Authentication Revamp" },
    { key: "PROJ-2", summary: "Billing Pipeline" },
  ],
};

function renderWithQuery(ui: ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe("FilterBar assignee and epic search", () => {
  it("filters assignees by display name and resets query when reopened", () => {
    const onChange = vi.fn();
    renderWithQuery(
      <FilterBar
        view="board"
        filters={DEFAULT_FILTERS}
        facets={FACETS}
        currentUser={{ accountId: "u1", displayName: "Alice Nguyen" }}
        onChange={onChange}
      />,
    );

    const assigneeBtn = screen.getByRole("button", { name: "Assignee filter" });
    fireEvent.click(assigneeBtn);

    const searchInput = screen.getByPlaceholderText("Search assignee...");
    expect(searchInput).toHaveFocus();

    fireEvent.change(searchInput, { target: { value: "bob" } });
    expect(screen.getByText("Bob Tran")).toBeInTheDocument();
    expect(screen.queryByText("Alice Nguyen")).not.toBeInTheDocument();
    expect(screen.queryByText("Unassigned")).not.toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: "nobody" } });
    expect(screen.getByText("No matching assignees")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    expect(screen.getByText("Alice Nguyen")).toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: "bob" } });
    fireEvent.click(screen.getByText("Bob Tran"));
    expect(onChange).toHaveBeenCalledWith({
      ...DEFAULT_FILTERS,
      assigneeId: "u2",
    });

    // Reopening resets search
    fireEvent.click(assigneeBtn);
    expect(screen.getByPlaceholderText("Search assignee...")).toHaveValue("");
  });

  it("filters epics by summary or key", () => {
    const onChange = vi.fn();
    renderWithQuery(
      <FilterBar view="board" filters={DEFAULT_FILTERS} facets={FACETS} onChange={onChange} />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Epic filter" }));
    const searchInput = screen.getByPlaceholderText("Search epic...");
    expect(searchInput).toHaveFocus();

    // Match by key
    fireEvent.change(searchInput, { target: { value: "proj-2" } });
    expect(screen.getByText("Billing Pipeline")).toBeInTheDocument();
    expect(screen.queryByText("Authentication Revamp")).not.toBeInTheDocument();

    // Match by summary
    fireEvent.change(searchInput, { target: { value: "auth" } });
    expect(screen.getByText("Authentication Revamp")).toBeInTheDocument();
    expect(screen.queryByText("Billing Pipeline")).not.toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: "xyz" } });
    expect(screen.getByText("No matching epics")).toBeInTheDocument();
  });
});
