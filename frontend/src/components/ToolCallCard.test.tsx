import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Action } from "@/lib/api";
import { ToolCallCard } from "./ToolCallCard";

const base: Action = {
  id: 7,
  seq: 2,
  tool: "update_ticket",
  args: { ticket_id: "T-1006", priority: "urgent" },
  side_effect: true,
  state: "pending_approval",
  result: null,
  error: null,
  review: { subject: "Production outage", customer: "Farhan Ali", status: "open", priority: null, category: null },
};

afterEach(cleanup);

describe("ToolCallCard", () => {
  it("shows side-effect badge, args and approval buttons for pending calls", () => {
    const onApprove = vi.fn();
    const onReject = vi.fn();
    render(<ToolCallCard action={base} onApprove={onApprove} onReject={onReject} />);
    expect(screen.getByText("changes data")).toBeTruthy();
    expect(screen.getByRole("link", { name: "T-1006" })).toBeTruthy();
    expect(screen.getByText("Not set")).toBeTruthy();
    expect(screen.getByText("Urgent")).toBeTruthy();
    fireEvent.click(screen.getByText("Approve change"));
    fireEvent.click(screen.getByText("Reject"));
    expect(onApprove).toHaveBeenCalledWith(base);
    expect(onReject).toHaveBeenCalledWith(base);
  });

  it("hides approval buttons for executed read-only calls", () => {
    render(
      <ToolCallCard
        action={{ ...base, tool: "get_ticket", side_effect: false, state: "executed", args: { ticket_id: "T-1" } }}
        onApprove={vi.fn()}
        onReject={vi.fn()}
      />,
    );
    expect(screen.queryByText("Approve change")).toBeNull();
    expect(screen.queryByText("changes data")).toBeNull();
  });
});

describe("ToolCallCard links", () => {
  it("links ticket ids to the ticket page", () => {
    render(<ToolCallCard action={base} />);
    expect(screen.getByRole("link", { name: "T-1006" })?.getAttribute("href")).toBe("/tickets/T-1006");
  });
});


it("shows human-readable results for ticket searches", () => {
  render(<ToolCallCard action={{
    ...base,
    tool: "search_tickets",
    args: { query: "refunds", status: "open" },
    side_effect: false,
    state: "executed",
    result: { count: 1, tickets: [{ id: "T-1007", subject: "Refund for annual plan", status: "open" }] },
  }} />);
  expect(screen.getByText("1 open ticket found")).toBeTruthy();
  expect(screen.getByRole("link", { name: /Refund for annual plan/ }).getAttribute("href")).toBe("/tickets/T-1007");
});
