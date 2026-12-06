import { expect, test } from "bun:test";
import { composeStories } from "@storybook/react-vite";
import { render, screen } from "@testing-library/react";
import * as stories from "./EventCard.stories";

// Each story is rendered as Storybook renders it, so a story cannot go stale without a test failing.
const composed = composeStories(stories);

test("every story of the card renders the card with its event's name", () => {
  expect(Object.keys(composed).sort()).toEqual(["LongName", "Supper"]);
  for (const [name, Story] of Object.entries(composed)) {
    const { unmount } = render(<Story />);
    expect(screen.getByRole("heading", { level: 1 }).textContent, name).toBe(Story.args.event?.name ?? "");
    expect(screen.getByText("You're invited")).toBeTruthy();
    unmount();
  }
});
