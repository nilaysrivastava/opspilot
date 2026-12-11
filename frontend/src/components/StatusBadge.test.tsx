import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { StatusBadge } from "./StatusBadge";

afterEach(cleanup);

it("uses plain-language labels and semantic tones", () => {
  render(<StatusBadge value="pending_approval" />);
  expect(screen.getByText("Waiting for you").className).toContain("t-warn");
});

it("falls back to a readable label for unknown values", () => {
  render(<StatusBadge value="some_new_state" />);
  const el = screen.getByText("some new state");
  expect(el.className).not.toContain("t-");
});
