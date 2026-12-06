import { expect, test } from "bun:test";
import { fireEvent, render, screen } from "@testing-library/react";
import { anInvite, aReply, supper } from "../made-up";
import { ThemeContext, themeNow } from "../themes";
import { EventCard } from "./EventCard";
import { GuestCard } from "./GuestCard";

const replyBy = () => document.querySelector(".reply-by")?.textContent ?? null;

test("a household that has replied sees no line of the day to reply by, also while it changes its reply", () => {
  const { unmount } = render(
    <ThemeContext.Provider value={themeNow(undefined)}>
      <GuestCard invite={anInvite()} onInvite={() => {}} />
    </ThemeContext.Provider>,
  );
  expect(replyBy()).toStartWith("Kindly reply by September 20.");
  unmount();
  render(
    <ThemeContext.Provider value={themeNow(undefined)}>
      <GuestCard invite={anInvite({ reply: aReply() })} onInvite={() => {}} />
    </ThemeContext.Provider>,
  );
  expect(screen.getByRole("heading", { name: "Thank you" })).toBeTruthy();
  expect(replyBy()).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Change your reply" }));
  expect(screen.getByText("Can you make it?")).toBeTruthy();
  expect(replyBy()).toBeNull();
});

test("the host's card keeps the line of the day to reply by", () => {
  render(<EventCard event={supper} />);
  expect(replyBy()).toBe("Kindly reply by September 20.");
});
