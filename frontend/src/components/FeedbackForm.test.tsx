import { afterEach, expect, mock, test } from "bun:test";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { FeedbackForm } from "./FeedbackForm";

afterEach(cleanup);

function mockFeedback(answer: unknown) {
  const calls: unknown[] = [];
  globalThis.fetch = mock(async (_url: RequestInfo | URL, init?: RequestInit) => {
    calls.push(JSON.parse(String(init?.body ?? "{}")));
    return new Response(JSON.stringify(answer), { status: 200, headers: { "Content-Type": "application/json" } });
  }) as unknown as typeof fetch;
  return calls;
}

test("both doors open a named feedback form with Send and Cancel", () => {
  render(<FeedbackForm openLabel="Submit feedback" guestDoor />);
  fireEvent.click(screen.getByRole("button", { name: "Submit feedback" }));
  expect(screen.getByRole("group", { name: "Feedback" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Send" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Cancel" })).toBeTruthy();
});

test("empty and over-long notes stay on the form with an alert", async () => {
  const calls = mockFeedback({
    note: { when: "now", who: "a guest", body: "ok", version: "v", panel: "none", size: "phone", browser: "" },
  });
  render(<FeedbackForm openLabel="Submit feedback" guestDoor />);
  fireEvent.click(screen.getByRole("button", { name: "Submit feedback" }));
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
  expect(screen.getByRole("alert").textContent).toBe("Please write something.");
  expect(calls).toEqual([]);
  fireEvent.change(screen.getByLabelText("Your note"), { target: { value: "x".repeat(1001) } });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
  expect(screen.getByRole("alert").textContent).toContain("1000");
  expect(calls).toEqual([]);
});

test("a successful send closes the form and shows a status line", async () => {
  mockFeedback({
    note: {
      when: "Oct 26, 2026, 1:00 am",
      who: "a guest",
      body: "Hi",
      version: "v0.1.0 · local",
      panel: "none",
      size: "computer",
      browser: "test",
    },
  });
  render(<FeedbackForm openLabel="Submit feedback" guestDoor />);
  fireEvent.click(screen.getByRole("button", { name: "Submit feedback" }));
  fireEvent.change(screen.getByLabelText("Your note"), { target: { value: "  Hi there  " } });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
  await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Sent. Thank you."));
  expect(screen.queryByRole("group", { name: "Feedback" })).toBeNull();
});
