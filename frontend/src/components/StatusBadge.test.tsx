import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { StatusBadge } from "./StatusBadge";

afterEach(cleanup);

it("uses readable labels and semantic tones", () => {
  render(<StatusBadge value="pending_approval" />);
  const el = screen.getByText("needs approval");
  expect(el.className).toContain("tone-warn");
});

it("falls back for unknown values", () => {
  render(<StatusBadge value="some_new_state" />);
  expect(screen.getByText("some new state").className).toContain("tone-muted");
});
