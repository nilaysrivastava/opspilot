import { describe, expect, it } from "vitest";
import { isSideEffect, toolSpec, TOOLS } from "./tools";

describe("shared tool contracts", () => {
  it("mirror the backend registry", () => {
    expect(TOOLS.map((t) => t.name)).toContain("send_reply");
    expect(isSideEffect("send_reply")).toBe(true);
    expect(isSideEffect("get_ticket")).toBe(false);
    expect(isSideEffect("not_a_tool")).toBe(true);
    expect(toolSpec("update_ticket")?.input_schema.required).toContain("ticket_id");
  });
});
