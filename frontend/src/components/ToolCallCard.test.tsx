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
};

afterEach(cleanup);

describe("ToolCallCard", () => {
  it("shows side-effect badge, args and approval buttons for pending calls", () => {
    const onApprove = vi.fn();
    const onReject = vi.fn();
    render(<ToolCallCard action={base} onApprove={onApprove} onReject={onReject} />);
    expect(screen.getByText("changes data")).toBeTruthy();
    expect(screen.getByText("T-1006")).toBeTruthy();
    fireEvent.click(screen.getByText("Approve"));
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
    expect(screen.queryByText("Approve")).toBeNull();
    expect(screen.queryByText("changes data")).toBeNull();
  });
});

describe("ToolCallCard links", () => {
  it("links ticket ids to the ticket page", () => {
    render(<ToolCallCard action={base} />);
    expect(screen.getByText("T-1006").closest("a")?.getAttribute("href")).toBe("/tickets/T-1006");
  });
});
